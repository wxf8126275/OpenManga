> 中文译本，对应英文原文 [docs/REQUIREMENTS.md](../REQUIREMENTS.md)。翻译可能滞后于英文原文。

# 要求

一台装有 Docker 的 Linux 主机。每个服务都在容器中运行，因此宿主机上无需安装其他东西——不需要 Bun，
不需要 Node，不需要 Python，不需要 ffmpeg，不需要 Postgres 客户端。下面所有数字都实测于一个运行中的实例，或从
`docker-compose.yml`、`deploy/docker/` 下的 Dockerfile 和 `packages/config/src/index.ts` 中读出。

## 架构 / 平台

已发布的容器镜像**仅 `linux/amd64`**。在 arm64（Apple Silicon、Ampere、树莓派）上没有
预构建镜像：克隆仓库并用 `docker compose up -d --build` 在本地构建。用到的每个基础镜像
（`oven/bun`、`postgres`、`redis`、`nginx`、`python`）都有 arm64 变体，因此自构建可行，但它不在
CI 中测试，且 Kokoro 的仅 CPU torch 在那里明显更慢。

Docker Engine 与 Compose v2（`docker compose`，而不是 `docker-compose`）。Windows 和 macOS 只能通过 Docker
Desktop 工作；不支持直接在宿主机操作系统上运行服务。

## 组件版本

| 组件 | 版本 | 固定位置 |
| --- | --- | --- |
| PostgreSQL | **17**（`postgres:17-alpine`） | `docker-compose.yml` |
| Redis | **7**（`redis:7-alpine`），开启 AOF，`maxmemory` 512 MB（`REDIS_MAXMEMORY`），`maxmemory-policy noeviction` | `docker-compose.yml` |
| Bun | **1.4**（`oven/bun:1.4-debian`）；CI 固定 `1.4.2` | `deploy/docker/*.Dockerfile`、`.github/workflows/ci.yml` |
| nginx | **1.31-alpine** | `deploy/docker/nginx.Dockerfile` |
| ffmpeg | 应用镜像中的 Debian 包 | `deploy/docker/app.Dockerfile` |
| Python（仅 Kokoro） | **3.11-slim** 配仅 CPU 的 `torch==2.5.1` | `services/kokoro/Dockerfile` |

Postgres 和 Redis 是普通实例——外部的托管 Postgres 17 或 Redis 7 也可用，把 `DATABASE_URL` 和
`REDIS_URL` 指向它，并去掉 compose 服务。不要把应用指向配置为驱逐键的 Redis：队列状态
存在那里。（丢失它是可恢复的——worker 在启动时以及每五分钟从数据库重新发布仍在排队的任务——
但这不是受支持的配置。）

运行一个 `api` 容器，如 `docker-compose.yml` 所做。生产运行由 API 进程内的 10 秒定时器推进，
在内存中防止同一运行被推进两次；多个 API 副本会各自推进
相同的运行。

如果你在 Docker 外运行 worker，ffmpeg 必须在 `PATH` 上。worker 用它进行旁白 WAV 组装、
两遍响度归一化和 MP4 视频导出；没有回退路径。

## CPU 与内存

实测轻负载下运行中实例各容器的常驻内存：

| 容器 | 内存 |
| --- | --- |
| api | 77 MiB |
| worker | 工作时 83 MiB；空闲时约 20 MiB（standby，见 `WORKER_IDLE_STOP_SECONDS`） |
| postgres | 114 MiB |
| nginx | 11 MiB |
| redis | 12 MiB |
| kokoro（4 个 worker） | 3.8 GiB |

这些是空闲到轻负载的数字。worker 在负载下增长：它用 Sharp 解码和调整图像大小，最多
`IMAGE_WORKER_CONCURRENCY`（默认 24）个在途，一次视频导出运行 `VIDEO_ENCODE_CONCURRENCY` 个 ffmpeg 进程
（默认 4），在 `veryfast` 下各约占用一个核心。

`docker-compose.yml` 限制每个容器的内存（`mem_limit`）：worker 和 kokoro 6 GB；api、migrate 和 postgres
1 GB；redis 768 MB；mock-ai 512 MB；nginx 和 cloudflared 256 MB。

建议的规格：

| 配置 | CPU | RAM |
| --- | --- | --- |
| `TTS_ENABLED=false`（云 TTS 或无旁白音频） | 2 核 | 4 GB |
| `TTS_ENABLED=true` 且 Kokoro 默认设置 | 8 核 | 8 GB |

生成运行中的大部分实际耗时花在等待服务商的 HTTP 响应，而不是本地 CPU。
例外是视频导出和本地 TTS。

## Kokoro TTS（`TTS_ENABLED=true`）

本地 TTS 需要两次选择加入：`TTS_ENABLED=true`（默认）和 `tts` compose profile
（`COMPOSE_PROFILES=...,tts`）。与 Whisper（下文）一起，它是两个 Python 服务之一，也是有真实内存占用的组件。

- 模型最多在 **`KOKORO_WORKERS` 个进程**中运行（默认 4），按需启动。每个进程加载**自己的一份**
  Kokoro-82M 副本和自己的 torch 运行时，因此合成时的内存随忙碌进程数增长：实测
  4 个进程时 3.8 GiB，每个约 0.95 GiB。`KOKORO_WORKERS=1` 将其限制为一份模型副本，一次一个片段。
- 空闲时，容器只持有其小型 HTTP 进程（约 50 MB）：模型进程在无请求 `KOKORO_IDLE_UNLOAD_SECONDS`（默认 600）后
  停止，下一个请求会再次启动它们，等待几
  秒让模型加载。`0` 会在启动后让它们保持运行。
- 每个进程限制为 `KOKORO_THREADS` 个线程（`OMP_NUM_THREADS` / `MKL_NUM_THREADS`，默认 2）。保持
  `KOKORO_WORKERS × KOKORO_THREADS` 在或低于主机的核心数——默认值假设 8 核。
- 把 `TTS_WORKER_CONCURRENCY` 设为等于 `KOKORO_WORKERS`。更高的 worker 并发只会在 Kokoro 处排队请求。
- 默认设置下的实测串行吞吐：每分钟约 18 个旁白片段。
- `KOKORO_DEVICE=cpu` 是默认值。GPU 需要 compose 覆盖和 CUDA torch 构建（见 `docs/DEPLOYMENT.md`）。
- 模型权重**不**随镜像发布。首次合成会把它们从 HuggingFace 下载到
  `kokoro-cache` 卷——实测 314 MB——因此需要几分钟。对于离线安装，在 `HF_HOME=/cache/huggingface`
  处预填充该卷。

要完全跳过它，设置 `TTS_ENABLED=false` 并把 `tts` 排除在 `COMPOSE_PROFILES` 之外。旁白音频随后可以来自
BYOK 云端语音服务商（OpenAI、Gemini 或 ElevenLabs）。

## Whisper 语音识别（profile `stt`）

可选，用于导入在别处录制的旁白。一个模型进程使用 `large-v3-turbo`（int8，CPU），加载时占用约 1.5 GB
（`mem_limit: 4g`）；模型在 `whisper-cache` 卷中约 1.6 GB，由首次导入下载。该
进程随第一次转写启动，并在无转写 `WHISPER_IDLE_UNLOAD_SECONDS`（默认 300）后停止，因此
空闲容器只持有其小型 HTTP 进程。一次转写使用每个核心
（`WHISPER_THREADS=0`）并一次运行一个：8 核上约 0.55× 实时时间，因此 30 分钟的录音约需 15 分钟。

## 磁盘

容器镜像，拉取或构建：

| 镜像 | 大小 |
| --- | --- |
| app（api、worker、migrate、mock-ai） | 1.22 GB |
| kokoro | 2.12 GB |
| nginx（包含构建的 SPA） | 78 MB |
| `postgres:17-alpine` | 424 MB |
| `redis:7-alpine` | 58 MB |

数据卷：

- **`assets-data`** 是增长的那个。实测：**50 个项目约 2.7 GB 资产**。分镜图像占主导——
  每个生成的分镜都以全分辨率保留（`IMAGE_SIZES` 候选都约 2 MP）且永不被
  覆盖，外加其派生图：一张 384 px
  缩略图、一张 1024 px 预览、一张 2048 px 网络副本和一张小型提示参考派生图（默认 192×288）。
  角色、地点、道具和样式参考图也是全分辨率，但每个项目只有少数几张。
  每次重新生成和每次蒙版编辑都会创建*新*资产并保留旧版本，因此被大量
  迭代的项目可能持有其展示图像的数倍。
- **导出**（PNG/JPG/PDF/CBZ/EPUB/条漫/MP4/时间线和包）写入同一卷，并在
  30 天后过期；Exports 页面也可以一次删除它们，包括文件。整个项目的视频导出是
  应用产生的单个最大制品，其大小可能与项目的图像相当。YouTube 包导出
  把最新视频未压缩地复制进其 ZIP，因此每个包都是那部影片的另一份完整副本（在
  `tmp-data` 中构建，然后存储）。提示派生图在
  30 天未使用后清除，回收站资产 30 天后清除。
- **`postgres-data`** 保持很小：一个约 100 章和 2,000 个分镜的数据库实测 64 MB。故事文本、
  规划、提示和气泡几何都是行；Postgres 中不存储图像字节。
- **`tmp-data`** 持有每个任务的临时目录，在每个任务后删除（早于 6 小时的过期条目会被清扫）。
  视频导出是峰值消费者——为其预留几 GB 的余量。
- **`redis-data`** 和 **`kokoro-cache`**：队列状态（小）和下载的模型（314 MB）。

### 导入项目

一个项目包约为**每个分镜 4.3 MB**（实测于两个已发布的示例，其条目是 PNG 和
WAV，因此压缩比约为 1.0）。因此一个单章项目约 95 MB，一个 400 分镜的影片约
1.7 GB。

包逐条流式写入磁盘，因此导入大包与导入小包消耗相同的内存：
实测一个 1.5 GB 包约 170 MB 的 worker 内存（通过 HTTP 上传、解压并恢复）。限制约束的是磁盘和时间：

| 变量 | 默认值 | 限制什么 |
|---|---|---|
| `IMPORT_MAX_UPLOAD_MB` | 4096 | 整个包 |
| `IMPORT_MAX_ENTRY_MB` | 512 | 其中的单个条目 |
| `IMPORT_MAX_COMPRESSION_RATIO` | 5 | 未压缩到压缩的膨胀比；这是 zip 炸弹防护 |

如果你提高 `IMPORT_MAX_UPLOAD_MB`，请把 `deploy/nginx/default.conf` 中 `/api/projects/import` 位置上的
`client_max_body_size` 提高到匹配——nginx 会在应用能够解释之前拒绝过大的上传。
在一次导入运行期间，在 `tmp-data` 卷上再预留大约包大小那么多的空闲空间。

40 GB 磁盘对于个人安装是舒适的：约 4 GB 图像、几十个项目 5–10 GB 资产，
其余作为导出和临时余量。`docker compose down` 保留所有卷；在生产中绝不传 `-v`。每个
项目的概览显示其文件占多少磁盘（图像、参考图、旁白、导出和派生副本，以及
回收站中的内容；数据库行不计入）。保留表见 `docs/STORAGE.md`，
备份见 `docs/DEPLOYMENT.md`。

## 必需的环境变量

正好有三个变量没有默认值（`packages/config/src/index.ts`）：

| 变量 | 备注 |
| --- | --- |
| `DATABASE_URL` | Postgres 连接字符串 |
| `REDIS_URL` | Redis 连接字符串 |
| `SESSION_SECRET` | 至少 32 个字符；当 `CREDENTIALS_ENCRYPTION_KEY` 未设置时还派生凭证加密密钥 |

在 Docker Compose 下，你不用手动设置前两个：`docker-compose.yml` 从 compose 服务组合出 `DATABASE_URL` 和
`REDIS_URL`，因此你实际必须放进 `.env` 的变量是 **`POSTGRES_PASSWORD`** 和
**`SESSION_SECRET`**。`.env.example` 中其他一切都有可用的默认值。

**启动不需要任何服务商 API 密钥。**密钥是自带（bring-your-own），在应用中按用户添加并静态加密，
因此全新安装从零开始。`AI_MOCK_MODE=true` 在完全没有密钥的情况下规划并“生成”一整章。
真实服务商的成本见 `docs/COSTS.md`。
