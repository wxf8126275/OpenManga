> 中文译本，对应英文原文 [docs/AUTH.md](../AUTH.md)。翻译可能滞后于英文原文。

# 认证与授权

基于密码的认证，配合服务端会话、双提交 CSRF 令牌和单一的项目权限门禁。AI 智能体则在 `/mcp` 上使用 Bearer 令牌（见下文*智能体*一节和 `docs/MCP.md`）。各部件位于 `packages/auth`（哈希、令牌、`AuthService`）、`apps/api/src/lib/middleware.ts`（Cookie、CSRF、限流）、`apps/api/src/lib/access.ts`（门禁）和 `packages/domain/src/permissions.ts`（角色矩阵）。

## 账户

- 在 `POST /api/auth/register` 用用户名 + 邮箱 + 密码注册，受 `REGISTRATION_ENABLED` 控制，该变量**默认为 false**。关闭时，注册返回 403 `registration_disabled`，管理员用 `POST /api/admin/users` 创建账户（该路由忽略此标志），已有用户仍可登录。`GET /api/auth/config` 告诉 SPA 是否显示注册表单。
- 登录标识是用户名**或**邮箱，不区分大小写；两者都以小写存储并建有唯一索引。
- 密码：通过 `Bun.password` 使用 Argon2id（`memoryCost: 19456` ≈ 19 MiB，`timeCost: 2`），最少 10 个字符，最多 256 个。未知标识仍会针对一个固定字符串的缓存哈希运行 `dummyVerify()`，使账户不存在和密码错误耗时相同。
- 首个管理员：`INITIAL_ADMIN_USERNAME` / `INITIAL_ADMIN_EMAIL` / `INITIAL_ADMIN_PASSWORD` 由 `migrate` 容器中的 `bootstrapReferenceData()` 幂等地拾取，或使用 `bun admin:create`（`apps/api/src/cli/admin-create.ts`）。代码中不存在任何默认凭据。

## 会话

- 不透明的 256 位令牌（`randomBytes(32).toString("base64url")`）放在 `om_session` Cookie 中：`HttpOnly`、`SameSite=Lax`、`Path=/`，当 `COOKIE_SECURE` 时加 `Secure`（该变量默认为 `NODE_ENV === "production"`），随会话行一起过期（`SESSION_TTL_DAYS`，默认 30）。
- 只存储 `HMAC-SHA256(token, SESSION_SECRET)`（`sessions.token_hash`，唯一）。校验会拒绝超过 128 个字符的令牌，要求该行未被撤销且未过期、用户为 `active`，并且只在 `last_used_at` 超过 5 分钟未更新时才写入它，因此繁忙的会话不会变成每请求一次写。
- 轮换：登录会撤销旧行并签发新行；修改密码和完成重置会撤销该用户的**所有**会话（修改密码随后为调用者签发一个新会话）。`POST /api/auth/logout`、`POST /api/auth/logout-all`，列表在 `GET /api/auth/sessions`。禁用用户或更改其角色会撤销其会话。

## CSRF

双提交令牌：`om_csrf` Cookie 可被 JavaScript 读取（在任何没有它的请求中签发），并且必须在 `GET`/`HEAD`/`OPTIONS` 之外的每个方法上通过 `x-csrf-token` 头回传，包括登录和注册——SPA 用它开局的 `GET /api/auth/me` 播种该 Cookie。比较是时序安全的；不匹配返回 403 `csrf_failed`。与 `SameSite=Lax` 配合使用。中间件覆盖整个 `/api` 路由器；`/cdn` 是只读子应用，只加载会话。`/mcp` 和 `/oauth/*` 位于 `/api` 之外，既不使用 Cookie 也不使用 CSRF。

## 限流

| 限流器 | 键 | 窗口 | 上限 |
| --- | --- | --- | --- |
| 整个 `/api`，已登录 | 用户 id | 60 s | `RATE_LIMIT_PER_MINUTE`（默认 2000） |
| 整个 `/api`，无会话 | 客户端 IP | 60 s | `RATE_LIMIT_ANON_PER_MINUTE`（默认 300） |
| `register`、`login`、两个密码重置路由 | 客户端 IP | 60 s | 30 |
| `register` | 客户端 IP | 1 h | `REGISTER_LIMIT_PER_HOUR`（默认 10） |
| `password-reset/request`（发送邮件） | 客户端 IP | 15 min | 5 |
| `POST /api/auth/password` | 用户 id | 60 s | 10 |
| OAuth 客户端注册 | 客户端 IP | 1 h | 20 |
| OAuth 的 `authorize`、`token`、`revoke`（各自） | 客户端 IP | 60 s | 60 |
| `/mcp` | 连接 | 60 s | `MCP_RATE_LIMIT_PER_MINUTE`（默认 750） |

所有限流器都是固定窗口的 Redis 计数器，超限时返回 429 `rate_limited` 和 `retry-after`（`rateLimit` 中间件还会设置 `x-ratelimit-limit` 和 `x-ratelimit-remaining`），并且在 Redis 出错时**放行**（fail open），因此 Redis 的一次抖动不会把所有人锁在外面。作为不依赖 Redis 的兜底，nginx 把 `login`、`register` 和 `password-reset/request` 限制为每个客户端地址每分钟 30 个请求（突发 20）。

对密钥的错误猜测单独计数（`failureGuard`）。只有失败才计数，因此正常使用永远不会触达这些限制；超过上限后，在窗口结束前每次尝试都返回 429 `rate_limited` 和 `retry-after`，无论对错：

| 密钥 | 按什么计数 | 失败次数 | 窗口 |
| --- | --- | --- | --- |
| 读者链接令牌（`/api/public/shares/:token…`） | 客户端 IP | 30 | 15 min |
| 从未签发过的 MCP bearer 令牌（过期或已撤销的令牌不计：那是真实客户端即将刷新或停止） | 客户端 IP | 20 | 15 min |
| `POST /api/auth/password` 上的当前密码 | 用户 id | 5 | 15 min |
| 密码重置令牌 | 客户端 IP | 10 | 1 h |
| 项目邀请链接令牌（预览、接受、注册） | 客户端 IP | 10 | 1 h |

发送项目邀请限制为每个邀请账户每小时 30 次，因为通过邮件发送邀请会发信。

登录尝试计数两次：按 `identifier + IP` 对照 `LOGIN_MAX_ATTEMPTS`（默认 10），以及仅按标识符对照五倍于它的值——分布式尝试会撞上后者。超过任一限制时响应为 429 `login_throttled` 并附估算的等待时间；每次失败会把键的 TTL 设为 `60 * 2^(count - max + 1)` 秒（至少 60，封顶一小时）。成功登录会删除两个计数器。

按标识符的计数器可以被任何人针对他们并不拥有的账户填满，这本身会把所有者锁在外面。因此成功登录还会设置 `om_device`（httpOnly、`SameSite=Strict`、路径 `/api/auth`、有效期一年）：用户 id 加上它在 `SESSION_SECRET` 下的 HMAC。持有正在登录账户真实设备 Cookie 的浏览器不受按标识符计数器的限制；它仍受按 `identifier + IP` 计数器约束。猜测者无法伪造该 Cookie，因此分布式猜测仍被限制。

客户端 IP 通过 `X-Real-IP` 从 nginx 传来。nginx 仅在其 Docker 内部监听器上（80 端口，cloudflared 或其他代理容器连接的地方）接受 `CF-Connecting-IP`，且仅来自私有或回环地址；发布到主机上的端口永远不信任该头。否则它使用套接字地址，因此限流器在 Cloudflare 隧道后按真实客户端计数，伪造的头会被忽略。

## 密码重置（模拟邮件）

`POST /api/auth/password-reset/request` → 不透明令牌，仅以其 HMAC 存储，有效期 1 小时 → `MailProvider.send`。仓库中唯一的实现是 `DevMailProvider`（`packages/mail`），它把邮件写入 `dev_emails` 并记录一个脱敏的收件人；目前还没有 SMTP 提供方。开发邮箱 UI 位于 `/app/dev/mailbox`（`GET /api/dev/mailbox`）。

响应绝不透露账户是否存在。`POST /api/auth/password-reset/confirm` 原子地占用令牌（`WHERE token_hash = … AND used_at IS NULL AND expires_at > now()`）并撤销该用户的所有会话。除非 `DEV_MAILBOX_ENABLED=true`（默认 false，所有环境皆然），否则邮箱返回 404；即使开启也仅限管理员，因为其中每封邮件都带有重置链接。

## 授权

`projectAccess(c, projectId, action)` 是唯一的门禁；`entityAccess(c, kind, id, action)` 先把子资源（章节、场景、页面、分镜、角色、角色版本、地点、地点版本、道具、道具版本）解析到其项目，再委托给它。

| 角色 | read | write | generate | delete | manage |
| --- | --- | --- | --- | --- | --- |
| `owner` | 是 | 是 | 是 | 是 | 是 |
| `editor` | 是 | 是 | 是 | — | — |
| `viewer` | 是 | — | — | — | — |
| `admin`（无成员身份） | 是 | — | — | — | 是 |

逐角色、逐路由的含义：

- **Viewer** —— 读取项目中的一切（故事、角色、世界观、章节、页面、分镜、任务、用量、成员、旁白、导出）并下载现有导出。不能更改任何东西、生成、排队导出、复制项目、把专家聊天关联到项目，也看不到其读者链接。SPA 会在项目上显示 "view access" 提示。
- **Editor** —— 拥有 viewer 的一切，外加编辑内容（故事、角色、世界观、场景、页面、分镜、排字、旁白）、生成、导出、把项目复制到自己的账户，以及启动生产运行。编辑者会关闭分镜（*leave out of videos*）而不是删除它：删除分镜需要 `delete`。页面和场景没有关闭开关，因此编辑者可以删除它们。删除整个章节、把项目移入回收站或永久删除、归档、读者链接、成员和邀请仍归所有者（`delete` / `manage`），三项设置也是如此：`budgetUsd`、`consistencyCheck` 和 `contentPolicyFallback`（当 `PATCH /api/projects/:id` 更改其中任何一项时需要 `manage`；原样回传则没问题）。
- **Owner** —— 一切。有且只有一个：`projects.owner_user_id`，它同时还有一行 `owner` 成员记录。所有权不可转让。

### 以成员身份花费

服务商密钥属于每个用户，且只能由其所有者使用（`CredentialService.resolve` 拒绝其他任何人）。每个启动 AI 工作的路由都会把调用者记录为任务的 `user_id` 并校验调用者自己的密钥选择，因此编辑者的生成运行在**编辑者的密钥**上，记入编辑者名下的 `ai_usage`，并计入**项目的**预算——预算是按项目的，无论谁付钱。上限归所有者：只有拥有 `manage` 的人才能提高或清除它，也只有他们能确认超支——编辑者的 `x-allow-over-budget: 1` 会被忽略，因此他们的请求返回 402 `budget_exceeded`，并提示去询问所有者。一个成员已启动的工作绝不会在另一个成员的密钥上运行：重试另一个成员指明密钥的任务会被拒绝（403 `not_your_job`），恢复别人启动的已暂停批处理会被拒绝（403 `not_your_batch`），继续别人的生产运行会被拒绝（403 `not_your_run`）；取消或暂停它们是允许的。项目的一致性检查密钥只供拥有它的成员使用：其他成员的分镜不会在它上面自动检查，他们的手动检查使用自己的选择器。Viewer 完全不能花费。关联到项目的专家聊天需要在该项目有 `generate`，且每条消息都会再次检查。

被禁用的用户一切都被拒绝。有效角色是 `project_members` 行；当调用者拥有该项目时回退为 `owner`。完全没有角色的人得到 **404**，以免泄露项目是否存在；角色缺少该操作的成员得到 **403**。回收站中的项目（设置了 `deleted_at`）只允许 `read`、`delete` 和 `manage`。管理员对任何项目得到 `read` 和 `manage`——注意 "admin" 并不意味着对他们不是成员的项目拥有 `write`、`generate` 或 `delete`。这种管理员权限不延伸到 AI 智能体：通过 MCP 连接发起的调用需要在项目中有真实角色，且该连接还必须已被授予该项目（否则 403 `project_not_granted`）。

批量分镜检查（`POST /api/projects/:projectId/checks`）需要项目上的 `generate`，外加其作用范围页面或章节上的 `read`。生产运行需要 `generate` 才能启动（`POST /api/projects/:projectId/production-runs`，它还会拒绝没有预算上限的项目）或取消，`read` 才能列出；只有启动运行的成员才能继续它，因为它是用他们的密钥运行的。运行随后以启动它的用户身份行事：API 在进程内以该用户为上下文调用普通路由，因此每一步都通过 `projectAccess` 使用该用户当前的角色；如果账户被禁用，运行会暂停。不附加任何 MCP 连接，因此连接 scope 和项目授权不起作用。

项目模板属于调用者自己：`POST /api/projects/:projectId/template` 只需要项目上的 `read`，并把其设置保存到调用者的 `users.settings.projectTemplates`（最多 50 个；成员的模板会省略所有者的密钥 id）；`DELETE /api/auth/templates/:id` 删除一个，`GET /api/production-presets` 返回内置预设连同调用者的模板。

创建、撤销或列出读者链接（`share_links`）需要 `manage`：令牌就是链接。链接本身在完全无会话的情况下打开——见 `docs/SECURITY.md`。

资源的授权在请求 nginx 提供文件之前完成——在其项目上有 `read`，或对于无项目的资源（专家聊天的图片）是其所有者，因此离开的成员会停止看到他们曾在那里制作的文件——已进回收站的资源不会在回收站视图之外提供；见 `docs/STORAGE.md`。

## 成员与邀请

`project_members (project_id, user_id, role)` 是成员关系；`project_invites` 保存邀请（路由在 `apps/api/src/routes/members.ts`）。邀请在被接受、拒绝、撤销或满 7 天之前一直处于待处理状态。

- **邀请**（`POST /api/projects/:id/invites`，仅所有者）接受用户名或邮箱地址以及一个角色，`editor` 或 `viewer`。用户名必须属于某个账户；邀请会出现在该账户的列表（`GET /api/invites`，显示在仪表盘上）中供接受或拒绝。邮箱地址会收到一封带一次性链接（`/app/invite?token=…`）的邮件，且只有该链接能兑换它，即使某个账户已经拥有该地址也是如此：账户的注册地址并不能证明持有它的人拥有该邮箱。要在应用内邀请某人，请使用其用户名。两种方式的响应相同，所有者的待处理邀请列表显示地址，绝不显示其背后的账户。再次邀请同一个人会替换未决的邀请。
- **链接令牌**是来自 `randomBytes` 的 256 位，仅以 `HMAC-SHA256(token, SESSION_SECRET)` 存储（`project_invites.token_hash`，唯一），随邀请过期，并被原子地占用（`UPDATE … WHERE token_hash = … AND accepted_at, declined_at, revoked_at IS NULL AND expires_at > now()`），因此只能使用一次。错误的令牌由 `failureGuard` 限制（见上表）。它可以：
  - 在无会话的情况下预览邀请：`GET /api/public/invites/:token`（项目标题、角色、邀请人，以及该地址是否已有账户，以便页面知道该提供登录还是注册）；
  - 在已登录状态下接受：`POST /api/invites/accept-link`，仅限邮箱为被邀请地址的账户（否则 403 `invite_other_account`）；
  - 创建账户：`POST /api/auth/invite-signup`，带用户名和密码。**这在 `REGISTRATION_ENABLED` 为 false 时也可用**，仅限被邀请的地址（邮箱来自邀请，而非表单），一次，且在过期前。占用和创建账户在同一个事务中，因此用户名被占用时链接仍可使用。它像注册一样受限流，并让新账户登录。
- **管理**（所有者）：`PATCH /api/projects/:id/members/:userId` 在 editor 和 viewer 之间更改角色；`DELETE /api/projects/:id/members/:userId` 移除成员；`DELETE /api/invites/:id` 撤销邀请。所有者自己的角色不能更改，所有者不能被移除或退出。**退出**：任何其他成员删除自己的成员关系。移除或退出还会取消该成员的智能体连接对该项目的授权。
- **审计**：`member.invite`、`member.invite_revoke`、`member.accept`、`member.decline`、`member.role_change`、`member.remove`、`member.leave`（元数据中没有邮箱地址），外加带 `via: invite` 的 `auth.register`。
- **评论**（`apps/api/src/routes/comments.ts`）只需要 `read`：每个成员（包括 viewer）都可读写分镜评论，解决并重新打开讨论串。编辑评论仅限其作者；删除仅限其作者或所有者（`manage`）。提及只会通知当前成员，通知列表只显示用户仍是成员的项目。通过智能体连接（MCP 工具调用，以 `c.get("service")` 中的连接到达路由）写入的评论或解决的讨论串会标记 `viaAgent` / `resolvedViaAgent` 并记录该连接。每个成员都能看到是智能体做的；只有该连接所属的成员能看到其名称（`agentName`、`resolvedAgentName`），连接 id 绝不返回。通知只说 "via MCP"，不带名称。
- **访客评论**（`apps/api/src/routes/shares.ts`）：以 `allowComments` 创建或切换的读者链接，让任何持有它以某个名字（1–60 个字符）在链接范围内的分镜上评论，并回复通过该链接开启的讨论串：`POST /api/public/shares/:token/comments`，每个地址每 10 分钟最多 10 条，且在链接自身的令牌守卫之后。访客只能看到通过其链接开启的讨论串（含成员的回复），以字段白名单形式（名字、文字、位置、时间）：绝不包含账户 id、负责人或智能体详情。所有者会收到每条访客评论的通知，在讨论串中回复过的成员会收到回复通知。撤销链接会关闭它们。
- **实时**：每次变更都会在项目的事件流上发布 `members.updated`。被移除成员的已打开流会收到该事件并被关闭，其 SPA 会离开该项目。

## 身份与 OAuth

`auth_identities (provider, provider_subject)` 是唯一的，把外部身份关联到内部用户，因此一个用户可以持有多个身份，而内部 id 绝不是服务商 id。如今唯一写入的行是账户创建时的 `provider: "local", provider_subject: <user id>`——**使用外部 OAuth 提供方登录尚未实现**；该表是那项未来工作的 schema 部分。

OAuth 在另一个方向上确实存在：OpenManga 是其自身 MCP 端点的 OAuth 2.1 授权服务器。

## 智能体（MCP）

`/mcp` 只接受 `Authorization: Bearer` 令牌——OAuth 访问令牌（授权码 + PKCE S256，仅公共客户端，轮换刷新令牌）或个人访问令牌（`om_pat_…`，只显示一次，过期时间可选）。两者都解析到一个连接（`user_services`），以该用户的身份行事，受其 scope、项目授权和审批模式限制。令牌是不透明的，仅以 `HMAC-SHA256` 存储在 `MCP_TOKEN_SECRET` 下，或在该变量未设置时存储在其派生的 `SESSION_SECRET` 密钥下。同意页面和连接列表是普通会话路由（`/api/agents/*`），MCP 工具本身无法访问。细节见 `docs/MCP.md`。

服务商 API 密钥完全是另一回事：用户自带，并按用户加密。关于一次运行如何选择密钥见 `docs/AI_PIPELINE.md`，关于加密和轮换见 `docs/SECURITY.md`。
