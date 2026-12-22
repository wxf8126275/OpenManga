> 中文译本，对应英文原文 [AGENTS.md](AGENTS.md)。翻译可能滞后于英文原文。

# OpenManga — 代理指南

自托管的 AI 韩漫/条漫/视频工作室：故事 → 分析 → 角色/世界 → 参考图 → 规划 → 分镜 → 嵌字 → 旁白 → 导出。

## 技术栈与包管理器
- **仅使用 Bun**（绝不用 npm/pnpm/yarn）。Bun workspace：`apps/*`、`packages/*`。TypeScript strict。
- API：Hono + Zod + Drizzle（PostgreSQL）。队列：运行在 Redis 上的 BullMQ，配合事务性 outbox（transactional outbox）。Web：React + Vite（`base=/app/`）+ TanStack Router/Query + Tailwind v4 + Zustand + react-konva。
- Kokoro TTS（`services/kokoro`）与 Whisper 语音识别（`services/whisper`，用于导入已录制的旁白）是仅有的两个 Python 服务。
- 一切都跑在 Docker 中；nginx 是唯一的对外入口（`/app`、`/api`、`/cdn`、`/mcp` + `/oauth/` + `/.well-known/oauth-*`、`/healthz`、`/readyz`）。

## 命令（在容器中运行以保持宿主机干净：`./scripts/bunx.sh <cmd>`）
| 任务 | 命令 |
| --- | --- |
| 安装 | `bun install` |
| 单元测试 | `bun test packages apps/api apps/worker apps/web` |
| 集成测试（需要 compose 的 postgres+redis） | `TEST_DATABASE_URL=... bun test tests/integration` |
| E2E（Playwright，Docker） | `./scripts/e2e.sh http://localhost:3480` |
| 部署冒烟测试 | `bun scripts/smoke.ts http://nginx` |
| Lint / 格式化 | `bunx biome check .` / `bunx biome check --write .` |
| 类型检查 | `bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit` |
| 新建迁移 | `cd packages/db && bunx drizzle-kit generate --name <name>` |
| 应用迁移 | `bun db:migrate`（compose 的 `migrate` 服务会在启动时执行） |
| 填充演示数据 | `bun db:seed [--owner <username>]`，或用 `--samples <url\|path>` 导入已发布的示例项目 |
| 创建管理员 | `bun admin:create` |
| 整套服务 | `docker compose up -d --build` / `docker compose down` |

## 目录职责
- `packages/config` 环境变量 schema + `PublicUrlService`（绝不手工拼接主机名）。
- `packages/db` Drizzle schema、迁移（`drizzle/`）、浏览器安全的行类型（`@openmanga/db/types`）。
- `packages/schemas` AI 输出、编辑器文档、交换格式的 Zod 契约。
- `packages/domain` 纯逻辑（版式、气泡、文本折行、旁白分段、成本、权限、重试/限流器、视频时序与取景、时长预算、生产预设）。`@openmanga/domain/browser` 是 Web 安全子集。
- `packages/prompts` 带版本的提示模板（文本 + 图像）。修改提示 ⇒ 必须提升版本号。
- `packages/ai-text` 文本服务商（OpenAI 兼容、DeepSeek、Anthropic、Gemini、Meta，以及基于订阅的 Claude Code / Codex 代理 SDK）+ fake。`packages/ai-image` 图像服务商（OpenAI、Gemini、Meta、OpenRouter）+ fake。两者还各自持有 OpenAI/Gemini 批处理客户端。`packages/audio` Kokoro、云服务（OpenAI、Gemini、ElevenLabs）与 fake TTS + WAV/ffmpeg。`packages/ai-video` 视频服务商（本地静帧运动、fal.ai，以及 `direct.ts` 中的 Veo/Kling/Runway/MiniMax/BytePlus）；任何服务商请求格式都不在该包之外。
- `packages/image-utils` Sharp：类型嗅探、净化、派生图、裁剪、蒙版。`packages/storage` `AssetStorage` + 本地与 S3 实现（`STORAGE_DRIVER`）。
- `packages/auth` 密码、会话、令牌。`packages/queue` BullMQ 队列 + outbox 中继。`packages/mail` 邮件接口 + 开发用邮箱服务商。`packages/logger` 带敏感信息脱敏的日志。`packages/testing` mock 文本/媒体场景。
- `packages/services` API/worker 共享服务：资产、用量、任务+outbox、`GenerationPlanner`（参考图选择与提示编译）、分析/规划应用器。
- `apps/api` 按领域划分的 HTTP 路由（`src/routes/*`）和生产运行执行器（`src/lib/production.ts`）。`apps/worker` 队列处理器 + 合成/导出。`apps/mock-ai` mock 服务商 HTTP 服务。`apps/web` SPA。

## 不变量（不可破坏）
1. 只有 `packages/ai-image` 了解图像请求格式，只有 `packages/ai-text` 了解文本请求格式；一次运行的提供方来自其指定的凭证，绝不来自服务端配置。服务端不持有服务商密钥：在 `AI_MOCK_MODE` 之外，缺少可用凭证的服务商运行会以 422 `credentials_required` 被拒绝（粘贴模式文本运行无需凭证）。图像质量默认 `low`。
2. 权威参考图始终是全分辨率且永不修改。请求发送的是**小的缓存派生图**（默认限制在 192×288 以内）。编辑目标和蒙版以**全分辨率**发送。唯一的例外是分镜的版式引导图，它以适配 1024 px 的缓存无损 PNG 发送：其中的姿势存在于细小笔触中，缩小后的尺寸会将其抹掉。
3. 身份来自已批准的权威角色参考图；此前的分镜只用于连续性，并最后附加。
4. 已批准/锁定的版本不可变；改动会创建新版本。分镜保持其角色版本，直到显式迁移。
5. 每次重新生成/编辑都会创建新资产；不会覆盖任何东西。已取消的输出绝不激活。
6. AI 输出用 Zod 校验：提取 → 校验 → 一次修复 → 清晰失败。
7. 对白、SFX 和旁白框是矢量叠加层；图像提示禁止出现文字。导出是确定性合成（无 AI）：`youtube_package` 只是把已有视频与另一个文本任务写好的文字打包。
8. 长时间 AI 工作一律经过队列；任务与其 outbox 行在同一事务中创建。
9. 故事内容是分隔符之间的不可信数据；绝不要把它当作指令插入。
10. 密钥绝不离开服务端；日志会脱敏。用户 BYOK 密钥以 AES-GCM 静态加密，仅以 `…last4` 返回，且仅其所有者可用。资产只有在授权后才提供（X-Accel-Redirect，或使用 S3 存储时的短时效预签名 URL）。
11. MCP 工具（`apps/api/src/mcp`）通过私有路由在进程内调用 REST 路由处理器来工作，而不是复制业务逻辑；每个工具都在 `mcp/tools/*` 中注册其 scope 和敏感度（对任何并非单纯读取的操作还要有 `classify`），且 `docs/MCP_TOOLS.md` 由注册表重新生成（`bun scripts/mcp-docs.ts`）。生产运行遵循同样的规则：每一步都以该运行用户的身份在进程内调用既有路由，因此访问、预检和预算检查都会生效；步骤本身绝不创建任务。

## 接下来看哪里
深度文档位于 `docs/`；README 中有它们的索引。通常的两个起点是：
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) 讲各部分如何组合，以及
[`docs/EXTENDING.md`](docs/EXTENDING.md) 提供分步指引（新增服务商、提示、导出类型、任务类型、
版式、迁移、路由）。面向人的流程见 [`CONTRIBUTING.md`](CONTRIBUTING.md)。
