> 中文译本，对应英文原文 [docs/STORAGE.md](../STORAGE.md)。翻译可能滞后于英文原文。

# 存储

系统产生或接收的每一个二进制文件——参考图、分镜画作、蒙版、缩略图、音频、导出——都是一行 `assets` 记录加一个不透明文件。派生的 rendition（渲染版本）是 `asset_variants` 行，可以删除后重建。`docs/DATA_MODEL.md` 说明了列结构；本文档覆盖文件层。

## AssetStorage

`packages/storage/src/index.ts` 定义接口和两个实现，由 `STORAGE_DRIVER` 选择（`createAssetStorage`）：`local`（默认）和 `s3`。

```ts
put(key, data): Promise<StoredObjectMetadata>
putFile(key, srcPath)      // store a file from disk without buffering it in memory (exports, video)
read(key): Promise<Uint8Array>
stream(key): ReadableStream<Uint8Array>  // for files too large to hold in memory (videos)
exists(key) / delete(key) / getMetadata(key)
internalPath?(key): string // local: relative path handed to nginx for X-Accel-Redirect
presign?(key, opts): string // s3: short-lived signed download URL carrying the content type and file name
```

所有读写资源字节的操作都经过此接口：上传、生成输出、派生文件、页面合成、视频渲染（画作和音频被读入内存并写入任务的临时目录供 ffmpeg 使用，与本地磁盘一致）、导出、导入、复制和删除。除 nginx（仅 local）和管理页面的剩余空间数字（仅 local；s3 下为 `unavailable`）之外，没有任何东西直接读取 `ASSET_ROOT`。

**Local**（`LocalAssetStorage`）以 `ASSET_ROOT`（`/data/assets`，即 `assets-data` Docker 卷）为根。写入先落到同级的 `.tmp-<random>` 文件再重命名，因此读者永远不会看到写了一半的文件。`delete` 会忽略不存在的文件。

**S3**（`S3AssetStorage`，`packages/storage/src/s3.ts`）使用 Bun 内置的 S3 客户端对接任何 S3 兼容服务器（AWS S3、Cloudflare R2、MinIO、Backblaze B2 等）。对象键为 `S3_PREFIX` + 存储键，因此本地文件 `ASSET_ROOT/<key>` 与其对象 `<prefix><key>` 一一对应，切换驱动时无需修改任何数据库行。单次 PUT 是原子的，因此读者同样不会看到半个对象。`putFile` 对最大 64 MiB 的文件用一次请求发送，更大的文件（视频渲染、导出 ZIP）则以 16 MiB 分片、从磁盘读取的 multipart 上传发送，同时有四个分片在途，因此内存中最多只有 64 MiB 的文件内容（一次 800 MB 上传到 MinIO 的 RSS 峰值为 41 MB）。Bun 自带的流式写入器会在发送前把整个文件缓冲进内存（同一文件峰值 1.6 GB），因此这些分片改用 `s3.ts` 中签名的 SigV4 URL 发送；某个分片失败会中止整个上传。对不存在的对象执行 `delete` 视为成功。

| 设置 | 含义 |
| --- | --- |
| `STORAGE_DRIVER` | `local`（默认）或 `s3` |
| `S3_ENDPOINT` | 不含 bucket 的服务 URL；AWS 留空 |
| `S3_PUBLIC_ENDPOINT` | 浏览器访问该服务的 URL，适用于服务器使用另一名称的情况（例如 Docker 内的 `http://minio:9000`）。签名在本地完成，因此它可以是服务器无法访问的主机。默认：`S3_ENDPOINT` |
| `S3_BUCKET`、`S3_REGION`（`us-east-1`）、`S3_ACCESS_KEY_ID`、`S3_SECRET_ACCESS_KEY` | bucket 和凭据；缺少 bucket 和密钥时启动会拒绝 `s3` |
| `S3_SESSION_TOKEN` | 仅用于临时凭据（STS、代入角色）；由 Bun 的客户端和 multipart 签名器使用。凭据只在启动时读取一次，因此请在过期前用新凭据重启 |
| `S3_FORCE_PATH_STYLE` | `true`：`https://endpoint/bucket/key`（MinIO 和大多数自托管服务器）；`false`（默认）：`https://bucket.endpoint/key` |
| `S3_PREFIX` | 加在每个对象键之前，用于共享 bucket |
| `S3_PRESIGN_EXPIRES_SECONDS` | 签名下载 URL 的有效期，60 到 604800（默认 900） |
| `ASSET_CSP_ORIGIN`（nginx） | 浏览器加载资源的 bucket origin，加入应用的 `img-src` 和 `media-src`。API 会在启动时记录它（`asset downloads redirect to the bucket`） |

bucket 保持私有：不需要 public-read 策略，也不需要 CORS 规则。应用在 `<img>`、`<audio>` 和 `<video>` 元素及链接中加载资源，它们会跟随重定向；唯一的 `fetch()` 读取（视频预览的旁白音频，用 Web Audio 解码）会加上 `?proxy=1`，改为通过 API 流式转发对象而不是重定向，从而保持同源。

键由服务器生成、不透明且分片：`newStorageKey(prefix, ext)` 从 16 个随机字节返回 `<type>/<aa>/<bb>/<32 hex>.<ext>`。每个键都要通过 `/^[a-z0-9][a-z0-9/_.-]*$/` 校验，不得含 `..`、不得含 `//`、不得以斜杠结尾，并且解析后的路径必须保持在根目录之下。上传的文件名绝不会用于路径——它只作为元数据保留。

导出归档由 worker 的 `ZipWriter`（`apps/worker/src/lib/zip.ts`，超过 4 GiB 或 65,535 个条目时使用 ZIP64）写入任务临时目录中的文件，然后用 `putFile` 存储；PDF 同理，由 `PdfWriter`（`apps/worker/src/lib/pdf.ts`）逐页写入。`ZipWriter.addStream` 从流中逐块添加条目，这样完成的 MP4 可以进入 `youtube_package` zip 而无需读入内存。该包包含 `video/`（同一范围内最新的已完成完整 `video_pages` 或 `video_panels` 导出，绝不是局部渲染或页面选择渲染：MP4、它的 `.srt`，以及当影片跨越多个章节时的 `.chapters.txt` YouTube 时间戳）、`thumbnail.png`（项目的缩略图并合成其标题，若有，另加 `thumbnails/`，包含该包每个缩略图标题叠加在同一画作上）、`description.txt`（附上章节时间戳）、`titles.txt`、`tags.txt`，以及设置后的 `pinned-comment.txt` 和 `thumbnail-headlines.txt`。

## 服务（`/cdn`）

`GET /cdn/a/:assetId[?v=thumbnail|preview|web|prompt_ref][&download=name][&trash=1]`
（`apps/api/src/routes/assets.ts`）

1. nginx 带着 `X-Accel-Enabled: 1` 把请求代理到 API，并从来自其他位置的客户端请求中剥除该头。
2. API 按不透明 id 加载资源。已进回收站的资源（设置了 `deleted_at`）返回 404，除非请求带 `trash=1`（只有回收站视图会发送），因此已删除的图片不会在其 id 仍被持有的任何地方继续存在。除非资源是 `public`（没有任何东西会创建 public 资源——见 `docs/SECURITY.md`），否则需要会话（401）；然后无项目的资源（专家聊天图片）只提供给其所有者，而对项目资源由 `projectAccess(…, "read")` 决定，非成员返回 404——包括原作者，一旦他们离开了项目。
3. 解析请求的变体。缺失的 `thumbnail`、`preview` 或 `web` 会当场用 Sharp 生成（WebP，分别适配 384 / 1024 / 2048 px 内，质量 80 / 85 / 85），并作为变体缓存，键为 `sha256(sourceSha:variant:maxSize:webp:qN)`（缩略图用 `thumb`）。`prompt_ref` 不在此处生成——见 `docs/IMAGE_REFERENCES.md`。
4. 以 `content-type`、由所提供文件自身哈希（提供变体时用变体的哈希）加变体名派生的 `etag`、`cache-control`（`private, max-age=3600`）、`x-content-type-options: nosniff`、`default-src 'none'` 的 CSP，以及空响应体的 `X-Accel-Redirect: /_protected_assets/<key>` 回复。匹配的 `if-none-match` 得到 304。`download=<name>` 会被净化到 `[\w.\- ]`，截断到 120 个字符，并设置为 `content-disposition: attachment`。
5. nginx 通过 `internal` location 从只读卷提供该文件。直接请求 `/_protected_assets/` 返回 404。

没有 nginx 时（测试、`bun dev`），该头不存在，API 自己流式传输字节，因此同一路由在两种情况下都可用。

使用 `STORAGE_DRIVER=s3` 时，步骤 1–3 相同；然后，除非 `if-none-match` 已匹配（304），API 返回 **302** 到按 `S3_PRESIGN_EXPIRES_SECONDS` 预签名的 URL，该 URL 还会设置响应的 `content-type`，以及在 `download=` 时设置其 `content-disposition`。重定向携带 `cache-control`，其 scope 与路由一致，`max-age` 取路由自身的值，但绝不超过 URL 有效期减一分钟（`/cdn` 在默认 900 s 下为 `private, max-age=840`），因此浏览器永远不会重放已过期的 URL。随后由 bucket 提供字节，支持音频和视频的 range 请求，以及它自己的 ETag 和条件请求。变体的工作方式相同：缺失的 `thumbnail`/`preview`/`web` 会从 bucket 中的原图生成，存回后重定向过去。

读者链接不使用 `/cdn`：`GET /api/public/shares/:token/pages/:pageId.png` 提供排字后的页面（`?width=` 200–1600，默认 1200，向上取整到 200 px 的档位）。首次请求会渲染它，并把 PNG 作为类型为 `thumbnail` 的项目资源存储，元数据 `metadata.pageRender = { pageId, fingerprint, width }`（`packages/services/src/compose.ts` 中的 `cachedPageRender`）；之后的请求像 `/cdn` 一样提供该文件，带 `cache-control: public, max-age=300` 和 ETag。fingerprint 是页面绘制所依据的一切的哈希——页面、分镜框、变换和接缝、每张活动画作的哈希、对白、旁白框和 SFX——再加一个合成器版本，因此任何编辑都会导致缓存未命中。写入新的渲染会删除该页面 fingerprint 更旧的渲染（以及同宽度的任何副本）；其他宽度上的相同内容保留。资源库列表会隐藏这些资源，磁盘用量把它们计为 `derived`。阅读器的视频预览通过 `GET /api/public/shares/:token/assets/:assetId` 获取分镜画作（`?v=web`）和旁白音频，该路由像 `/cdn` 一样提供存储的资源（S3 下重定向到签名 URL），但仅当它是链接范围内的分镜活动画作或片段的活动音频时。

## 迁移到 S3

两种驱动下的键完全相同，因此迁移就是复制加改配置：

1. 创建一个私有 bucket（若使用独立密钥，还需允许凭据对其执行 `GetObject`、`PutObject`、`DeleteObject`、`AbortMultipartUpload` 和 `ListBucket`）。
2. 在应用仍使用本地存储运行时复制卷。在主机上用 `rclone`（配置一个指向该 bucket 服务的名为 `s3` 的 remote）：

   ```bash
   docker run --rm -v openmanga_assets-data:/data:ro -v ~/.config/rclone:/config/rclone:ro rclone/rclone \
     copy /data s3:<bucket>/<prefix> --exclude '*.tmp-*' --transfers 16 --checksum
   ```

   或用 AWS CLI（AWS 之外需加 `--endpoint-url https://…`）：

   ```bash
   docker run --rm -v openmanga_assets-data:/data:ro -e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY \
     amazon/aws-cli s3 sync /data s3://<bucket>/<prefix> --exclude '*.tmp-*'
   ```

   `/data/<key>` 变成 `<prefix><key>`；当 `S3_PREFIX` 为空时省略 `<prefix>`。
3. 停止应用（`docker compose stop api worker`），再运行一次相同的复制以拾取期间的变化，然后在 `.env` 中设置 `STORAGE_DRIVER=s3`、`S3_*` 设置和 `ASSET_CSP_ORIGIN`，并运行 `docker compose up -d`。
4. 打开几个项目并下载一次导出以检查；API 的启动日志会写明下载指向的 origin。在满意之前保留该卷，然后删除它。回切就是反方向的相同复制。

### 使用 S3 的备份

`scripts/backup.sh` 从 `.env` 读取 `STORAGE_DRIVER`。为 `s3` 时，它会和以前一样转储数据库并保存配置，但不归档资源（`manifest.json` 记录 `"storage": "s3"`）：bucket 用 bucket 自己的工具备份——对象版本控制、复制到第二个 bucket，或定时 `rclone sync` 到其他存储。数据库转储和 bucket 副本应尽量在同一时间进行；对象缺失的行会返回 404，没有对应行的对象只是浪费空间。`scripts/restore.sh` 从这样的备份恢复数据库和配置，并提示 bucket 需单独恢复。把旧的本地备份（带 `assets.tar.gz`）恢复到 `s3` 安装中只会恢复数据库，并指向这里：按步骤 2 解压归档并复制到 bucket。

## 上传

只接受 PNG、JPEG 和 WebP，由 magic bytes（`sniffImageMime`）判定，绝不依据声明的 content type；其他一律返回 415。大小会对照 `content-length` 和解析后的文件分别检查 `UPLOAD_MAX_BYTES`（默认 15 MiB），超限返回 413。随后字节用 Sharp 重新编码——`rotate()` 固化 EXIF 方向，重新编码会丢弃包括 GPS 在内的所有其他元数据——输入上限为 40 MP，作为像素炸弹防护（`apps/api/src/lib/uploads.ts`、`packages/image-utils/src/index.ts`）。

## 派生文件与保留

每小时的 `maintenance` 队列任务（`apps/worker/src/handlers/maintenance.ts`，由 `upsertJobScheduler("hourly-cleanup", { every: 3600_000 })` 调度，也可通过 `POST /api/admin/maintenance` 触发）是唯一按定时器删除内容的东西：

| 数据 | 策略 |
| --- | --- |
| 规范参考图、活动的分镜画作、分镜版本历史 | 保留 |
| 缩略图 / preview / web 变体 | 按需生成、缓存、保留 |
| `prompt_ref` 变体 | 30 天未使用后删除，按需重建 |
| 读者链接的页面渲染 | 页面变化时替换；已删除页面的渲染由下一轮清理移除 |
| 导出文件 | `exports.expires_at` 为导出后 30 天；过期后删除文件，任务行保留作历史 |
| 缓存的视频片段 | 只要使用过它们的视频导出仍有文件就保留；随导出一起删除、随其过期删除，或当同一系列更新的渲染不再使用它们时删除 |
| 回收站中的资源 | 在 `deleted_at` 后 30 天硬删除，但在 `locked` 或仍有分镜引用时绝不删除 |
| `TEMP_ROOT` 下的临时文件 | 按任务的目录在用完后移除；超过 6 小时的清扫掉 |
| 会话 | 过期时删除，或撤销后 7 天删除 |
| 密码重置令牌 | 使用后删除，或过期 1 天后删除 |
| 卡在 `processing` 的任务 | 行在 `STALLED_JOB_TIMEOUT_MINUTES`（120）内无写入且队列不再报告其活动时，置为失败（`stalled`），让 UI 和重试解阻塞；生成、音频和导出任务均如此 |
| 批处理提交器永久失败的批量分镜 | 置为失败（`batch_submit_failed`），以便重试 |
| 已发布的 outbox 行 | 7 天后删除 |

同一轮清理还会把服务商凭据重新加密到当前密钥上（`docs/SECURITY.md`）。

### 存储策略

管理员可以在上表之上添加服务器范围的策略（**Admin → Storage**，`GET /api/admin/storage`、`PUT /api/admin/storage/policy`；保存在 `instance_settings` 的 `storagePolicy` 下）：

- **限制。**`maxAgeDays` 和 `maxTotalGb`，任意一个或两者。所有超过年龄限制的可弃置文件都会到期，随后，只要已存储的一切（每个文件和派生文件，无论是否在用）总量仍超过大小限制，就删除其余文件中最旧的，直到低于限制——以先触发的限制为准（`selectForRetention`，`packages/domain/src/retention.ts`）。`kindAges` 为某个类型单独指定年龄以替代 `maxAgeDays`（把导出保留 90 天、渲染缓存 7 天），或为 `null`：绝不因其年龄删除，只为降到大小限制以下而删除。
- **仅可弃置文件**（`storageCandidates`，`packages/services/src/storage-policy.ts`），每个连同其派生文件只计一次：缓存的视频片段、导出文件（任务行保留）、不再被任何分镜展示且未批准、未锁定、未被用作参考的旧 AI 绘制分镜版本、不被任何片段播放的旁白录音、回收站中的文件，以及 `prompt_ref` 副本。绝不删除：分镜展示的画作、已批准或锁定的画作、参考图、封面、缩略图、上传文件（它们无法再生成），以及某行播放的旁白。
- **模式。**`auto` 在每小时维护时删除（保存策略时立即删除），并留下审计记录（`storage.policy_auto`）。`approve` 记录一份摘要（`storagePending`），管理员会在每个页面顶部看到无法关闭的警告，直到管理员批准（`POST /api/admin/storage/approve`，它会排入一个 `storage-apply` 维护任务重新选择文件，因此此后进入使用的文件不会被触碰；审计 `storage.policy_approved`）或修改策略使没有文件到期。即使删除所有可弃置文件后仍无法满足的大小限制（其余都在使用中）也会保留警告，两种模式皆然。
- **试运行。**Storage 标签页显示已存储的内容、按类型的可弃置内容，以及策略现在会删除什么。

### 项目自己的策略与上限

项目所有者可以给它设置自己的策略（**Project settings → Storage**，`GET`/`PUT /api/projects/:id/storage`，`settings.storage`）：`maxAgeDays`、`kindAges` 和 `capGb`，只作用于该项目的同类可弃置文件。它始终单独生效——在每小时的维护中（`enforceProjectPolicies`，审计 `project.storage_auto`）或立即执行（`POST /api/projects/:id/storage/apply`）——先按年龄删除，再由最旧的开始删，直到项目低于上限。当项目存储仍超过上限时（使用中的内容无法删除腾出空间），新的 AI 工作和导出会被拒绝并返回 `storage_cap_exceeded`（409），直到腾出空间或提高上限。服务器范围的策略仍叠加生效。编辑者不能更改它，无论通过表单还是 `PATCH`；MCP 为 `project_storage`。

## 资源库

`GET /api/projects/:projectId/assets` 列出项目的文件，最新的在前，每个都带 `tags`、`collections`、`favourite` 和绘制它的 `model`，并给出在用的 tags、collections 和 models。它可按 `type`、`q`（文件名、类型或 tag）、`tag`、`collection`、`favourite=1`、`characterId` / `locationId` / `propId`（该条目的参考图以及它出现过的分镜的活动画作）、`source`（`generated` 由任务生成——重绘也算，`uploaded` 从文件上传，`derived`：编辑或工具结果）、`model`、`from` / `to`（日期）过滤，并有两种视图：`view=unused`（不是分镜画作、不是参考图、不在看板上、不是封面或缩略图的图片：待清理的旧版本）和 `view=duplicates`（相同字节被多次存储，并排显示）。`PUT /api/assets/:id/marks` 归档一个资源；`POST /api/projects/:projectId/assets/bulk` 批量打标签、收藏到集合、加收藏、移入回收站或恢复（无法移入回收站的资源会被跳过并给出原因）。`GET /api/assets/:id` 补充它来自何处（`source`：任务、服务商、模型和模板，上传的文件名，工具）以及什么在用它（`usedBy`）。`GET /api/assets/:id/similar` 用近重复查找器的特征（`asset_features`，按需生成）为项目最新的 600 张图片打分，不使用 AI。MCP 为 `asset_library`。

## 溯源

`buildProvenance`（`packages/services/src/provenance.ts`）记录输出的来源，针对某个章节、某些页面或项目：应用构建、最新的故事修订、每个分镜的活动画作及其制作方式（任务、服务商、模型、模板和版本，编译后提示词的 SHA-256，生效的 prompt-lab 规则——或者上传、编辑或工具）、分镜的角色、地点和道具所依据的参考图（生成或上传，资源库中文件的许可信息另注）、播放的旁白音色、计划和旁白背后的文本工作（模板、模型、任务数量）、排字字体及其许可，以及备注。`GET /api/projects/:id/provenance?chapterId=&format=json|md` 返回它，MCP 的 `get_provenance` 同样可返回；带 `provenance: true` 的导出会把它作为 `…_provenance.json` 和 `…_provenance.md` 放在文件旁边一并交付。不嵌入 Content Credentials（C2PA）。

## 无障碍

`GET /api/projects/:id/accessibility?chapterId=` 在没有 AI 的情况下检查：有多少分镜的 alt 文本是手写的（`PATCH /api/panels/:id { altText }`，锁定的分镜也允许；其余从其节拍、文字和声音描述，`GET /api/pages/:id/alt-text`），哪些没有任何可用于描述的内容；漫画页面的分镜编号与分镜实际位置不一致的情况（`expectedReadingOrder`：行从上到下，每行从左到右或从右到左）；以及 WCAG 4.5:1 对比度不达标的排字（相对于其气泡），或小于该格式可读大小的排字（`MIN_TEXT_SHARE`：漫画页面为页宽的 1.6%，6 英寸页面上约 7 pt；条漫为 2.8%，手机上约 11 px；影片为 2%）。`GET /api/projects/:id/transcript` 以一段 Markdown 文本返回旁白。健康检查显示全部内容；读者链接和系列阅读器为每个页面图片提供 alt 文本；MCP 为 `get_accessibility`。

## 删除

项目和重要资源先进入回收站（`deleted_at`）；永久删除需要先经过这一步，然后同时删除行和文件（包括派生文件）。`assets.hardDelete` 会连同变体一起删除资源。分镜画作版本在其仍是分镜的活动画作时不能移入回收站，`DELETE /api/assets/:id` 会拒绝锁定的参考图。删除角色、地点或道具会以相同时间戳删除其参考图；恢复它会恰好恢复那些。

两类文件跳过回收站并立即离开磁盘：

- **导出**：`DELETE /api/exports/:id`，或对每个已完成的导出执行 `DELETE /api/projects/:projectId/exports`（运行中的导出和导入记录会保留）。排队中或运行中的导出必须先取消。
- **旁白音频**：`DELETE /api/chapters/:id/narration/audio`（用 `?language=` 指定单条轨道）或 `DELETE /api/projects/:projectId/narration/audio` 删除所有录音；旁白文本保留。该范围内有排队的或运行中的合成时会被拒绝。

## 磁盘用量

`GET /api/projects/:projectId` 返回 `disk`：项目每个已存储文件的字节数，按类别划分（`artwork`、`references`、`narration`、`exports`、`renderCache`——缓存的视频片段、`derived`——变体和其他资源），并给出回收站中的部分。
数据库行不计入。
