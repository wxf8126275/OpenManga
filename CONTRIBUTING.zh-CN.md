> 中文译本，对应英文原文 [CONTRIBUTING.md](CONTRIBUTING.md)。翻译可能滞后于英文原文。

# 贡献指南

感谢关注。OpenManga 是一个自托管工作室，因此最有用的贡献通常是让运行变得更容易的改动，
或者修复你在自己实例上遇到的问题。

在开始任何大型工作之前，请开一个 issue 描述你想改什么。与 [AGENTS.md](AGENTS.md) 中某条不变量
冲突的设计，在一段话里发现，比在一个分支里发现更好。

## 开始之前

- 阅读 [AGENTS.md](AGENTS.md)。它列出了哪个包负责什么，以及不可破坏的不变量——服务商
  隔离、参考图派生尺寸、不可变的已批准版本、无文字的图像提示、仅经队列的 AI 工作、
  故事内容作为不可信数据，以及密钥绝不离开服务端。
- `docs/` 有更深入的文档：`ARCHITECTURE`、`DATA_MODEL`、`AI_PIPELINE`、`PROMPT_SYSTEM`、
  `IMAGE_REFERENCES`、`AUTH`、`STORAGE`、`SECURITY`、`TESTING`、`DEPLOYMENT`、`MCP`、`EXTENDING` 等；README
  为它们全部提供了索引。
- 本项目使用 **Bun**，而不是 npm、pnpm 或 yarn。只有一个 `bun.lock`。

## 开发环境搭建

你需要 Docker Engine 与 Compose v2。宿主机上的 Bun 是可选的——下面每条命令都可以改在容器中
运行，见 “不安装 Bun 运行工具”。

```bash
cp .env.example .env      # set POSTGRES_PASSWORD and SESSION_SECRET at minimum
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis kokoro
bun install
bun db:migrate            # with DATABASE_URL pointing at the dev Postgres
bun dev                   # api on :3000, worker, web on :5173 (proxies /api and /cdn)
```

开发覆盖文件把 Postgres、Redis 和 Kokoro 暴露在仅回环的高端口上（默认 55432、56379 和 58000，
在 `docker-compose.dev.yml` 中设置）；README 的 *Local development* 一节展示了带连接字符串的
完整 `bun db:migrate` 命令。设置 `TTS_PROVIDER=fake` 可完全跳过 Kokoro，设置 `AI_MOCK_MODE=true`
可在完全没有任何服务商密钥的前提下开发——进程内的 fake 服务商会应答每个文本和图像请求，且零成本。
要改为走真实服务商代码，运行 `apps/mock-ai`（compose profile `mock`），并让一个 `openai_compatible`
密钥指向它；`docs/TESTING.md` 有细节。

在注册被禁用时创建你的第一个账户：

```bash
bun admin:create
```

可选的演示数据：`bun db:seed`。

完整容器化技术栈，更接近生产环境：`docker compose up -d --build`。

## 不安装 Bun 运行工具

`./scripts/bunx.sh <command>` 在挂载了仓库的一次性 Bun 容器中运行命令。只有在 `OM_NETWORK`
指定了某个网络时才加入 Docker 网络（`OM_NETWORK=openmanga_internal` 可访问开发技术栈的
`postgres` 和 `redis`）。凡是本要用 `bun` 或 `bunx` 运行的命令，都用它：

```bash
./scripts/bunx.sh bun install
./scripts/bunx.sh bunx biome check .
```

## 检查

在开 pull request 之前运行这些。CI 运行同一套检查。

| 检查 | 命令 |
| --- | --- |
| Lint 与格式化 | `bunx biome check .`（`bunx biome check --write .` 修复） |
| 类型检查 | `bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit` |
| 单元测试 | `bun test packages apps/api apps/worker apps/web` |
| 集成测试 | `bun test tests/integration` |
| Web 构建 | `cd apps/web && bun run build` |
| 依赖安全公告 | `bun audit` |

两个 tsconfig 都很重要：根目录的那个不覆盖 `apps/web`。

`bun audit` 不在 CI 中，因为新的安全公告不应让一个无关的 pull request 失败——在发布前
运行它，并把运行时可达的任何问题视为阻断项。Dependabot 保持 GitHub Actions 的固定版本和
Dockerfile 基础镜像为最新（`.github/dependabot.yml`）；它没有 Bun lockfile 生态，这就是
JavaScript 依赖用这种方式检查的原因。

集成测试需要 compose 的 Postgres 和 Redis 正在运行。它们创建并删除自己的临时数据库，
并使用 Redis DB 5，因此不会碰你的开发数据：

```bash
TEST_DATABASE_URL=postgres://<user>:<password>@postgres:5432/<db> \
TEST_REDIS_URL=redis://redis:6379/5 OM_NETWORK=openmanga_internal \
  ./scripts/bunx.sh bun test tests/integration
```

任何测试都不花钱。单元和集成测试使用进程内 fake；端到端和冒烟测试针对处于
mock 模式的技术栈运行，或使用指向 `mock-ai` 的凭证（冒烟测试只有在你提供真实密钥时才会使用真密钥）。
如果你新增的测试会调用真实服务商，它就不属于这些套件。`docs/TESTING.md` 解释了 mock
场景系统（`[[mock:429]]` 之类）、Playwright 端到端套件（`./scripts/e2e.sh <baseUrl>`）和
部署冒烟测试。

## 需要额外谨慎的改动

常见扩展的分步指引——新增 AI 服务商、提示、导出类型、排队任务类型、版式
模板、样式预设、迁移或 API 路由——见 [`docs/EXTENDING.md`](docs/EXTENDING.md)。下面的规则
无论你做哪一种都适用。

- **数据库 schema。**在 `packages/db` 中编辑 Drizzle schema，然后生成迁移——
  `cd packages/db && bunx drizzle-kit generate --name <name>`——并提交它。不要手工编辑生成的 SQL，
  也不要编辑已经发布的迁移。
- **提示。**`packages/prompts` 中的模板带版本。修改模板意味着提升其版本号，以便
  已有的生成结果仍可追溯到产生它们的提示。
- **AI 输出 schema。**模型输出在 `packages/schemas` 中用 Zod 校验。保持 提取 → 校验 → 一次
  修复 → 清晰失败 的路径；不要添加接受未校验输出的回退。
- **服务商格式。**只有 `packages/ai-image` 了解图像服务商的请求格式，只有 `packages/ai-text`
  了解文本服务商的。把服务商细节挡在 API、worker 和 web 之外。

## 提交与 pull request 约定

提交主题用祈使句，说明产品上改了什么，而不是哪些文件移动了。不相关的
改动放在独立的提交中。

Pull request 应描述改了什么、为什么，注明自托管者升级时需要做什么（新的
环境变量、迁移、重新登录），并确认以上检查通过。pull request 模板涵盖了
这一点。

## 开发者原创者证书

OpenManga 使用[开发者原创者证书](https://developercertificate.org/)（DCO）。**没有 CLA**——
你保留贡献中的版权，并随项目其余部分以 Apache-2.0 授权。

为每个提交签名：

```bash
git commit -s -m "Your message"
```

这会在提交信息后附加一行：

```
Signed-off-by: Your Name <your.email@example.com>
```

通过添加它，你即证明 DCO 中的声明：该贡献是你自己创作的，或者你有
权按项目许可证提交它，并且你理解该贡献及其签名是公开的且会被无限期保留。姓名和邮箱必须真实，
且必须与你的 git 配置一致：

```bash
git config user.name "Your Name"
git config user.email "your.email@example.com"
```

自动化的依赖升级（Dependabot）豁免：机器人没有可证明的提交权。

忘了签名？`git commit --amend -s` 修复最后一个提交，
`git rebase --signoff HEAD~<n>` 修复最后 `<n>` 个。两者都会重写历史，所以之后要强制推送你的分支。

## 报告问题

Bug 报告和功能请求走 issue 模板。安全漏洞**不要**——
见 [SECURITY.md](SECURITY.md)。

## 行为准则

参与受[行为准则](CODE_OF_CONDUCT.md)约束。

## 分支

- **`master`** 始终可用。只有经过测试的 `staging` 被发布进去时它才会移动，因此 `master` 上的内容
  就是已确认在运行的内容。
- **`staging`** 是工作落地的地方：实验性和进行中的内容。每项改动都是自己的分支，从 `staging`
  切出，一个分支一个功能，作为 pull request 开**向 `staging`** 并 squash 合并。CI 在每个 pull
  request 上运行，并在每次推送到 `staging` 时再次运行，因为几项各自通过、单独也没问题的改动
  合在一起仍可能出问题。
- **发布**是从 `staging` 到 `master` 的 pull request，在 `staging` 已部署并确认后开启。
  之后从新的 `master` 重建 `staging`，使二者完全一致。squash 合并会在 `master` 上写入一个
  `staging` 从未包含的新提交；改为把 `master` 合并回去会让 `staging` 报告自己领先
  `master` 若干提交却是相同文件，而这个计数每次发布都会增长。发布 pull request 开启期间
  没有东西落到 `staging` 上。

## 发布

1. 在从 `staging` 切出的分支上，写发布提交：`CHANGELOG.md` 条目、`README.md` 中固定的镜像标签，
   以及根 `package.json` 中的 `version`——应用页头的构建标签以它开头，
   且有一个单元测试要求它与最新的变更日志条目相等。合并到 `staging`。
2. 部署 `staging` 并确认可用。
3. 从 `staging` 到 `master` 开一个 pull request；CI 通过后 squash 合并。
4. 在 `master` 的那个提交上打标签 `vX.Y.Z`；该标签会构建并发布镜像。
5. 从 `master` 重建 `staging`——在同一提交上新建分支，而不是合并。发布合并时 GitHub 会删除
   `staging`（其头部分支），所以这也正是让它回来的方式。
