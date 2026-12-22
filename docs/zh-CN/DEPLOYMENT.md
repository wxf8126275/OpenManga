> 中文译本，对应英文原文 [docs/DEPLOYMENT.md](../DEPLOYMENT.md)。翻译可能滞后于英文原文。

# 部署

目标：一台 Linux VPS，Docker Compose，nginx 作为唯一的公网入口。Compose 项目名为 `openmanga`，因此网络是 `openmanga_internal` 和 `openmanga_edge`，本地构建的镜像是 `openmanga-app:1`、`openmanga-nginx:1`、`openmanga-kokoro:1` 和 `openmanga-whisper:1`。换一个 `COMPOSE_PROJECT_NAME` 会让该技术栈拥有自己的 `<project>_internal` 和 `<project>_edge` 网络与卷。在同一主机上运行多个技术栈时，还要选择不同的 `NGINX_PORT`。

带标签的发行版也会发布到 GHCR，名称为 `ghcr.io/pr0h0/openmanga-app`、`-nginx`、`-kokoro` 和 `-whisper`（linux/amd64）。本地构建是默认方式，且始终可用；若要改用已发布的镜像，请在 compose override 中固定其标签，如 README 所示。无论哪种方式，`docker-compose.yml` 中的 `image:` 名称都保持不变。

## 首次部署

```bash
cp .env.example .env            # set POSTGRES_PASSWORD, SESSION_SECRET, the three public URLs, COOKIE_SECURE
docker compose up -d --build    # migrate runs first; api, worker and nginx wait for it
curl -fsS http://127.0.0.1:3480/readyz
```

`.env.example` 明确标出哪些变量是必需的；该块以下的所有内容都有可用的默认值。只有 `docker-compose.yml` 中 `x-app-env` 块列出的变量才会被转发到容器，因此某项配置 schema 接受但 compose 不转发的设置，需要先加在那里再写入 `.env`。目前配置 schema 中的每一项都会转发，除了 `API_PORT`，它在容器内固定。（`KOKORO_WORKERS` 和 `KOKORO_THREADS` 则发送给 kokoro 服务。）`migrate` 服务（`apps/api/src/cli/bootstrap.ts`）会应用迁移、同步提示词模板、风格预设和服务商费率快照、把已存储的服务商密钥重新加密到当前密钥，并在设置了 `INITIAL_ADMIN_*` 变量时创建初始管理员。

**注册默认关闭**（`REGISTRATION_ENABLED=false`）。可以用上面的 `INITIAL_ADMIN_*` 变量创建第一个账号，也可以交互式创建：

```bash
docker compose run --rm migrate bun apps/api/src/cli/admin-create.ts   # or add --username … --email … --password …
```

然后打开 `http://127.0.0.1:3480/app/`（或你的域名）。nginx 绑定 `NGINX_BIND:NGINX_PORT`，默认 `127.0.0.1:3480`，因此在前面放置隧道或反向代理之前，不会暴露到回环地址之外。

Profile（在 `.env` 中设置 `COMPOSE_PROFILES`）：

| Profile | 服务 | 说明 |
| --- | --- | --- |
| `tts` | `kokoro` | 本地旁白语音。`kokoro-cache` 卷保存模型（由第一次旁白下载）；模型按需加载，并在空闲 `KOKORO_IDLE_UNLOAD_SECONDS`（默认 600）秒后卸载。 |
| `stt` | `whisper` | 本地语音识别（faster-whisper，`WHISPER_MODEL`，默认 `large-v3-turbo`），用于旁白页面上的 *Import recording*：在别处录制的旁白会被切分成它所朗读的片段。`whisper-cache` 卷保存模型（约 1.6 GB，由第一次导入下载）；每次导入时加载，并在空闲 `WHISPER_IDLE_UNLOAD_SECONDS`（默认 300）秒后卸载。在 8 个 CPU 核心上约为实时的 0.55 倍，因此 30 分钟的录音约需 15 分钟。 |
| `mock` | `mock-ai` | 兼容 OpenAI 的 chat 和 images API 的 HTTP mock，用于零成本测试真实服务商代码。 |
| `tunnel` | `cloudflared` | 无需开放端口的公网主机名（见下文）。 |

## 路由

| 路径 | 目标 |
| --- | --- |
| `/` | 302 → `/app/` |
| `/app/*` | SPA（Vite 构建，`base=/app/`，回退到 `index.html`，不可变的带哈希资产，严格 CSP） |
| `/api/*` | API，120 秒超时，`client_max_body_size 20m` |
| `/api/projects/import` | 同上，但 `client_max_body_size 4096m`，用于 ZIP 导入（见导入限制） |
| `/api/projects/<id>/events`、`/api/expert-chats/<id>/stream` | SSE：关闭缓冲、缓存和 gzip，1 小时读取超时 |
| `/api/auth/login`、`/register`、`/password-reset/request` | 与 `/api/*` 相同，另加 nginx 的突发限制（见下文） |
| `/api/public/*` | 读者链接 API（`/api/public/shares/<token>`），无需登录；SPA 的阅读器为 `/app/read/<token>` |
| `/mcp` | AI 代理的 MCP 端点：不缓冲（回复可升级为 SSE），300 秒读取超时，8 MB 请求体（`docs/MCP.md`） |
| `/oauth/*`、`/.well-known/oauth-*` | MCP 的 OAuth 授权服务器和发现文档，64 KB 请求体 |
| `/cdn/*` | API 授权 → `X-Accel-Redirect` → 内部 `/_protected_assets/` location；使用 `STORAGE_DRIVER=s3` 时改为 302 到短暂的签名存储桶 URL |
| `/healthz`、`/readyz` | API 健康与就绪（`/readyz` 检查 Postgres 和 Redis；Kokoro 被报告为可选，绝不会导致就绪失败） |

安全响应头（CSP、nosniff、frame options、referrer policy、permissions policy、HSTS）由 nginx 设置；`absolute_redirect off` 使重定向在 TLS 代理后保持协议正确。nginx 仅在隧道的监听器上信任 `CF-Connecting-IP` 作为客户端地址（见下文“谁有权声明客户端 IP”），API 的限流器正是据此工作。

## 使用真实服务商（BYOK）

没有服务器级的服务商密钥，也没有需要配置的服务商开关。登录并在 Account → AI providers 中为每个用户添加密钥；它会通过列出模型来验证，并在静态时加密。服务端唯一要做的事是退出 mock 模式：设置 `AI_MOCK_MODE=false`（默认值）并从 `COMPOSE_PROFILES` 中移除 `mock`，然后执行 `docker compose up -d`。

用冒烟测试验证——给它一个真实密钥时会花费几美分：

```bash
docker run --rm --network openmanga_edge -v "$PWD":/repo -w /repo oven/bun:1.4-debian \
  env SMOKE_API_KEY=… SMOKE_PROVIDER=openai bun scripts/smoke.ts https://your-domain
```

然后检查 Cost → providers。`docs/TESTING.md` 记录了其他冒烟测试选项。

### 服务器预算上限

每个项目都有自己的预算上限，其所有者可以提高。在共享安装中，还要把整个服务器限制在每月一个金额内：**Admin → Usage → Server budget** 设置每个日历月（UTC）的美元上限，并显示本月花费与上限的对比。`INSTANCE_BUDGET_USD_MONTHLY` 设置默认值（留空表示无）。在 Admin 中保存的值会覆盖它，**Use default** 则回到它。上限达到后，新的 AI 工作会被 402 `instance_budget_exceeded` 拒绝，排队中的批量会暂停，生产运行也会暂停，直到管理员提高上限或进入新的月份。用户无法确认越过它。参见 [COSTS](COSTS.md#keeping-spend-visible)。

## YouTube 统计

项目的 **YouTube stats** 页面跟踪它作为影片和 Shorts 发布的情况：从已连接频道的上传中链接视频，或粘贴任意 YouTube 链接，然后查看跨视频和频道的总计、影片与 Shorts 的对比、每个视频的每日图表（Analytics、reach）以及每次发布前 48 小时的曲线。代理通过 MCP 工具 `get_youtube_stats`（scope `stats:read`）读取同样的内容。

在实例拥有自己的 Google OAuth 客户端之前，该功能处于关闭状态。由于是自托管，每个实例都注册自己的 Google Cloud 项目；没有任何东西经过共享应用。在 `AI_MOCK_MODE` 下，内置的模拟 Google（自带同意屏幕、确定性的频道、上传、分析和报告）作为替代，因此无需真实的即可试用该功能。

**设置 Google Cloud 项目**（一次性，在 [console.cloud.google.com](https://console.cloud.google.com) 中）：

1. 创建一个项目。
2. **APIs & Services → Library**：启用 **YouTube Data API v3**、**YouTube Analytics API** 和 **YouTube Reporting API**。没有 Reporting API 时，已连接的频道会显示“Reach reports unavailable”，且没有缩略图展示次数或点击率（其他一切照常工作）。
3. **Google Auth Platform → Branding / Audience**：用户类型 *External*，应用名称和支持邮箱。在 **Data access** 下添加 scope `https://www.googleapis.com/auth/youtube.readonly` 和 `https://www.googleapis.com/auth/yt-analytics.readonly`。两者都是*敏感* scope，因此未经 Google 验证的应用会在同意时显示 **"Google hasn't verified this app"**（通过 *Advanced* 继续），并限制为 **100 个用户**：对一个所有者及其频道来说足够了。
   - 当应用的发布状态为 *Testing* 时，只有列出的**测试用户**可以连接，且 Google 会在 **7 天**后使其刷新 token 过期（频道随后显示“Access withdrawn: reconnect”）。要维持一个频道保持连接，请把状态设为 *In production*；这不需要验证，警告屏幕和 100 用户上限只是继续存在。
4. **Clients → Create client → Web application**，授权重定向 URI 为 `<API_PUBLIC_URL>/youtube/oauth/callback`，例如 `https://manga.example.com/api/youtube/oauth/callback`。
5. 可选：**Credentials → Create API key**，限制为 YouTube Data API v3。它用于读取没人连接过的频道上视频的公开计数器；没有它，那些视频只能由连接过频道的人链接（用其自己的 token 读取），且其计数器不会被快照。绝不使用另一个用户的授权。

然后在 `.env` 中设置它们并重启（`docker compose up -d`）：

```bash
GOOGLE_OAUTH_CLIENT_ID=1234-abc.apps.googleusercontent.com
GOOGLE_OAUTH_CLIENT_SECRET=GOCSPX-…
YOUTUBE_API_KEY=AIza…   # optional
```

**连接。** Account → YouTube channels（或项目的 YouTube stats 页面）→ *Connect a channel*。每个频道都是独立的连接，带只读 scope：管理多个品牌频道的 Google 账号需要逐个连接，在 Google 的屏幕上进行选择。token 与服务商密钥一样静态加密，并随之轮换。*Disconnect* 会在 Google 处撤销授权，并删除为该频道存储的内容。

**运行的内容。** 连接后立即创建该频道的 Reporting API 任务（`channel_reach_basic_a1`、`channel_reach_combined_a1`），因为报告只从那一刻起才存在（外加 30 天回填），而 Google 在 60 天后删除报告。worker 每小时的 `youtube` 轮次会快照公开计数器（视频最初 48 小时内每小时一次，之后对没人连接过的频道上的视频每天一次），每个频道每天查找两次新的 reach 报告并只保留已链接视频的行，同时执行保留策略。链接一个已连接的视频会重新读取 Google 仍保留的每份报告，因此其最近 60 天的展示次数会出现。每日 Analytics 历史在打开图表时查询并缓存 15 分钟；实时计数器缓存 5 分钟。Analytics 和报告会有两到三天的延迟。

**配额。** Data API 每个 Cloud 项目默认每天 10,000 单位；读取计数器每 50 个视频消耗一个单位（`videos.list`），一页上传一个单位。每小时的轮次对每 50 个到期待快照的视频最多消耗一个单位；打开项目页面最多每五分钟重新读取其计数器。Analytics 和 Reporting API 有自己的配额，远高于一个实例的用量。

## 未来的子域名

把 `APP_PUBLIC_URL`、`API_PUBLIC_URL` 和 `CDN_PUBLIC_URL` 设为不同的主机，并添加 nginx server 块；应用输出的每个 URL 都来自 `PublicUrlService`，因此没有手工拼接主机名的地方。到那时需要添加 cookie 域和 CORS。

## Cloudflare 隧道后的公网主机名

```bash
cloudflared tunnel create openmanga
# Use an empty config so a host-wide ~/.cloudflared/config.yml cannot redirect the DNS route to another tunnel:
cloudflared --config /dev/null tunnel route dns <TUNNEL_ID> manga.example.com
cp deploy/cloudflared/config.example.yml deploy/cloudflared/config.yml   # set tunnel id + hostname
# .env: COMPOSE_PROFILES=...,tunnel
#       CLOUDFLARED_CREDENTIALS=~/.cloudflared/<TUNNEL_ID>.json
#       CLOUDFLARED_UID=$(id -u)
docker compose up -d cloudflared
```

容器与 nginx 一起运行在 `edge` 网络上，并使用 HTTP/2 传输（`CLOUDFLARED_PROTOCOL`，默认 `http2`），因为 QUIC/UDP 在 Docker 桥接网络中经常被封锁。它不会影响主机上的其他隧道。

### 谁有权声明客户端 IP

限流、登录锁定以及会话和审计日志中记录的 IP 都基于客户端地址，因此该地址来自何处很重要。nginx 有两个监听器（`deploy/nginx/default.conf`）：

- **80 端口，仅在 Docker 内。** cloudflared 和 `openmanga_edge` 或 `openmanga_internal` 上的任何其他容器与它通信。这里，当请求来自私有地址（即来自 nginx 旁边的代理）时，会认可 `CF-Connecting-IP` 头。
- **8080 端口，主机上发布的那个**，即 `NGINX_BIND:NGINX_PORT`。它从不信任该头。通过已发布端口进入的连接来自 Docker 桥接网关，一个私有地址，因此在那里信任该头会让任何能到达该端口的人自选 IP。

应用只读取 nginx 自己设置的 `X-Real-IP`。

有两个值得了解的后果：

- **主机上的反向代理**（位于 `127.0.0.1:3480` 前的 TLS 终止器）到达的是已发布端口，因此每个请求都像是来自该代理。要让其客户端地址被采信，请把它作为容器运行在 `openmanga_edge` 网络上并指向 `http://nginx:80`，如同隧道那样。
- 在不发送 `CF-Connecting-IP` 的代理后面，每个请求都像是来自该代理，因此按 IP 的限制会同时作用于所有用户。登录锁定还按账号计数，与地址无关，因此无论哪种方式密码猜测都受到限制；nginx 在登录、注册和密码重置端点上还施加了自己的突发限制，不依赖 Redis 是否运行。

### 导入限制

`IMPORT_MAX_UPLOAD_MB`（默认 4096）和 `deploy/nginx/default.conf` 中 `/api/projects/import` location 上的 `client_max_body_size` 是**一对**——nginx 会先拒绝上传，因此不匹配会表现为没有任何解释的 413。两者要一起改。`IMPORT_MAX_ENTRY_MB` 和 `IMPORT_MAX_COMPRESSION_RATIO` 限制单个条目和 zip 炸弹比率；包会被流式写入磁盘，因此这些限制约束的是磁盘和时间而非内存。

## 更新

```bash
git pull && GIT_SHA=$(git rev-parse --short HEAD) docker compose build && docker compose up -d   # migrations apply automatically
```

**正在运行的是哪个构建。** 每个镜像在构建时都会打上时间戳，应用头部会把服务器的构建显示为 `v0.10.0.20260928121530`——先是发行版本，然后是精确到秒的 UTC 构建时间。仅凭版本号无法区分部署，因为 master 在一个版本号下会部署很多次；构建时间可以排序，并可对照 `git log` 查看哪些提交正在运行。悬停其上可看到提交和 Web bundle 自己的时间戳。两个镜像先后构建，因此它们的时间总会相差几秒——改为比较**提交**：如果 Web bundle 的提交不是服务器的提交，说明该标签页运行的是较旧的 bundle，需要重新加载。`GET /api/meta` 返回与 `build` 相同的内容。

`GIT_SHA` 是可选的——构建上下文没有 `.git`，因此只有告知构建时提交才会出现。时间戳会在代码变化时重新生成，因此重建未更改的代码树会保留其时间，而不会声称是新的。在 Docker 之外运行的检出会报告 `v0.10.0-dev`。

worker 设置了 `stop_grace_period: 6m`，以便进行中的图像请求（最多 `AI_IMAGE_TIMEOUT_MS`）能完成，而不是在用户已经付费后被杀死。

## 持久化

命名卷：`postgres-data`、`redis-data`（AOF，`maxmemory-policy noeviction`）、`assets-data`、`tmp-data`、`kokoro-cache`。使用 `STORAGE_DRIVER=s3` 时，`assets-data` 保持为空，文件位于存储桶中；仍然需要 `tmp-data`（导入、导出和渲染的工作文件）。`docker compose down` 会保留它们——在生产中绝不要使用 `-v`。重启策略 `unless-stopped`；postgres、redis、api、nginx、kokoro 和 worker 都有健康检查。

## 备份

`scripts/backup.sh` 在 `backups/` 下写入一个带时间戳的目录：一个 `pg_dump -Fc` 自定义转储、资产卷的 tarball、compose 和 deploy 配置、一份权限为 600 的 `.env` 副本，以及 `SHA256SUMS`。保留 `KEEP=7` 个目录。用 cron 调度，并把 `backups/` 复制到服务器之外：

```
0 3 * * * cd /srv/openmanga && ./scripts/backup.sh >> backups/backup.log 2>&1
```

`scripts/restore.sh <dir> [--yes]` 会校验和、停止应用服务、重建数据库、恢复资产、清空 Redis 并重启。使用 `STORAGE_DRIVER=s3` 时两个脚本都不会触碰存储桶：请用存储桶自己的工具备份和恢复它（[STORAGE.md](STORAGE.md#backups-with-s3)）。该流程已通过备份、删除数据和文件、再恢复的方式验证过。清空 Redis 是安全的：worker 启动后一分钟内会从数据库重新发布仍在排队的任务。

## S3 兼容存储

资产可以存放在存储桶中，而不是 `assets-data` 卷：在 `.env` 中设置 `STORAGE_DRIVER=s3`、`S3_*` 设置和 `ASSET_CSP_ORIGIN`（浏览器加载所用的存储桶源，nginx 会将其加入应用的 CSP），然后执行 `docker compose up -d`。`/cdn` 随后会以重定向到为 `S3_PRESIGN_EXPIRES_SECONDS`（900）签名的 URL 作答，大文件分片上传，其他一切不变。相关设置、现有安装的复制方法以及备份覆盖的内容见 [STORAGE.md](STORAGE.md#assetstorage)。与技术栈相邻的 MinIO 也可用：把它放到 `internal` 网络上，设置 `S3_ENDPOINT=http://minio:9000`、`S3_FORCE_PATH_STYLE=true`，并把 `S3_PUBLIC_ENDPOINT` 设为浏览器能访问它的地址。MinIO 已不再发布镜像；CI 使用 `pgsty/minio` 社区构建。

## 轮换服务商密钥加密密钥

用户自己的服务商密钥以 AES-256-GCM 加密，每个值记录加密它的密钥 id（`v2.<keyId>.…`），因此可以同时有多个密钥生效（`docs/SECURITY.md`）。

1. 生成新密钥：`openssl rand -hex 32`。
2. 在 `.env` 中，把新密钥放入 `CREDENTIALS_ENCRYPTION_KEY`，并把之前的密钥追加到 `CREDENTIALS_ENCRYPTION_OLD_KEYS`（逗号分隔）。如果之前没有设置专用密钥，则无需迁移任何内容：从 `SESSION_SECRET` 派生的密钥始终可用于解密。
3. `docker compose up -d` —— api、worker 和 migrate 都会加载两个密钥。migrate 容器在启动时会把每个已保存的密钥重新加密到新密钥；worker 每小时的维护轮次和 **Admin → Overview → Re-encrypt now** 做同样的事。在此期间，对任一密钥上的行读取都有效，写入始终使用新密钥。行通过 compare-and-set 交换，因此同时保存或删除密钥的用户绝不会被覆盖。
4. 当 Admin 显示 **Pending rotation: none** 时，从 `CREDENTIALS_ENCRYPTION_OLD_KEYS` 中移除旧密钥并重启。

丢失所有能解密某行的密钥会使该已保存的密钥无法读取，用户必须重新添加它。请把 `.env` 与数据库一起备份。

## 吞吐量

- **Kokoro TTS** 运行最多 `KOKORO_WORKERS` 个模型进程（默认 4），每个都有自己的模型，并通过 `OMP_NUM_THREADS=KOKORO_THREADS`（默认 2）设置线程。它们按需启动，并在空闲 `KOKORO_IDLE_UNLOAD_SECONDS`（默认 600）秒后停止。保持 worker 数 × 线程数 ≤ CPU 核心数，并让 `TTS_WORKER_CONCURRENCY` 等于 `KOKORO_WORKERS`——worker 并发超过 Kokoro 进程只会在 Kokoro 处排队。更改这些需要 `docker compose up -d kokoro worker`。
- **图像和文本工作**：`IMAGE_WORKER_CONCURRENCY`（24）适合允许每分钟约 150 个图像请求、每个约 15 秒的服务商；其余是 `IMAGE_EDIT_WORKER_CONCURRENCY`（6）、`TEXT_WORKER_CONCURRENCY`（4）和 `EXPORT_WORKER_CONCURRENCY`（1）。按服务商的请求并发由 `AI_IMAGE_MAX_CONCURRENCY` 和 `AI_TEXT_MAX_CONCURRENCY` 单独限制。
- **视频导出**会同时渲染和编码 `VIDEO_ENCODE_CONCURRENCY` 个片段（默认 4，`veryfast` 下大致每个占一个核心）；旁白音频仍按页面顺序组装。视频渲染和项目导入在它们自己的 `render` 队列上运行（`RENDER_WORKER_CONCURRENCY`，默认 1），因此长时间渲染绝不会阻塞 `export` 队列上的 PDF 或 ZIP（`EXPORT_WORKER_CONCURRENCY`，默认 1）。每次渲染已使用 `VIDEO_ENCODE_CONCURRENCY` 个核心，因此只有在有富余核心时才提高 `RENDER_WORKER_CONCURRENCY`。
- **轮询任务**：`GET /api/jobs/:id` 对调用方可读取的任何生成、音频、导出或导入任务返回 `{ type, job }`（导出包含其文件）。`POST /api/projects/:id/exports` 返回导出*任务*，而不是文件。

### 专用渲染 worker

默认一个 worker 容器消费所有队列。要给视频渲染单独的容器（更多内存或 CPU，或具有相同卷和网络的另一台主机），用 `WORKER_QUEUES` 拆分队列：

1. 取消注释 `docker-compose.yml` 中的 `worker-render` 服务。它用 `WORKER_QUEUES: render` 运行同一个镜像。
2. 在 `.env` 中，把主 worker 的 `WORKER_QUEUES` 设为其他所有队列：`WORKER_QUEUES=text-ai,image-generation,image-edit,asset-processing,tts,export,maintenance,image-batch,video-generation`。留空也可以，但那样主 worker 仍会接渲染。
3. `docker compose up -d worker worker-render`。

两个容器都需要 `assets-data` 和 `tmp-data` 卷：导入从 `tmp-data` 读取其上传。每个 worker 都运行 outbox 发布器和 Redis 核对循环，运行两次是安全的。`WORKER_QUEUES` 中未知的名称会在启动时停止 worker，worker 会记录它消费的队列。Admin 中的 Queues 表会在其他队列旁边显示 `render` 队列的计数。

**按能力的 worker。** worker 只接它能服务的队列：视频渲染需要 ffmpeg，旁白需要语音。因此用 `WORKER_CAPABILITIES=-ffmpeg` 添加的机器（或没有 ffmpeg 的机器）绝不会接渲染，而声明的能力（`gpu`、`comfyui`）会将这些机器标记为承担需要它们的工作。Admin → Overview → *Workers* 列出每个存活的 worker（每 30 秒签到一次）、它能做什么和接什么，并在任务等待无人运行的 worker 会接的队列时发出警告，同时指出放弃该队列的 worker 及它们缺少什么。

**从不含 `render` 队列的版本升级。** 升级前排队的渲染和导入留在 `export` 队列并仍在那里运行：`export` worker 接受任何导出类型，核对、取消和停滞清扫会查看两个队列。它们需要一个消费 `export` 的 worker，上述两种设置中的主 worker 都会消费。无需手工移动任何东西。

## GPU Kokoro（以后）

为 kokoro 服务添加一个带 `deploy.resources.reservations.devices` 的 compose override，在 `services/kokoro` 中安装 CUDA torch，并设置 `KOKORO_DEVICE=cuda`（目前 `docker-compose.yml` 中是 `cpu`）。

## 健康与恢复

- 每个长期运行的服务都有健康检查。worker 每 30 秒写入 `/tmp/worker-heartbeat`（在其自己的容器内），2 分钟没有它即视为不健康。空闲时，其备用进程写入心跳（见 `docs/ARCHITECTURE.md` 中的 `WORKER_IDLE_STOP_SECONDS`）。
- 每小时的 `maintenance` 任务会让 `STALLED_JOB_TIMEOUT_MINUTES`（120）分钟内未写入其行且没有 worker 仍持有的任务失败，让提交者已死亡的批量分镜失败，并清理过期会话、重置 token、未使用的衍生文件、过期导出、回收站中的资产、旧临时文件和已发布的 outbox 行（`docs/STORAGE.md`）。
- **生产运行**由 API 进程推进，而非 worker：它每 10 秒检查每个 `running` 的运行，因此 API 重启后运行会自行恢复。一轮推进会在运行行上持有租约（`lease_owner`、`lease_until`，两分钟，工作时延长），因此多个 `api` 副本可以同时 tick 而不会推进同一次运行两次；在推进中途死亡的副本会留下到期的租约，由另一个接管。

## 导出：就绪检查、视频、导入

所有导出都是确定性合成——不调用 AI——并且排队执行：`POST /api/projects/:id/exports` 返回 `202 { job }`，文件在任务完成后出现在任务上。

- **先做就绪检查**（`GET /api/projects/:id/readiness`）：没有画面的分镜、没有旁白或分镜覆盖率低于 90% 的章节、没有音频的片段，以及固定在被取代版本上的分镜都是阻塞问题——导出会返回 409 `export_not_ready`，直到调用方用 `acknowledgeIssues: true`（“仍然导出”）确认；草稿版本只是提示性的。同样的问题会写入代理包。该端点还报告调用方是否有可用于后续生成的可用服务商密钥。
- **类型**：`png_pages`、`jpg_pages`、`pdf`、`cbz`、`epub`、`webtoon`、`zip_package`、`project_json`、`narration_audio`、`timeline`、`agent_package`、`video_pages`、`video_panels`、`video_shorts`（`panelIds` 的预告片，最长 `video.shortsSeconds`，默认 180，最多 600）、`youtube_package`、`print_cover`、`print_preflight`（`docs/PRINT.md`）、`psd_pages`、`layered_package`。视频类型接受 `video.aspect`（`16:9`、`9:16`、`1:1`）。`pdf.pageSize` 接受 `source`、A4、A5、B5、letter、tankobon 或 Amazon KDP 裁切尺寸（`kdp_5x8`、`kdp_5_5x8_5`、`kdp_6x9`、`kdp_7x10`、`kdp_8_5x11`），会设置裁切框并以出血方式打印。`pdf.toc`、`pdf.rectoChapters` 和 `pdf.metadata` 分别添加目录页、空白左页以使章节从右页开始，以及书籍元数据（`docs/PRINT.md`）。`cbz` 带有 `ComicInfo.xml`；`epub` 是带封面的固定版式。旁白音频和时间线需要一个章节（或页面 id）。每种基于页面的类型（页面图像、PDF、CBZ、EPUB、webtoon）也接受整个项目（不带 `chapterId`），即按顺序的每一章：它们都流式写入磁盘，因此长项目消耗的内存不比一章多。跨章节的页面图像命名为 `<title>_project_ch02_p003.png`，因为页码在每一章重新开始。不带 `split` 的整个项目 webtoon 仍是一张图片，像任何长条一样上限 200 MP，因此长项目请保持开启拆分。EPUB 为屏幕阅读器描述每一页：其图像的 `alt` 是按阅读顺序排列的分镜替代文本（`altTextFor`，`packages/services/src/accessibility.ts`；分镜自己的，或由其故事节拍、对白和音效生成的），并且包会声明 schema.org 无障碍元数据（`accessMode`、每页都有描述时的文本型 `accessModeSufficient`、`accessibilityFeature` alternativeText 和 readingOrder、无危害、摘要）。`webtoon.exactHeight` 会把高于 `maxChunkHeight` 的任何图像（高于限制的分镜或混合连续段）切成堆叠后无缝衔接的片段（`…_06_a.jpg`、`…_06_b.jpg`），用于拒绝更高图像的平台。
- **导出目标**（`GET /api/export-targets`，`packages/domain/src/export-targets.ts`）：平台预设——YouTube、YouTube Shorts、TikTok、Instagram Reels、Instagram carousel、WEBTOON Canvas、Tapas、Amazon KDP 平装书和普通 PDF——每项都带有它设置的导出类型和选项、其限制（视频长度、文件大小、图像数量、宽、高和大小、单集总长、页数）以及检查无法衡量的内容（安全区域、命名、编解码器）的说明。`GET /api/projects/:id/export-targets/:key/check` 在导出前检查一个（分镜剪辑的长度来自计时，PDF 的页数，长条图像的宽度是否符合目标，Short 或 carousel 的选择）；带 `target` 的导出会根据其文件再次检查，记录为 `result.targetCheck`。限制是截至 2026 年各平台自己的规定，并且会变化：每条消息都会说明它检查所依据的数字。`youtube_package` 自己不制作视频：它把同一范围（章节或整个项目）最新的完整已完成视频与其字幕和章节时间戳、缩略图以及由 `POST /api/projects/:id/youtube-package` 写入的发布文案打包，在两者都存在之前会失败（`docs/STORAGE.md` 列出了这些文件）。
- **用于在 Photoshop 或 Clip Studio 中后期加工的图层文件**，按导出的 `scale`。`psd_pages` 每页写一个 PSD（多于一个时打包为 zip；RGB、8 位、RLE，分辨率来自 `pdf.dpi`）：白色背景、一个 *Panels* 组，按阅读顺序每个分镜一个组，包含其布局草图（隐藏，50%）、画面和边框，然后是 *Effects*、*Captions*（旁白和系统框）和 *Dialogue*，每个元素都是单独的图层并以文本命名，以及作为扁平图像的已排版页面。`layered_package` 按页面文件夹打包（`p001/`，或整个项目的 `ch01_p001/`）：`page.png`（已排版）、`text-free.png`、`lettering.svg`（所有文字排版为矢量文本和形状，每个元素是一个 `<g id="<kind>-<id>">`），以及 `art/`、`frames/`、`guides/` 和 `lettering/` 下的 PNG，每个图层一张，裁剪到其覆盖范围。`manifest.json` 列出每一页（`folder`、`width`、`height`、三个页面文件）及其 `layers`（从下到上），每层带 `z`、`kind`（`guide`、`art`、`frame`、`sfx`、`narration`、`dialogue`）、`file`、以页面像素表示的 `x`、`y`、`width`、`height`，以及分镜编号或 `text` 及其 `svgId`。文字排版由与页面相同的代码绘制，因此在白色背景上按 `z` 顺序把除草图外的每个图层放到其 `x`、`y` 处即可重建页面。
- **内存**：每个输出在构建时都写入任务临时目录中的文件。PDF、CBZ 或 EPUB 一次持有一页（EPUB 的 manifest 和 spine 最后仅依据页面尺寸写出），webtoon 长条一次一个块（`maxChunkHeight`），ZIP 一次一个条目（视频逐块加入），因此内存不会随项目长度增长。ZIP 超过 4 GiB 或 65,535 个条目时会切换到 ZIP64 记录；较小的存档保持普通 ZIP。超过 4 GiB 的包会写出，但往回导入受 `IMPORT_MAX_UPLOAD_MB` 限制。
- **删除**：`DELETE /api/exports/:id` 或 `DELETE /api/projects/:id/exports` 会立即从磁盘移除已完成的导出及其文件（不进回收站）；运行中的导出会保留。
- **视频导出（分镜剪辑）** `video_panels`：按阅读顺序每个分镜一个片段，干净的画作按页面上的样子精确裁剪（框比例加图像焦点）放入 16:9 画面内，置于模糊副本之上，Ken Burns `zoom`（默认 6%）——远景、全景和中景推近，特写、大特写和插入拉远——在 `zoompan` 前 3× 超采样。仅附着在页面上的台词在其第一个分镜上播放。硬切、相同的音频组装、响度归一化和时长验证与页面剪辑一致，MP4 旁边有旁白片段的 `.srt`（两种剪辑都有），当影片跨多个章节时还有 YouTube 章节时间戳的 `.chapters.txt`。
- **视频导出（页面剪辑）** `video_pages`：每章一个 MP4——或省略 `chapterId` 时按章节顺序的整个项目，或仅给定的 `pageIds`（任一剪辑）——按语言，遵循 `docs/VIDEO_EXPORT_REFERENCE.md`：页面以 `video.pageWidthRatio`（0.6）的画面宽度呈现并限制滚动，最小停留（`minHoldMs`，2500 ms），帧精确的片段，对整个文件做两遍响度归一化，并与旁白做时长核对。`video.framing` 为 `height` 时改为显示整页，`scroll` 在其停留时间内从上到下遍历整页。`video.maxDurationMs`（任一剪辑）会生成部分渲染用于检查，在达到该长度的完整镜头处结束。默认 1080p、30 fps。需要 ffmpeg，它在应用镜像中。
- **浏览器内预览**：`GET /api/video-preview?cut=page|panel`，并精确提供 `chapterId`、`pageId` 或 `panelId` 之一，返回与渲染器相同的镜头列表和旁白音频，因此 SPA 无需编码即可播放该剪辑。
- **项目导入** `POST /api/projects/import` 接受一个 `zip_package` 导出（或 `project_json`，不带文件），最大 `IMPORT_MAX_UPLOAD_MB`（4 GiB）；nginx 仅在此路由允许该大小。worker 为导入用户重建项目，并在任务上记录警告。
