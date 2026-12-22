> 中文译本，对应英文原文 [docs/VIDEO_PROVIDERS.md](../VIDEO_PROVIDERS.md)。翻译可能滞后于英文原文。

# AI 视频服务商：适配器背后的 API 事实（调研于 2026-10-13）

来源仅为公开文档。未注册任何服务、未进行付费调用、未使用任何凭据。在文档含糊之处或某说法属于推断之处，会标记为 **[ambiguous]** 或 **[inferred]**。

给未来更新者的提示。每个 fal 模型都有一个机器可读页面，位于 `https://fal.ai/models/<endpoint-id>/llms.txt`，包含定价、输入 schema 和输出 schema。OpenAPI 版本位于 `https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=<endpoint-id>`。公开目录位于 `https://api.fal.ai/v1/models?category=image-to-video`（用 `cursor` 分页；无需密钥，但有速率限制）。Fal 的文档索引是 https://fal.ai/docs/llms.txt，每个文档页面也以 `.md` 形式提供。

---

## 1. fal.ai（优先）

### 1.1 认证
- 请求头：`Authorization: Key $FAL_KEY`（方案是 `Key`，不是 `Bearer`）。来源：https://fal.ai/docs/model-apis/model-endpoints/queue

### 1.2 队列 API（https://fal.ai/docs/documentation/model-apis/inference/queue ，内容同上 https://fal.ai/docs/model-apis/model-endpoints/queue）

**提交：** `POST https://queue.fal.run/<endpoint-id>`，模型输入作为 JSON body。示例响应：
```json
{
  "request_id": "764cabcf-b745-4b3e-ae38-1200304cf45b",
  "response_url": "https://queue.fal.run/fal-ai/flux/schnell/requests/764cabcf.../response",
  "status_url":   "https://queue.fal.run/fal-ai/flux/schnell/requests/764cabcf.../status",
  "cancel_url":   "https://queue.fal.run/fal-ai/flux/schnell/requests/764cabcf.../cancel",
  "queue_position": 0
}
```

**状态：** `GET https://queue.fal.run/<id>/requests/{request_id}/status`。添加 `?logs=1` 以包含 runner 日志。
- 状态为 `IN_QUEUE`、`IN_PROGRESS` 和 `COMPLETED`。OpenAPI 的 `QueueStatus` 枚举只有这三个。
- `IN_QUEUE` 响应携带 `queue_position`。
- `IN_PROGRESS` 响应携带 `logs: [{message, timestamp}]`。
- `COMPLETED` 响应携带 `logs` 和 `metrics.inference_time`（秒）。
- **失败也会以 `COMPLETED` 结束。** 失败的请求携带 `error`（人类可读字符串）和 `error_type`（机器可读）。在获取结果之前始终检查 `error`。
- 还有 SSE 流：`GET .../requests/{id}/status/stream?logs=1`（`text/event-stream`）。它会保持打开直到 `COMPLETED`。

**结果：** `GET https://queue.fal.run/<id>/requests/{request_id}`。提交返回的 `response_url` 以 `/response` 结尾。

**取消：** `PUT https://queue.fal.run/<id>/requests/{request_id}/cancel`。可能的响应：
- `202 {"status":"CANCELLATION_REQUESTED"}`。如果请求已经在运行，它可能仍会完成。
- `400 {"status":"ALREADY_COMPLETED"}`
- `404 {"status":"NOT_FOUND"}`

**路径陷阱 [ambiguous]：** 对于多段 id，例如 `fal-ai/kling-video/v3/pro/image-to-video`，文档在请求 URL 使用哪条路径上存在分歧。
- 官方 JS 客户端（`@fal-ai/client@1.10.1`，`src/queue.js`）只用 `owner/alias` 构建状态、结果和取消 URL，例如 `https://queue.fal.run/fal-ai/kling-video/requests/{id}/status`。
- 每个模型的 OpenAPI 列出完整路径，`/fal-ai/kling-video/v3/pro/image-to-video/requests/{request_id}/status`。
- **建议：** 存储并使用提交返回的 `status_url`、`response_url` 和 `cancel_url`，不要重新构建它们。
- 来源：https://cdn.jsdelivr.net/npm/@fal-ai/client@1.10.1/src/queue.js 和 https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=fal-ai/kling-video/v3/pro/image-to-video

**有用的请求头**（来自队列文档）：

| 请求头 | 作用 |
|---|---|
| `X-Fal-Request-Start-Timeout: <seconds>` | 处理开始前的服务器端截止时间。超过后，服务器返回 504 并带 `X-Fal-Request-Timeout-Type: user`，且不重试。 |
| `X-Fal-No-Retry: 1` | 禁用自动重试。默认情况下，503、504 或连接错误会重新排队并最多重试 10 次。 |
| `X-Fal-Queue-Priority: normal\|low` | 队列优先级。 |
| `X-Fal-Store-IO: 0` | 阻止 fal 存储 JSON 载荷，否则会保留 30 天。 |
| `X-Fal-Object-Lifecycle-Preference: {"expiration_duration_seconds": N}` | 设置输出媒体存活多久。`null` 表示不过期。 |

- 队列没有大小限制，请求从不被丢弃。

### 1.3 Webhook（https://fal.ai/docs/model-apis/model-endpoints/webhooks）
- 将 webhook 作为查询参数传入：`POST https://queue.fal.run/<id>?fal_webhook=https://your.host/hook`。
- POST body 是 `{request_id, gateway_request_id, status: "OK"|"ERROR", payload, error?, payload_error?}`。
  - 在 `ERROR` 时，`error` 看起来像 `"Invalid status code: 422"`，`payload` 保存错误的 `detail`。
  - 如果结果不是有效 JSON，`payload` 为 `null`，`payload_error` 解释原因。
- 你的端点必须返回 2xx。
  - 首次投递尝试在 15 秒后超时。重试在 120 秒后超时。
  - 重试最多持续 31 次，直到存储的结果过期。大约是完成后 1 小时，或对于 10 KB 及以上的结果约 6 分钟。
  - `3xx` 响应是永久失败。
  - 解析到私有或环回 IP 的 URL 会被丢弃。
- **让处理器在 `request_id` 上幂等。**
- 签名校验：
  - 请求头：`X-Fal-Webhook-Request-Id`、`X-Fal-Webhook-User-Id`、`X-Fal-Webhook-Timestamp`、`X-Fal-Webhook-Signature`（hex）。
  - 签名消息：`request_id\nuser_id\ntimestamp\nhex(sha256(raw body))`，用 ED25519 验证。
  - 公钥：JWKS 位于 `https://rest.fal.ai/.well-known/jwks.json`。
  - 允许的时钟偏差为 ±300 秒。
- 我们的应用是自托管的，位于 cloudflared 之后，因此轮询更简单且足够。Webhook 是可选的。

### 1.4 错误
**模型或校验错误**（https://fal.ai/docs/model-apis/errors）：
- body 是 `{"detail": [ {loc, msg, type, url, ctx?, input?, categories?} ]}`。检查 `X-Fal-Needs-Retry` 请求头。
- `type` 值：

| `type` | 状态码 | 说明 |
|---|---|---|
| `internal_server_error` | 500 | |
| `generation_timeout` | 504 | |
| `downstream_service_error` | 500 | |
| `downstream_service_unavailable` | 500 | 合作方 API 故障 |
| `content_policy_violation` | 422 | 不可重试。`categories` 可能包括 `sexual`、`violence`、`model_moderated` 等。 |
| `no_media_generated` | 422 | |
| `value_error`, `input_value_error`, `missing` | 422 | |
| `image_too_small`, `image_too_large` | 422 | `ctx` 给出最小或最大尺寸。 |
| Pydantic 类型（`enum`, `string_type`, …） | 422 | 原样透传。 |

- **依赖 `type`，绝不要解析 `msg`。**

**请求或基础设施错误**（https://fal.ai/docs/documentation/model-apis/request-errors）：
- body 是 `{detail, error_type}`。
- `error_type` 值：
  - `request_timeout`（504）和 `startup_timeout`（504）。
  - `runner_*`（5xx）：瞬态，因此重试。
  - `client_cancelled`（499）。
  - `bad_request`（400）。
  - `internal_error`（500）。

**并发**（https://fal.ai/docs/model-apis/rate-limits）：
- 新账户可以运行 **2 个并发**的 `IN_PROGRESS` 请求。
- 自助限制随购买额度升至 **40**。
- 使用队列时，额外的请求只是在 `IN_QUEUE` 中等待，绝不会被拒绝。
- 在直接 `fal.run` 上，你会得到 `429`，类型为 `concurrent_requests_limit`，并带有 `X-Fal-needs-retry: 1` 请求头。
- Fal 也可能对热门模型施加每端点限制。

**失败时的计费**（https://fal.ai/docs/model-apis/faq）：
- 5xx 错误从不收费。
- 如果 runner 在发现错误之前花费了 GPU 时间，422 错误可能仍会计费。
- 冷启动不收费。

### 1.5 传入输入图像（https://fal.ai/docs/documentation/model-apis/fal-cdn）
1. **公开 URL：** 任何不需要 cookie 或认证请求头的 HTTPS URL。预签名 S3/GCS/R2 URL 也可用。需要 `Authorization` 请求头的 URL 不行。
2. **Data URI：** `data:image/png;base64,...`。“某些模型”接受它，fal 说它“不建议用于大于几 KB 的文件”。有些模型页面明确说明这一点，例如 Wan 2.5 和 2.6：“必须是公开可访问的或 base64 data URI”。
3. **fal CDN 上传（推荐）：** 原始 HTTP 流程，取自 `@fal-ai/client` 的 `src/storage.js`。
   - 调用 `POST https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3`。
     - 请求头：`Authorization: Key …`。
     - Body：`{"content_type":"image/png","file_name":"x.png"}`。
     - 响应是 `{upload_url, file_url}`。
   - 用原始字节和 `Content-Type` 调用 `PUT <upload_url>`。
   - 将 `file_url`（例如 `https://v3b.fal.media/files/b/...`）用作模型的 `image_url`。
   - 超过 90 MB 的文件通过 `initiate-multipart` 以 10 MB 分片上传。这对图像无关紧要。
   - 上传时可以发送可选的 `X-Fal-Object-Lifecycle` 请求头来设置过期。
   - **[inferred]** 这是一个内部客户端端点，不是有文档的 REST API。请锁定客户端的行为，或使用 `@fal-ai/client` 包的 `fal.storage.upload(blob)`。
- **大小限制因模型而异。** 上传层没有限制。示例：
  - Seedance 2.0：JPEG、PNG 或 WebP，最大 30 MB。
  - Kling 3 turbo：jpg 或 png，最大 50 MB，每边至少 300 px，宽高比在 1:2.5 和 2.5:1 之间。
  - Wan 2.7：最大 20 MB。
  - Wan 2.6：每个维度在 240 到 7680 px 之间。
  - Veo 3.1 i2v：720p 或更大，16:9 或 9:16。其他比例会被裁剪。

### 1.6 结果结构与保留
- 视频模型返回 `{"video": File|VideoFile, ...}`，另外 Wan 和 Seedance 上有 `seed`，Wan 上有 `actual_prompt`。
- `File` 有 `url`、`content_type`、`file_name` 和 `file_size`。除 `url` 外都可为空。
- `VideoFile`（Wan 2.5 及以后、Grok、Wan 3）增加 `width`、`height`、`fps`、`duration` 和 `num_frames`。来源：每个模型的 OpenAPI，例如 https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=wan/v2.6/image-to-video
- 保留：
  - 输出媒体位于 `v3.fal.media` / `v3b.fal.media` 上。它默认公开，并且“默认至少可用 7 天”（https://fal.ai/docs/model-apis/faq）。
  - 你可以用 `X-Fal-Object-Lifecycle-Preference` 配置保留期。过期文件会被永久删除（https://fal.ai/docs/model-apis/data-retention）。
  - **立即下载到我们自己的存储。**
  - JSON 载荷保留 30 天。

### 1.7 成本报告
- **队列和结果响应不包含成本。** 它们报告的唯一指标是 `metrics.inference_time`。
- 要获取实际成本，请使用 Platform API：
  - 调用 `GET https://api.fal.ai/v1/models/billing-events?request_id=<id>`（多个 id 可用逗号分隔）。
  - 每条记录包含 `cost_subtotal`、`cost_discount`、`cost_total` 和 `cost_estimate_nano_usd`。
  - 密钥需要 `billing:usage:read`、`auth:keys:read` 和 `account:users:read` 权限（`BILLING` 或 `FULL` 预设）。带标签来源的事件是“延迟的”。
  - 来源：https://fal.ai/docs/platform-apis/v1/models/billing-events.md
- 预检估算：
  - `GET https://api.fal.ai/v1/models/pricing?endpoint_id=…` 返回 `{unit_price, unit, currency}`。
  - `POST https://api.fal.ai/v1/models/pricing/estimate` 接受 `estimate_type: unit_price|historical_api_price`。
  - 来源：https://fal.ai/docs/platform-apis/v1/models/pricing.md 和 https://fal.ai/docs/platform-apis/v1/models/pricing/estimate.md
- **实用做法：** 在提交时根据有文档的公式自行计算成本（见下表），然后可选地稍后用 billing-events 核对。

### 1.8 模型目录（id、输入、价格）
这些表格从每个模型的 `https://fal.ai/models/<id>/llms.txt` 提取；API 页面是 `https://fal.ai/models/<id>/api`。除非标记为 **req**，所有参数都是可选的。在 fal schema 中以字符串给出的时长会加引号。

#### Wan（阿里巴巴）

| 端点 id | 关键输入 | 时长 | 分辨率 / AR | 价格 |
|---|---|---|---|---|
| `fal-ai/wan-25-preview/image-to-video` | **prompt**（≤1500 字符），**image_url**（URL 或 data URI），`audio_url`（BGM），`negative_prompt`（≤500），`enable_prompt_expansion`=true，`seed`，`enable_safety_checker` | `"5"`,`"10"` | `480p`,`720p`,`1080p`（默认）/ AR 跟随图像 | 480p $0.05/秒，720p $0.10/秒，1080p $0.15/秒 |
| `fal-ai/wan-25-preview/text-to-video` | 同上，外加 `aspect_ratio` `16:9`,`9:16`,`1:1` | `"5"`,`"10"` | 同上 | 同上 |
| `fal-ai/wan/v2.2-a14b/image-to-video` | **image_url**，**prompt**，`end_image_url`（FLF），`num_frames` 17–161（默认 81），`frames_per_second` 4–60（默认 16），`negative_prompt`，`seed`，`resolution`，`aspect_ratio` `auto`/`16:9`/`9:16`/`1:1`，`num_inference_steps`（27），`guidance_scale`（3.5），`guidance_scale_2`，`shift`，`acceleration` `none`/`regular`，`interpolator_model` `none`/`film`/`rife`，`num_interpolated_frames`，`video_quality`，`enable_prompt_expansion` | 由帧数设置（16 fps 下 81 帧 ≈ 5 秒） | `480p`,`580p`,`720p` | 480p $0.04/秒，580p $0.06/秒，720p $0.08/秒（“16 fps 下的视频秒数”） |
| `fal-ai/wan/v2.2-a14b/text-to-video` | 同上，不含图像 | 同上 | 同上 | 同上 |
| `fal-ai/wan/v2.2-5b/image-to-video` | 与 A14B 类似 | 帧数 | `580p`,`720p` | **每个视频 $0.15**（固定） |
| `wan/v2.6/image-to-video` | **prompt**，**image_url**（URL 或 data URI，240–7680 px），`audio_url`，`negative_prompt`，`enable_prompt_expansion`，`multi_shots`，`seed` | `"5"`,`"10"`,`"15"` | `720p`,`1080p` | 720p $0.10/秒，1080p $0.15/秒 |
| `wan/v2.6/image-to-video/flash` | 同上，外加 `generate_audio`（默认 true；静音价格“减半”） | 同上 | 同上 | 720p $0.05/秒，1080p $0.075/秒 **[ambiguous: 该费率是否包含音频]** |
| `fal-ai/wan/v2.7/image-to-video` | `prompt`，`image_url`（≤20 MB），`end_image_url`，`video_url`（续接），`audio_url`，`negative_prompt`，`seed` | 2–15（整数） | `720p`,`1080p` | 720p $0.10/秒，1080p $0.15/秒 |
| `alibaba/wan-3.0/image-to-video` | **start_image_url**，`end_image_url`，`prompt`，`audio`（默认 **true**），`enable_prompt_expansion`，`enable_thinking`，`seed` | 2–30（整数，默认 5；`null` = 模型自行选择） | `480p`,`720p`,`1080p`（默认）；AR `adaptive`,`16:9`,`4:3`,`1:1`,`3:4`,`9:16` | 480p $0.05/秒，720p $0.10/秒，1080p $0.20/秒 |
| `alibaba/wan-3.0/text-to-video` | （未抓取；同一家族） | | | |

#### Kling（快手）
在 fal 上，Kling 没有 `resolution` 参数。将 fal 的价格与 Kling 官方价格表比较后表明，**standard 表示 720p，pro 表示 1080p** **[inferred]**。

| 端点 id | 关键输入 | 时长 | AR | 价格 |
|---|---|---|---|---|
| `fal-ai/kling-video/v2.5-turbo/standard/image-to-video` | **prompt**，**image_url**，`negative_prompt`（默认 “blur, distort, and low quality”），`cfg_scale` 0–1（0.5）。无尾帧。 | `"5"`,`"10"` | 来自图像 | 每 5 秒 $0.21，之后 $0.042/秒 |
| `fal-ai/kling-video/v2.5-turbo/pro/image-to-video` | 同上，外加 `tail_image_url`（结束帧） | `"5"`,`"10"` | 来自图像 | 每 5 秒 $0.35，之后 $0.07/秒 |
| `fal-ai/kling-video/v2.5-turbo/pro/text-to-video` | **prompt**，`aspect_ratio`，`negative_prompt`，`cfg_scale` | `"5"`,`"10"` | `16:9`,`9:16`,`1:1` | 每 5 秒 $0.35 |
| `fal-ai/kling-video/v2.6/pro/image-to-video` | **prompt**，**start_image_url**，`end_image_url`，`generate_audio`（默认 **true**），`voice_ids`，`negative_prompt` | `"5"`,`"10"` | 来自图像 | 无音频 $0.07/秒，有音频 $0.14/秒，带人声的音频 $0.168/秒 |
| `fal-ai/kling-video/v3/standard/image-to-video` | `prompt` 或 `multi_prompt`，**start_image_url**，`end_image_url`，`generate_audio`（默认 **true**），`elements`，`shot_type`，`negative_prompt`，`cfg_scale` | `"3"`…`"15"` | 来自图像 | 无音频 $0.084/秒，有音频 $0.126/秒 |
| `fal-ai/kling-video/v3/pro/image-to-video` | 同上 | `"3"`…`"15"` | 来自图像 | 无音频 $0.112/秒，有音频 $0.168/秒，带人声的音频 $0.196/秒 |
| `fal-ai/kling-video/v3/pro/text-to-video` | 同上，外加 `aspect_ratio` | `"3"`…`"15"` | `16:9`,`9:16`,`1:1` | 同 v3 pro |
| `fal-ai/kling-video/v3/turbo/standard/image-to-video` | `prompt`/`multi_prompt`，**image_url**（jpg/png，≤50 MB，≥300 px，AR 在 1:2.5 和 2.5:1 之间） | `"3"`…`"15"` | 来自图像 | $0.112/秒 |

fal 上还列出了：`fal-ai/kling-video/o3/*` 和 `fal-ai/kling-video/v3/4k/*`。

**注意：`generate_audio` 在 v2.6 和 v3 上默认为 true。显式发送 `false` 以获得更便宜的静音费率。**

#### 通过 fal 使用 Google Veo 3.1 Fast
**[ambiguous] 可用性：** 这些 llms.txt 页面仍能加载，但这些 id 从 fal 的模型目录 API 返回*无元数据*，并且它们未出现在 image-to-video 或 text-to-video 类别列表中。Kling、Wan 和其他模型确实会出现。在发布前检查 https://fal.ai/models/fal-ai/veo3.1/fast/image-to-video 。Google 自己的 Omni Flash 在 fal 上有列出（见下文）。

| 端点 id | 关键输入 | 时长 | 分辨率 / AR | 价格 |
|---|---|---|---|---|
| `fal-ai/veo3.1/fast/image-to-video` | **prompt**，**image_url**（≥720p，16:9 或 9:16，否则裁剪），`aspect_ratio` `auto`/`16:9`/`9:16`，`negative_prompt`，`resolution`，`generate_audio`（默认 **true**），`seed`，`auto_fix`，`safety_tolerance` `"1"`–`"6"`（默认 `"4"`） | `"4s"`,`"6s"`,`"8s"`（默认 8s） | `720p`（默认）,`1080p`,`4k` | 无音频 $0.10/秒，有音频 $0.15/秒（720p/1080p）；4k 下 $0.30 / $0.35 |
| `fal-ai/veo3.1/fast`（t2v） | 同上，不含图像；`aspect_ratio` `16:9`,`9:16` | 同上 | 同上 | 同上 |
| `fal-ai/veo3.1/fast/first-last-frame-to-video` | **first_frame_url**，**last_frame_url**，其余同上 | 同上 | 同上 | 同上 |

#### Seedance（字节跳动）
大多数 Seedance 模型按 token 定价：tokens = (height × width × 24 fps × duration) / 1024。480p（864×480）下 5 秒片段为 48,600 tokens，720p 下为 108,000 tokens **[推断的尺寸；1080p 的结果与 fal 自己的 $0.243 示例相符]**。

| 端点 id | 关键输入 | 时长 | 分辨率 / AR | 价格 |
|---|---|---|---|---|
| `fal-ai/bytedance/seedance/v1/pro/fast/image-to-video` | **prompt**，**image_url**，`aspect_ratio`（`21:9`,`16:9`,`4:3`,`1:1`,`3:4`,`9:16`,`auto`），`resolution`，`camera_fixed`，`seed`（-1 = 随机），`num_frames` 29–289。无结束帧。 | `"2"`…`"12"` | `480p`,`720p`,`1080p`（默认） | 每 1M tokens $1.0（5 秒 1080p ≈ $0.243） |
| `fal-ai/bytedance/seedance/v1/pro/image-to-video` | 同上，外加 `end_image_url` | `"2"`…`"12"` | 同上 | 每 1M tokens $2.5（5 秒 1080p ≈ $0.62） |
| `fal-ai/bytedance/seedance/v1/lite/image-to-video` | **已弃用。** 请求会被重路由到 1.0 Pro Fast，且 `end_image_url` 被忽略。 | | | |
| `fal-ai/bytedance/seedance/v1.5/pro/image-to-video` | **prompt**，**image_url**，`end_image_url`，`aspect_ratio`，`resolution`，`camera_fixed`，`seed`，`generate_audio`（默认 **true**） | `"4"`…`"12"` | `480p`,`720p`（默认）,`1080p` | 有音频每 1M tokens $2.4，无音频 $1.2（5 秒 720p 有音频 ≈ $0.26） |
| `bytedance/seedance-2.0/image-to-video` | **prompt**，**image_url**（JPEG/PNG/WebP ≤30 MB），`end_image_url`，`resolution`，`aspect_ratio`（`auto`,`21:9`,`16:9`,`4:3`,`1:1`,…），`generate_audio`（默认 **true**，**价格相同**），`bitrate_mode`，`codec` `auto`/`H264`/`H265`，`end_user_id` | `"auto"`,`"4"`…`"15"` | `480p`,`720p`（默认）,`1080p`,`4k` | 每 1k tokens $0.014（720p 下约 $0.3034/秒，1080p 下 $0.682/秒） |
| `bytedance/seedance-2.0/fast/image-to-video` | 同上；仅 480p 和 720p | 同上 | | 每 1k tokens $0.0112（720p 下约 $0.2419/秒） |
| `bytedance/seedance-2.0/mini/image-to-video` | 同上；仅 480p 和 720p | 同上 | | 480p 约 $0.0721/秒，720p $0.1547/秒 |
| `bytedance/seedance-2.0/text-to-video` | **prompt** 加上 2.0 的选项 | 同上 | | 同 2.0 |

fal 上还列出了：`bytedance/seedance-2.5/*` 和 `bytedance/seedance-2.0/us/*`。

**2.0 上 `duration` 默认是 `"auto"`。始终显式发送它。**

#### MiniMax Hailuo
在 fal 上，除 02 Standard 之外的 Hailuo 模型没有分辨率参数；页面标题说明了分辨率。

| 端点 id | 关键输入 | 时长 | 分辨率 | 价格 |
|---|---|---|---|---|
| `fal-ai/minimax/hailuo-02/standard/image-to-video` | **prompt**，**image_url**，`end_image_url`，`resolution` `512P`/`768P`，`prompt_optimizer`（默认 true） | `"6"`,`"10"` | 512P / 768P | 768P 下 $0.045/秒（每 6 秒 $0.27）；512P 下约 $0.017/秒 |
| `fal-ai/minimax/hailuo-02/pro/image-to-video` | **prompt**，**image_url**，`end_image_url`，`prompt_optimizer` | 6 秒（无参数） | 1080p | $0.08/秒（每 6 秒 $0.48） |
| `fal-ai/minimax/hailuo-02/standard/text-to-video` | **prompt**，`duration`，`prompt_optimizer` | `"6"`,`"10"` | 768P | $0.045/秒 |
| `fal-ai/minimax/hailuo-2.3/standard/image-to-video` | **prompt**，**image_url**，`prompt_optimizer`。无结束帧。 | `"6"`,`"10"` | 768p | 每 6 秒 $0.28，每 10 秒 $0.56 |
| `fal-ai/minimax/hailuo-2.3/pro/image-to-video` | **prompt**，**image_url**，`prompt_optimizer` | 6 秒 | 1080p | 每个视频 $0.49 |
| `fal-ai/minimax/hailuo-2.3-fast/standard/image-to-video` | **prompt**，**image_url**，`prompt_optimizer` | `"6"`,`"10"` | 768p | 每 6 秒 $0.19，每 10 秒 $0.32 |
| `fal-ai/minimax/hailuo-2.3/standard/text-to-video` | **prompt**，`duration`，`prompt_optimizer` | `"6"`,`"10"` | 768p | 每 6 秒 $0.28 |
| `minimax/h3/image-to-video`（当前 MiniMax 旗舰） | **prompt**，`image_url`，`end_image_url`（二者可单独给出），`duration`，`resolution`，`seed`，`target_audio_url`，`prompt_expansion_mode` | 5–15（整数） | `480P`,`768P` 原生；`2K`（默认）,`4K` 放大 | 480P $0.05/秒，768P $0.06/秒，2K $0.13/秒，4K $0.16/秒 |

MiniMax 现在将 Hailuo 2.3 和 02 列为**旧版**，并将 H3 视为当前版本（https://platform.minimax.io/docs/guides/pricing-paygo.md）。

#### xAI Grok Imagine 视频

| 端点 id | 关键输入 | 时长 | 分辨率 / AR | 价格 |
|---|---|---|---|---|
| `xai/grok-imagine-video/image-to-video` | **prompt**，**image_url**，`duration`，`resolution`，`aspect_ratio`（`auto`,`16:9`,`4:3`,`3:2`,`1:1`,`2:3`,`3:4`,`9:16`） | 1–15（整数，默认 6） | `480p`,`720p`（默认） | 480p $0.05/秒，720p $0.07/秒，另加每张输入图像 $0.002 |
| `xai/grok-imagine-video/text-to-video` | **prompt**，`duration`，`resolution`，`aspect_ratio` | 1–15 | 同上 | 同上，不含图像费用 |
| `xai/grok-imagine-video/v1.5/image-to-video` | **prompt**，**image_url**，`duration`，`resolution` | 1–15 | `480p`,`720p`,`1080p` | 480p $0.08/秒，720p $0.14/秒，1080p $0.25/秒，另加每张图像 $0.01 |
| `xai/grok-imagine-video/v1.5/lite/image-to-video` | 同上 | 1–15 | 同上 | **480p $0.02/秒，720p $0.03/秒**，1080p $0.14/秒，另加每张图像 $0.01（5 秒 720p = $0.16） |

fal 的 schema 没有音频标志。**[ambiguous]** 输出是否包含音频。

#### Luma Ray

| 端点 id | 关键输入 | 时长 | 分辨率 / AR | 价格 |
|---|---|---|---|---|
| `fal-ai/luma-dream-machine/ray-2/image-to-video` | **prompt**，`image_url`，`end_image_url`，`aspect_ratio`（`16:9`,`9:16`,`4:3`,`3:4`,`21:9`,`9:21`），`loop`，`resolution` | `"5s"`,`"9s"` | `540p`（默认）, `720p`（2 倍价格）, `1080p`（4 倍） | 540p 下每 5 秒 $0.50；9 秒花费 2 倍 |
| `fal-ai/luma-dream-machine/ray-2-flash/image-to-video` | 同上 | 同上 | 同上 | 540p 下每 5 秒 $0.20 |
| `fal-ai/luma-dream-machine/ray-2`（t2v） | **prompt**，`aspect_ratio`，`loop`，`resolution`，`duration` | 同上 | 同上 | 540p 下每 5 秒 $0.50 |
| `luma/agent/ray/v3.2/image-to-video`（当前） | **prompt**，`image_url`，`end_image_url` 或 `keyframes` + `keyframe_indexes`，`aspect_ratio`（`3:4`,`4:3`,`1:1`,`9:16`,`16:9`,`21:9`），`resolution`，`loop`，`hdr` | `"5s"`（10 秒需要关键帧） | `540p`,`720p`,`1080p` | 540p 下每 5 秒 $0.15，720p 下 $0.30，1080p 下 $1.20 |

**[ambiguous]** Ray 2 的 id 也缺失于 fal 的目录列表（与 Veo 3.1 相同的注意事项）。

#### Pika

| 端点 id | 关键输入 | 时长 | 分辨率 / AR | 价格 |
|---|---|---|---|---|
| `fal-ai/pika/v2.2/image-to-video` | **image_url**，**prompt**，`seed`，`negative_prompt`，`resolution`，`duration` | 5, 10 | `720p`,`1080p` | 720p 下每 5 秒 $0.20，1080p 下 $0.45 |
| `fal-ai/pika/v2.2/text-to-video` | **prompt** 加上 `aspect_ratio`（`16:9`,`9:16`,`1:1`,`4:5`,`5:4`,`3:2`,`2:3`） | 5, 10 | 同上 | 同上 |
| `fal-ai/pika/v2.2/pikaframes` | **image_urls**（2–5 个关键帧），`transitions`（总计 ≤25 秒），`prompt` | 默认每个转场 5 秒 | 同上 | 720p $0.04/秒，1080p $0.06/秒；最低 5 秒 |

#### fal 上其他值得注意的模型（未要求，但相关）
- `fal-ai/pixverse/v6/image-to-video`
  - 有一个 **`style` 枚举：`anime`、`3d_animation`、`clay`、`comic`、`cyberpunk`**。
  - 其他输入：时长 1–15，分辨率 `360p`/`540p`/`720p`/`1080p`，`generate_audio_switch`。
  - 价格：720p 无音频 $0.045/秒，有音频 $0.060/秒；360p $0.025/秒。
  - 来源：https://fal.ai/models/fal-ai/pixverse/v6/image-to-video/llms.txt
- `google/gemini-omni-flash/v1.1/image-to-video`
  - 输入：**image_url**，`end_image_url`，`aspect_ratio` `16:9`/`9:16`，`resolution` `360p`/`720p`/`1080p`/`4k`，时长 3–10（默认 8）。
  - 价格：360p $0.03/秒，720p $0.10/秒，1080p $0.15/秒。
  - 来源：https://fal.ai/models/google/gemini-omni-flash/v1.1/image-to-video/llms.txt

---

## 2. 通过 Gemini API 使用 Google Veo（https://ai.google.dev/gemini-api/docs/veo，最后更新于 2026-10-08）

**模型：**

| 模型 id | 状态 |
|---|---|
| `veo-3.1-generate-preview` | 预览 |
| `veo-3.1-fast-generate-preview` | 预览 |
| `veo-3.1-lite-generate-preview` | 预览（自 2026 年 3 月起） |
| `veo-3.0-generate-001`, `veo-3.0-fast-generate-001` | 已弃用 |

**没有 GA 的 Veo 3.1 id**。Google 的视频概览现在推荐 **Gemini Omni Flash**（`gemini-omni-1.1-flash`，GA）作为默认视频模型，Veo 则保留用于场景扩展、最后一帧控制和旧有流水线（https://ai.google.dev/gemini-api/docs/video）。

**提交：**
```
POST https://generativelanguage.googleapis.com/v1beta/models/veo-3.1-fast-generate-preview:predictLongRunning
x-goog-api-key: $GEMINI_API_KEY
Content-Type: application/json
{
  "instances": [{
    "prompt": "...",
    "image":     {"inlineData": {"mimeType": "image/png", "data": "<base64>"}},
    "lastFrame": {"inlineData": {"mimeType": "image/png", "data": "<base64>"}}
  }],
  "parameters": { "aspectRatio": "16:9", "durationSeconds": "8", "resolution": "720p", "personGeneration": "allow_adult" }
}
```
- 响应是 `{ "name": "<operation name>" }`。
- **注意：** Gemini API REST 示例使用 `inlineData {mimeType, data}`。`bytesBase64Encoded` 是 Vertex AI 的形状，不出现在这些文档中。
- `lastFrame` 必须与 `image` 一起使用。
- `referenceImages` 接受最多 3 个 `{image, referenceType:"asset"}`（仅 3.1 和 3.1 Fast）。
- `video` 用于扩展（3.1 和 3.1 Fast）。

**参数**（来自 “Veo API parameters and specifications” 表）：

| 参数 | 值 |
|---|---|
| `aspectRatio` | `"16:9"`（默认）、`"9:16"` |
| `durationSeconds` | `"4"`、`"6"`、`"8"`。使用 1080p、4k、参考图或扩展时**必须为 "8"**。 |
| `resolution` | `"720p"`（默认）、`"1080p"`（仅 8 秒）、`"4k"`（仅 8 秒；Lite 不支持）。扩展仅支持 720p。 |
| `personGeneration` | t2v 和扩展：仅 `"allow_all"`。i2v、插值和参考图：仅 `"allow_adult"`。在欧盟、英国、瑞士和中东及北非地区，仅允许 `allow_adult`。 |
| `seed` | 可用；“略微改善”确定性。 |
| `numberOfVideos` | 1（每个请求仅一个视频）。 |
| `generateAudio` | **在 Gemini API 中不是参数。** 文档说音频对每个 Veo 3.x 模型“始终开启”。fal 的封装确实暴露了 `generate_audio`。 |
| `negativePrompt` | **[ambiguous]** 未列在当前参数表中。旧文档有它。不要依赖它。 |

- 输出为 24 fps。
- 文本提示词限制为 1,024 tokens。

**轮询与下载：**
- 使用 `GET https://generativelanguage.googleapis.com/v1beta/{operation name}` 和 `x-goog-api-key` 请求头轮询，直到 `done: true`。
- 视频 URI 位于 `response.generateVideoResponse.generatedSamples[0].video.uri`。
- 使用 `curl -L -H "x-goog-api-key: …" <uri>` 下载。**API 密钥是必需的，且必须跟随重定向。**

**限制与策略：**
- 延迟最低 11 秒，高峰期最长 6 分钟。
- **生成的视频存储 2 天，然后删除。**
- 每个视频都带有 SynthID 水印。
- 每次生成都会运行安全过滤器和记忆检查，请求可能因音频问题被阻止。
- 被安全过滤器或音频问题阻止的视频不收费。

**价格**（https://ai.google.dev/gemini-api/docs/pricing，仅付费层级；无免费层级）。价格按输出秒数计，包含音频：

| 模型 | 720p | 1080p | 4k |
|---|---|---|---|
| Veo 3.1 Standard | $0.40 | $0.40 | $0.60 |
| **Veo 3.1 Fast** | **$0.10** | $0.12 | $0.30 |
| Veo 3.1 Lite | $0.05 | $0.08 | 不支持 |

因此 720p 的 4 秒 Fast 片段花费 $0.40，6 秒片段花费 $0.60。通过 Gemini 直接使用 Fast 与 fal 的*静音*费率相同，且比 fal 的音频费率（$0.15/秒）便宜。

**Gemini Omni Flash**（`gemini-omni-1.1-flash`，https://ai.google.dev/gemini-api/docs/omni）。这是一个不同的 API，即 Interactions API。
- 端点：`POST https://generativelanguage.googleapis.com/v1beta/interactions`，body 为 `{"model":"gemini-omni-1.1-flash","input":..., "response_format":{"aspect_ratio":"16:9"|"9:16","resolution":"360p|720p|1080p|4k"}}`。
- 视频以 base64 形式返回在 `steps[].content[]{type:"video"}` 中。对于超过 4 MB 的文件使用 `delivery="uri"`。它可以同步运行（`background=false`）。
- 支持首帧和末帧插值。
- 不支持负面提示词。
- 价格：720p 下约 $0.10/秒（输出 tokens 按每 1M $17.50 计，每秒视频 5,792 tokens）。

---

## 3. 官方服务商 API（简要）

| 服务商 | 端点风格 | 异步模型 | 图像输入 | 时长 | 价格 | 文档 |
|---|---|---|---|---|---|---|
| **Kling 官方** | 新设计：`POST https://api-singapore.klingai.com/image-to-video/kling-3.0`，body 为 `{contents:[{type:"prompt",text},{type:"first_frame",url},{type:"last_frame",url}], settings:{resolution:"720p"\|"1080p"\|"4k", duration:3–15, audio:"native"\|"off", multi_shot}, options:{callback_url, external_task_id, watermark_info}}`。认证：`Authorization: Bearer <API Key>`。旧版 `model_name` 端点则使用由 AK/SK 对以 HS256 签名的 JWT（`iss`=AK，`exp` 30 分钟，`nbf` −5 秒）。 | 任务。轮询 `GET /tasks?external_task_ids=…`。状态：`submitted`、`processing`、`succeeded`、`failed`。支持 `callback_url`。结果在 30 天后清除。 | URL 或 base64；jpg/png ≤50 MB，≥300 px，AR 在 1:2.5 和 2.5:1 之间。首帧必需，末帧可选。 | 3.0：3–15 秒 | 按秒。3.0 无音频：$0.084（720p）、$0.112（1080p）。3.0 有音频：$0.126 / $0.168。2.6 无音频：$0.042 / $0.07。2.5 Turbo：$0.042 / $0.07。3.0 Turbo：$0.112 / $0.14。 | https://kling.ai/document-api/api/video/3-0-omni/image-to-video.md , https://kling.ai/document-api/api/get-started/authentication.md , https://kling.ai/document-api/pricing/base/video.md |
| **Runway**（gen4_turbo） | `POST https://api.dev.runwayml.com/v1/image_to_video`，请求头 `Authorization: Bearer <secret>` 和**必需的 `X-Runway-Version: 2024-11-06`**。Body：`{model:"gen4_turbo", promptImage: uri or [{uri, position:"first"}], promptText?, ratio, duration, seed?}`。 | `{id}`。轮询 `GET /v1/tasks/{id}`。状态：`PENDING`、`THROTTLED`、`RUNNING`、`SUCCEEDED`、`FAILED`、`CANCELLED`。`DELETE /v1/tasks/{id}` 取消。输出 URL 在 24–48 小时内过期。审核表现为 `FAILED`，**仍会计费**。 | HTTPS URL（≤16 MB）、data URI（≤5 MB），或通过 `POST /v1/uploads` 的临时上传。仅首帧；gen4_turbo 无末帧。 | 整数 2–10 | gen4_turbo：5 credits/秒 = **$0.05/秒**（1 credit = $0.01）。gen4.5：$0.12/秒。Runway 也转售 veo3.1_fast、kling3、seedance2 等。 | https://docs.dev.runwayml.com/ai-context.md , https://docs.dev.runwayml.com/api.md , https://docs.dev.runwayml.com/guides/pricing.md , https://docs.dev.runwayml.com/assets/inputs.md |
| **Luma** | `POST https://api.lumalabs.ai/dream-machine/v1/generations`，带 `Authorization: Bearer`。Body：`{prompt, model:"ray-2"\|"ray-flash-2", aspect_ratio, resolution, duration:"5s", loop, keyframes:{frame0:{type:"image",url}, frame1:{…}}, callback_url}`。 | `GET …/generations/{id}`。`state` 为 `dreaming`、`completed` 或 `failed`。输出是 `assets.video`。回调重试 3 次。 | 仅你自己的 CDN URL，无 base64。支持起始和结束帧。 | 5 秒 / 9 秒（Ray 2） | 没有官方页面列出 Ray 2 费率 **[ambiguous]**。Ray 3.2（较新的 “agents” API）：540p 下每 5 秒 $0.15，720p 下 $0.30，1080p 下 $1.20。 | https://docs.lumalabs.ai/docs/video-generation , https://docs.agents.lumalabs.ai/guides/pricing/index.md |
| **MiniMax** | `POST https://api.minimax.io/v1/video_generation`，带 `{model:"MiniMax-Hailuo-2.3"\|"…-2.3-Fast"\|"MiniMax-Hailuo-02", first_frame_image, prompt (≤2000 chars, supports [camera] commands), duration, resolution, prompt_optimizer, callback_url}`。较新的 v2 端点服务 MiniMax-H3 和 H3-Max。 | `{task_id}`。轮询 `GET /v1/query/video_generation?task_id=`；状态为 `Preparing`、`Queueing`、`Processing`、`Success` 或 `Fail`，成功时返回 `file_id`。然后 `GET /v1/files/retrieve` 返回一个**有效 1 小时**的 `download_url`。回调需要挑战回显。 | 公开 URL 或 data URL；JPG/PNG/WebP <20 MB，短边 >300 px，AR 在 2:5 和 5:2 之间。首帧和末帧是单独的端点（fl2v）。 | 6 或 10 秒（1080P 不支持 10 秒） | 旧版 Hailuo：2.3 在 768P 下每 6 秒 $0.28；2.3-Fast 为 $0.19；02 在 512P 下每 6 秒 $0.10。H3 在 768P 下 $0.08/秒；H3-Max 在 480P 下 $0.05/秒。 | https://platform.minimax.io/docs/api-reference/video-generation-i2v.md , https://platform.minimax.io/docs/guides/pricing-paygo.md |
| **通过 BytePlus ModelArk 使用 ByteDance Seedance** | `POST https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks`，带 `Authorization: Bearer <ARK key>`。Body：`{model:"seedance-1-5-pro-251215"\|"seedance-2-0-260128"\|"seedance-2-5-260628"…, content:[{type:"text",text},{type:"image_url",image_url:{url}, role:"first_frame"\|"last_frame"}], resolution, ratio, duration, seed, camera_fixed, watermark, generate_audio, return_last_frame, callback_url, execution_expires_after}`。 | 任务。状态：`queued`、`running`、`succeeded`、`failed`、`expired`（外加取消）。任务记录保留 7 天。 | URL 或 base64；图像 <30 MB。2.5、2.0、1.5 pro 和 1.0 pro 支持首帧和末帧。 | 2.0：4–15 秒或 −1（自动）。2.5：4–30 秒。 | 按 token。无法读取官方每 token 费率（页面由 JS 渲染）**[ambiguous]**。以 fal 的 token 价格作为替代。 | https://docs.byteplus.com/en/docs/ModelArk/1520757 |
| **OpenAI Sora** | **已消失。** Videos API 和 `sora-2`、`sora-2-pro` 以及带日期的快照模型于 2026-03-24 宣布移除，并**于 2026-09-24 移除**。未列出替代方案。 | — | — | — | — | https://developers.openai.com/api/docs/deprecations |

---

## 4. 比较（获得 5 秒片段最便宜的方式）

价格为最低设置下的标价：在可选时关闭音频，并且仅在适用时只计图像费用。有些模型没有 5 秒选项；对于这些模型，表中以括号显示最接近的时长。

| 服务商 / 模型 | 480p（或最低） | 720p | 时长 | 宽高比 | 首帧+末帧 | 原生音频 | 适合（证据薄弱，见注释） |
|---|---|---|---|---|---|---|---|
| fal Wan 2.2 A14B | **$0.20** | $0.40 | 通过帧数约 1–10 秒 | auto, 16:9, 9:16, 1:1 | 是（`end_image_url`） | 否 | 便宜的风格化 / 动漫友好开源模型 |
| fal Wan 2.2 5B | $0.15 固定（580p） | $0.15 | 帧数 | auto, 16:9, 9:16, 1:1 | 否 | 否 | 草稿 |
| fal Wan 2.5 preview | $0.25 | $0.50 | 5, 10 | 来自图像（t2v：16:9, 9:16, 1:1） | 否 | 仅 `audio_url` 输入；schema 中无原生音频 [ambiguous] | 通用 |
| fal Wan 3.0 | $0.25 | $0.50 | 2–30 | adaptive, 16:9, 4:3, 1:1, 3:4, 9:16 | 是 | 是（默认开启） | 通用、长片段 |
| fal Kling 2.5 Turbo std / pro | — | $0.21（std） | 5, 10 | 来自图像 | 仅 pro（`tail_image_url`） | 否 | 写实、运动感强 |
| fal Kling 3.0 std | — | $0.42 | 3–15 | 来自图像 | 是 | 是（+50%） | 写实、电影感；良好的风格化 |
| fal Veo 3.1 Fast [可用性 ambiguous] | — | [4 秒 $0.40 / 6 秒 $0.60] | 4, 6, 8 | 16:9, 9:16 | 是（单独端点） | 是（默认开启；$0.15/秒） | 带对白和 SFX 的写实 |
| Gemini API Veo 3.1 Fast | — | [4 秒 $0.40 / 6 秒 $0.60]（含音频） | 4, 6, 8 | 16:9, 9:16 | 是（`lastFrame`） | 始终开启 | 写实 |
| Gemini API Veo 3.1 Lite | — | [4 秒 $0.20 / 6 秒 $0.30] | 4, 6, 8 | 16:9, 9:16 | 是 | 始终开启 | 便宜的写实 |
| fal Seedance 1.0 Pro Fast | **≈$0.05** | ≈$0.11 | 2–12 | 21:9, 16:9, 4:3, 1:1, 3:4, 9:16, auto | 否 | 否 | 性价比最高；写实与动漫 |
| fal Seedance 1.5 Pro | ≈$0.06（静音） | ≈$0.13 静音 / $0.26 有音频 | 4–12 | 同上 | 是 | 是 | 通用 |
| fal Seedance 2.0 / Fast / Mini | ≈$0.68 / $0.54 / $0.36 | ≈$1.52 / $1.21 / $0.77 | 4–15, auto | auto, 21:9, 16:9, 4:3, 1:1, 3:4, 9:16 | 是 | 是（价格相同） | i2v 盲测排行榜前列（写实） |
| fal Hailuo 02 Standard | [512P 下 6 秒 $0.10] | [768P 下 6 秒 $0.27] | 6, 10 | 来自图像 | 是 | 否 | 风格化与动漫；物理效果好 |
| fal Hailuo 2.3 Fast / Std | — | [768p 下 6 秒 $0.19 / $0.28] | 6, 10 | 来自图像 | 否 | 否 | 风格化与动漫 |
| fal MiniMax H3 | $0.25 | $0.30（768P） | 5–15 | 来自图像 | 是 | `target_audio_url` 输入；原生不明确 | 通用 |
| fal Grok Imagine v1.5 Lite | **$0.11** | $0.16 | 1–15 | 来自图像 | 否 | 不明确 | 最便宜的草稿 |
| fal Grok Imagine (v1) | $0.25 | $0.35 | 1–15 | auto, 16:9, 4:3, 3:2, 1:1, 2:3, 3:4, 9:16 | 否 | 不明确 | 通用 |
| fal Luma Ray 2 Flash / Ray 2 | $0.20 / $0.50（540p） | $0.40 / $1.00 | 5, 9 | 16:9, 9:16, 4:3, 3:4, 21:9, 9:21 | 是 | 否 | 写实、电影感镜头 |
| fal Luma Ray 3.2 | $0.15（540p） | $0.30 | 5（带关键帧 10） | 3:4, 4:3, 1:1, 9:16, 16:9, 21:9 | 是 | 否 | 写实、HDR |
| fal Pika 2.2 | — | $0.20 | 5, 10 | 来自图像（t2v：7 种比例） | 通过 Pikaframes | 否 | 卡通、特效 |
| fal PixVerse v6 | $0.13（360p）/ $0.18（540p） | $0.23 | 1–15 | 来自图像 | 否 | 可选 | **动漫 / 卡通**（`style: anime`） |
| Runway gen4_turbo（直接） | — | $0.25 | 2–10 | 1280:720, 720:1280, 1104:832, 832:1104, 960:960, 1584:672 | 否 | 否 | 写实 |
| Kling 2.5 Turbo（直接） | — | $0.21 | 5, 10 | 来自图像 | 是（v3：`last_frame`） | v2.6/v3 | 写实 |

**关于“适合”。** 没有来源做过正面对比的动漫测试。
- Seedance 2.0 在 Artificial Analysis 的 i2v 盲测投票中领先，Kling 3.0 在一个视频竞技场中领先。Veo 3.1 在音频方面最精致。这些排名衡量的是通用的、主要偏写实的质量：https://techsy.io/en/blog/best-ai-video-models , https://atlascloud.ai/blog/guides/best-ai-video-generation-models-2026
- PixVerse 是唯一被某篇评测特别指出适合动漫和风格化工作的模型，也是唯一有显式 `anime` 风格参数的模型：https://atlascloud.ai/blog/guides/best-ai-video-generation-models-2026
- Kling 被描述为擅长风格化：https://www.kapwing.com/resources/seedance-vs-veo-vs-kling-text-to-video-comparison-2026
- 将此列视为用我们自己的漫画分格做 A/B 测试的起点，而不是事实。

## 5. 适配器建议
1. **使用 fal 作为主要服务商：**
   - 提交到 `queue.fal.run`，保存返回的 `status_url`、`response_url` 和 `cancel_url`，并以退避方式用 `?logs=1` 轮询状态。
   - 在 `COMPLETED` 时，检查 `error`/`error_type`；否则 GET 响应并立即下载 `video.url`（它至少保留 7 天）。
   - 将输入图像上传到 fal CDN，或如果可达则传入我们自己的公开 URL。
2. **显式发送每个枚举：** `duration`、`generate_audio: false` 和 `resolution`。默认值常常是昂贵选项：Wan 2.5、2.6 和 3.0 上的 `1080p`；Kling 2.6/3、Veo 和 Seedance 的音频开启；Seedance 2.0 上的 `duration: "auto"`。
3. **在提交时计算成本**，根据每模型公式：每秒 × 分辨率 × 音频、每片段或每 token。Fal 不会内联返回成本；如有需要，稍后通过 `/v1/models/billing-events?request_id=` 核对。
4. **将每个端点建模为一条小记录：** 端点 id、图像字段名、结束帧字段名、时长枚举和类型、分辨率枚举、宽高比枚举以及音频标志名。字段名因模型而异：
   - 起始图像：`image_url` vs `start_image_url`
   - 结束图像：`end_image_url` vs `tail_image_url` vs `last_frame_url`
   - 时长：`"5"` vs `"5s"` vs `5`
   - 音频标志：`generate_audio` vs `audio` vs `generate_audio_switch`
5. **Gemini Veo 直连**值得作为第二服务商添加：它比 fal 的音频费率便宜，且不需要 fal 账户。记住图像以 `inlineData` base64 发送，轮询使用操作名称，下载需要 API 密钥，且视频在 2 天后删除。
