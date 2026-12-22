> 中文译本，对应英文原文 [docs/SERIES.md](../SERIES.md)。翻译可能滞后于英文原文。

# 系列与共享库

**系列**（series）是项目之上的一个层级：各集（即普通项目）共享一个演员、地点、道具、风格和故事圣经的**库**（library），以及一个频道配置。系列归其所有者所有；每一集像任何项目一样与协作者共享。

## 库

创建系列（`POST /api/series`，即 **Series** 页面）也会创建它的库：一个自有项目（`projects.series_role = 'library'`），从项目列表中隐藏，并从系列页面打开。它的角色、地点、道具（带版本、服装、别名和参考图）、风格和圣经事实都用常规项目页面编辑。它的类型、语言、颜色模式、阅读方向和格式就是新剧集启动时的设置。

## 剧集跟随库

一集自己保留的实体会**跟随**库中的对应项（`characters`、`locations` 和 `props` 有 `source_id`，即它跟随的库条目，以及 `synced_version_id`，即它最近复制的库版本；`project_styles.source_id` 和 `bible_facts.source_id` 同理）。一次**同步**（`POST /api/series/:id/sync`，单集或全部）：

- 添加该集缺少的每个库条目，或按同名关联一个尚未关联的条目；
- 为每个库版本已前移的关联条目生成新版本，使用库的描述（以及不可变特征、按名称的服装、别名）。它的参考图行指向与库**相同的图像资源**，因此不会复制任何图片；
- 把库当前的风格复制为该集的新风格版本（含其参考图），并复制圣经事实（不含章节边界，那属于库的章节），随库的变更更新和移除。

分镜会保留它们绘制时所用的版本直到迁移，与任何新版本一样。属于该集自己的实体不受影响。仪表盘会统计一集**落后**多少：没有最新关联的库条目、更新的风格、已变更或移除的事实。新剧集和被收养的项目会立即同步。

一集中的故事分析按名称匹配演员，因此已关联的角色会被复用，而不是复制。

**共享图片。**剧集中的任何人都可以查看该集使用的库图片（CDN 允许通过该系列的任一集访问它们）。当剧集还在使用某张图片时，它不能从库中移入回收站或被删除；当一个库项目被永久删除时，仍在别处被引用的每张图片会被交给使用它的项目，而不是被删除。

## 剧集

- **添加一集**（`POST /api/series/:id/episodes`）：一个按库塑造的新项目，带系列的频道配置，在最后一集之后编号，可选地带故事。
- **收养项目**（`POST /api/series/:id/adopt`）：你的一个项目成为下一集；其名称与库相同的角色、地点和道具变为关联（并采用库的版本）。带 `applyProfile` 时会重新应用系列的频道配置。
- **拆分长故事**（`POST /api/series/:id/split`）：按章节标题（`Chapter 3`、`CHAPTER IV: …`、`Part One`、`Episode 5`、`# Title`）切分，每集 `perEpisode` 章；若没有标题，则按段落间断处按大小切分。不带 `confirm` 时只预览；带上时，每一部分成为一集，以该部分作为其故事（一次最多 50 个）。
- **分离**（`POST /api/series/:id/episodes/:projectId/detach`）：项目离开系列，并保留其所拥有的内容。

## 仪表盘与出场

`GET /api/series/:id` 给出每集的状态、章节、已绘制分镜、花费、导出、未关闭的评论以及落后多少，并带总计。`GET /api/series/:id/appearances?kind=character|location|prop&id=` 按章节查找跨剧集展示某个库条目的每个分镜。

## 阅读页面

系列可以有一个供读者访问的页面，无需登录：`PATCH /api/series/:id { visibility, publicSlug }` 将其设为 `unlisted`（任何持有链接的人；对搜索引擎 `noindex`）或 `public`，位于 `/s/<publicSlug>`（未提供时生成一个编造的、不可猜测的）。它显示封面（库的，否则第一集的）、描述，以及每集拥有 `publishAt` 的章节（`PATCH /api/chapters/:id`）：从那一刻起，章节可读，逐页或作为一整条滚动，可以是原始语言或其排字被译成的任何语言（页面像读者链接一样渲染，用 `?language=` 选择版本）；在此之前，它被列为即将推出，不带页面。系列页面的 *Reader page* 卡片逐章设置这一切。

- `GET /api/public/series/:slug` —— 系列、它的语言以及带有已发布和已排期章节的剧集。
- `GET /api/public/series/:slug/chapters/:chapterId` —— 已发布章节的页面及其相邻章节。
- `GET /api/public/series/:slug/pages/:pageId.png?width=&language=` —— 一个页面，已排字。
- `GET /api/public/series/:slug/cover` 和 `/feed.xml` —— 封面以及已发布章节的 RSS 2.0 订阅源。
- `GET /s/:slug` —— 社交爬虫看到的页面（`og:title`、`og:description`、`og:image`、订阅源），把人们引导到应用的阅读器 `/app/s/:slug`；nginx 将 `/s/` 路由到 API。

错误地址会计入每客户端限制，与读者链接的令牌一样。

## MCP

`list_series`、`get_series`（仪表盘或出场）和 `manage_series`（创建、更新——包括阅读页面的 `visibility` 和 `publicSlug`——、add_episode、adopt、detach、sync、split）；`manage_chapter` 设置 `publishAt`。系列跨越多个项目，因此它们需要一个能访问所有项目的连接，以及在任何会创建项目的操作上拥有创建项目的权限。
