> 中文译本，对应英文原文 [README.md](README.md)。翻译可能滞后于英文原文。

<p align="center">
  <img src="docs/images/logo.svg" alt="" width="96" height="96">
</p>

<h1 align="center">OpenManga</h1>


<p align="center"><a href="README.md">English</a></p>
<p align="center"><strong>自托管工作室，把故事变成风格一致的 AI 插图漫画、条漫或
旁白视频。</strong></p>

<p align="center">
  <a href="https://github.com/pr0h0/OpenManga/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/pr0h0/OpenManga/ci.yml?branch=master&label=CI"></a>
  <a href="https://github.com/pr0h0/OpenManga/tags"><img alt="Latest tag" src="https://img.shields.io/github/v/tag/pr0h0/OpenManga?sort=semver&label=release"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/pr0h0/OpenManga"></a>
  <a href="https://github.com/pr0h0?tab=packages&repo_name=OpenManga"><img alt="Container images on GHCR" src="https://img.shields.io/badge/images-ghcr.io-2496ed"></a>
  <a href="#在没有任何-api-密钥的情况下运行"><img alt="Runs with no API keys" src="https://img.shields.io/badge/demo-no%20API%20keys-brightgreen"></a>
</p>

<p align="center">
  <a href="#功能">功能</a> &nbsp;·&nbsp;
  <a href="#截图">截图</a> &nbsp;·&nbsp;
  <a href="#docker-部署">部署</a> &nbsp;·&nbsp;
  <a href="#ai-服务商自带密钥">服务商</a> &nbsp;·&nbsp;
  <a href="#在没有任何-api-密钥的情况下运行">无密钥演示</a> &nbsp;·&nbsp;
  <a href="docs/EXTENDING.md">扩展</a> &nbsp;·&nbsp;
  <a href="docs/COSTS.md">成本</a> &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">参与贡献</a>
</p>

<p align="center">
  <a href="docs/images/chapter-pages.webp"><img alt="Pages of a planned chapter, every panel generated against the same canonical references" src="docs/images/chapter-pages.webp" width="900"></a>
</p>

一个用于生成风格一致的 AI 韩漫、日漫、条漫和图文解说的自托管生产工具。它不是“故事 → 巨型提示 → comic.png”：
故事会变成结构化的状态（角色、世界、章节、场景、页面、分镜规格），权威参考图固定身份，
分镜以低成本生成并带版本，嵌字、排版、旁白和导出都是确定性的。

- **你自己的服务商密钥**（BYOK）负责文本推理（分析、规划、提示准备、旁白）和光栅
  生成——每次运行选择服务商和模型；见 [AI 服务商](#ai-服务商自带密钥)。
- **Kokoro-82M（本地）**负责语音合成（外部 API 成本 $0），也可以使用云端语音服务商。在别处录制的旁白
  也可以导入：本地 Whisper 把录音与旁白对齐，并把它切到每个分段的音频片段中。
- 其余一切由应用自己负责。
- **无遥测、无统计、无回传。**出站请求只发往你配置的 AI 服务商，
  外加首次启动时从 HuggingFace 一次性下载本地 TTS 模型，以及在你设置 YouTube 数据后，
  为你自己连接的频道调用 Google 的 API。

## 功能
- **生产运行**：项目概览上的一个按钮即可运行整条流水线——分析、参考图、章节规划、提示、图像、旁白、音频、缩略图、视频及其 YouTube 包——跳过一切已存在的内容，在你要求的地方暂停等待审阅，并且只花费项目预算上限以内的金额。开始前，对话框会用所选模型和本服务器自身的历史用量，逐章为剩余工作定价（规划、提示、分镜、旁白、参考图、缩略图），把现在运行的部分与等待半价批处理的部分分开，并显示将占用的磁盘空间和剩余预算。概览会显示从故事到视频哪些内容已过期，**Update production** 只运行那些步骤：修订后的故事会被重新分析，并以变更列表的形式在应用任何内容前供你批准，已有章节保留其页面，重新渲染只重新编码发生变化的镜头。一次运行只有在输出完整时（每个分镜都绘制、每章都配旁白并配音、视频长度与其旁白相符）才报告成功；否则它列出未解决的内容。**Health** 页面说明项目是否已准备好发布，并把每个阻断问题链接到修复它的位置。
- **生产快照**：重新规划和批量重新生成前会先保存章节生产数据。页面和项目概览可以保存和恢复快照，包括图像、嵌字、旁白、音频和评论。一次操作会一起恢复其所有受影响的章节，并先保存当前状态。
- **预设与模板**：从生产预设（30 分钟、1、2 或 3 小时的 YouTube 解说，漫画章节，条漫单集，经济草稿）启动项目，或从你在另一个项目设置中保存的自己的模板启动。
- **频道档案**：把频道的身份集中在一处：默认预设、目标时长、旁白音色和语速、发音词典、图像和批处理策略、logo 水印和片头/片尾卡、缩略图标题侧、YouTube 标题规则、描述模板和标签，以及导出形态和分辨率。新项目从档案启动，*Re-apply profile* 会在把后续改动复制进来前显示将发生什么变化。
- **故事覆盖度**：Story 页面把已应用的故事逐部分映射到章节和场景，并列出被遗漏、被讲了两遍，或获得的篇幅（分镜）远多于或远少于其权重的段落，每一项都链接到其源文本跨度和章节，同时显示每章在故事、分镜和旁白中的占比。
- **目标时长**：让视频瞄准某个长度；故事分析会要求足够多的章节来达到它，章节规划和旁白默认采用让每章落在其份额上的页面数和每个分镜的字数。
- **项目向导**：详情、格式（漫画页面、16:9 视频镜头，或垂直滚动条）、样式预设（包括照片级写实的 *Realistic* 预设）、故事输入（故事/章节/大纲/剧本/点子）、AI 分析、可编辑的审阅、应用。
- **三种格式**：漫画页面；**电影**——每页一个 16:9 镜头，渲染成带旁白的 Ken Burns 视频；以及**垂直条**——一个滚动列，每个分镜的高度即其节奏，分镜之间的接缝（间隙、对接、出血、溶解、淡出）可编辑，在应用中的阅读与导出完全一致。
- **无需 API 密钥**：每个文本步骤都可以通过粘贴来自任何聊天工具的回复来应答，并像服务商的答案一样被精确校验，任何分镜都可以使用你上传的图像——见[在没有任何 API 密钥的情况下运行](#在没有任何-api-密钥的情况下运行)。
- **故事**：自动保存编辑器、不可变修订历史、AI 改写成新修订、按修订进行分析。
- **角色**：带别名、服装和版本（草稿 → 已批准 → 已锁定 → 已取代）的角色圣经；参考图生成（肖像、全身、多角度转面图、表情表、服装）或上传；批准会创建小型提示派生图；版本间显式迁移分镜；一次运行绘制所有缺失的角色参考图，或只绘制主要角色。
- **随故事变化的服装**：在某个分镜上切换角色服装，从该分镜起生效（跨页面和章节延续）或仅对该分镜生效，从带有每套服装参考图的标签中选择；角色页面列出每一次变化，章节规划也能切换服装。
- **世界**：带版本和参考图的地点与道具（地点可以是全景、环视图或每一面的一张图；道具可以是单视图或各角度视图）——一次运行绘制所有缺失项，选择参考图类型并查看每种已有多少，可选地作为半价服务商批处理——样式预设 + 自定义样式版本 + 样式参考图、世界笔记。
- **故事圣经**：事实（带章节范围和必须成立的固定规则）和每角色的状态时间线（伤病、外观、服装、物品、位置、等级、认知），从故事中提取以供审阅或手工编写；规划、分镜提示、旁白和分镜图像会收到其所在处生效的内容。连续性检查把每章与圣经及其相邻章节比较，把矛盾排入待修复、忽略或解释，每条固定规则报告为通过、警告或失败。
- **章节**：AI 规划成场景（连续性状态在场景间传递）、节拍、页面（确定性版式模板）和带对白的分镜规格——自动放置，或在每个分镜上保留直到 *Letter from plan* 把它放到计划留出空间的位置；章节/场景记忆编辑器；页面列表上的 *Play chapter* 以及上一章/下一章链接。
- **页面编辑器**（Konva）：拖拽/缩放/旋转分镜、气泡、SFX 和旁白框；缩放/平移；撤销/重做；键盘快捷键；模板交换、添加/复制/拆分/重排；分镜形状（在分镜轮廓上添加、拖动和移除点，以实现倾斜的沟槽、尖顶和互相滑入的分镜）；波浪形、撕裂、粗糙、毛刷或烧焦的页面和分镜边缘，在视频中从模糊背景上抠出；裁剪和焦点；提示检查器；用操作生成/重新生成；版本比较/激活/回退；定向编辑的蒙版绘制；每个分镜的版式引导图（在淡淡的美术稿上上传粗略草图，或用水笔、线条和可摆姿势的火柴人绘制），随生成发送，仅用于构图和姿势，以及 *Describe pose* 把草图转成文字（或自己输入姿势）作为分镜的引导；每个分镜的视觉一致性检查（*Run check*），它还能找出脸在哪里，因此 *Move bubbles off faces* 可以重新放置某个页面、章节或项目的气泡和字幕，并让每个尾巴指向其说话者。
- **生成**：实时队列（SSE）、成本/延迟、重试/取消、带成本确认和进度的批量页面/场景/章节、显示实际发送内容的提示和参考图检查器。
- **大规模审阅**：*Check all panels* 在页面、章节或项目上运行视觉检查，先定价；**Storyboard** 显示某章的按需关注内容筛选后的分镜（无图像、失败、需审阅、检查不匹配、未检查，以及重复相同镜头尺寸或取景的运行），并提供移动、打开、检查和重新生成的快捷键。
- **旁白**：AI 编写的旁白、分段拆分/合并、音色和预览、用于名字和术语的发音词典（只有音色听到它；修改它会只重新配音受影响的行），以及旁白 QA（重复的开头、过度使用的名字、近似重复、只是复述对白或只描述画面的句子、跨章节重复的含义和事实、拥挤和无声的镜头以及节奏，每一项可审阅、忽略或修复；一次修复只重写被标记的行，先显示差异，只重新配音变化的部分并再次检查；音频检查会找出静音、削波或停滞的片段和不均匀的电平，并报告每章的响度和真峰值）、本地合成、缓存复用、章节播放、时间线清单；删除某章或整个项目的音频（行保留，可再次合成）。
- **时间调整**：旁白配音后，查看哪些镜头停留太久或一闪而过，画面在哪里静止或音频在哪里变安静，以及每章离其目标长度有多远；把长行分摊到后续镜头、重新平衡停留，或把选定的行改写到字数预算并只重新配音那些行，每一项应用前都先预览。
- **导出**：PNG/JPG 页面序列（一章或整个项目）、PDF（页面尺寸、边距、出血、DPI、RTL，或 Amazon KDP 裁切尺寸满版印刷；目录页、让章节从右手页开始的空白页，以及书籍元数据；一章或整个项目）、印刷封面（封底、按页数和纸张确定书脊尺寸、封面，带出血，渲染前检查）和印刷预检（分辨率、总墨量、字体、安全区域外的嵌字、页数，以及任意页面的 CMYK 软打样）、用于在 Photoshop 或 Clip Studio 中完成的分层文件（每页一个分层 PSD，或无文字页面、SVG 嵌字和作为独立 PNG 的每一层，附带放置清单）、带 ComicInfo.xml 的 CBZ、固定版式 EPUB（各自一章或整个项目）、带分块处理的条漫条（一章或整个项目）、带旁白的 MP4 视频（页面切分，包括连续的自上而下滚动，或带每次镜头运镜的 Ken Burns 分镜切分、场景断裂淡出、被省略的镜头和跨越多个镜头的旁白、logo 水印和片头片尾卡，16:9、垂直 9:16 或方形，带接近全屏的浏览器预览，其旁白会在后台标签页中继续播放；只渲染前几分钟或某个页面范围来检查；多章节视频的章节时间戳）、Shorts 剪辑（从整个故事中挑选戏剧性镜头的垂直预告片，默认最多 3 分钟，也可更长，渲染前可调整，可选绘制字幕）、再利用（从一个项目生成多个不重叠的 Shorts、一个预告片、一个先导片、一个 Instagram 轮播和引语图片，每个都有 AI 编写的标题和说明，渲染前审阅）、YouTube 包（视频、字幕、章节、缩略图和 AI 编写的标题、描述、标签和置顶评论，每个缩略图标题都渲染在与自身图像相同的图像上，以进行比较或 A/B 测试）、旁白音频包（MP3/OGG/WAV + 时间线）、项目 JSON（`schemaVersion: 1`）、完整 ZIP 包、代理交接包。已完成的导出可以删除，包括文件。
- **封面和视频缩略图**：生成封面，或无文字的 16:9 缩略图图像，由应用合成标题，从而可以免费改写或移动，并下载为 1280×720 PNG。
- **YouTube 数据**：连接你的 YouTube 频道（只读，每个频道各自连接），并从频道的上传或通过粘贴任意 YouTube 链接，关联项目已发布的影片和 Shorts；项目页面显示跨视频和频道的总计、影片对比 Shorts、每个视频的每日图表（观看次数、观看时长、留存、订阅者、流量来源、国家/地区、设备、缩略图展示次数和点击率）以及每个发布的前 48 小时曲线。代理也可以读取。需要你自己的 Google Cloud OAuth 客户端；见 [DEPLOYMENT](docs/DEPLOYMENT.md#youtube-stats)。
- **项目成员**：按用户名或邮箱邀请人员作为编辑者或查看者；即使在注册关闭时，邮件邀请也能创建账户。共享项目显示在仪表盘上；编辑者用自己的服务商密钥在所有者预算上限内生成，查看者只读。成员、角色和邀请实时更新。
- **分镜评论**：每个成员（包括查看者）都可以在任何分镜上开启讨论串——回复、编辑、解决、@提及、固定到图像上的某处或视频的某个时刻、分配给成员，并比较修复前后的图像；读者链接也可以让读者以某个名字发表评论——在页面编辑器中（分镜和页面上有徽章，在手机上可读）、每个项目或章节的未解决评论列表，以及页头中用于提及和回复的铃铛。代理也可以读取、发布和解决它们，因此一个代理可以审计项目并为每个问题留下一个讨论串，而由你或另一个代理读取未解决的讨论串并修复；每条评论都显示是手写还是通过代理（MCP）写成的，而只有你能看到它来自你的哪个连接。
- **读者链接**：把项目或某一章作为不公开列出的只读链接（`/app/read/<token>`）分享，任何人在没有账户的情况下都可以逐页或作为一个长滚动页面阅读，或以视频预览的形式播放一章；撤销即可关闭。
- **项目概览**：流水线状态、相对于预算的花费，以及项目文件占用的磁盘空间，包括回收站中的内容。把角色、地点或道具扔进回收站会连同其参考图一起扔进回收站，恢复会带回它们；图像已被删除的生成会保留其行、成本和提示。
- **专家**：在任何章节之外与头脑风暴专家聊天——主题侦察员、标题医生、缩略图设计师、故事开发者、角色和世界设计师、钩子编辑、旁白编剧、测试读者、频道策略师——或你自己写的专家。选择模型、附上图像（上传、拖放或粘贴）、谈论一个项目，并勾选 *Generate image* 以在回复中附上一张图。聊天会被保存，并且无需 API 密钥即可通过粘贴来自任何聊天的答案来工作。回复可以变成新项目、项目前提、大纲修订或其 YouTube 文字：应用会提取它，你来审阅和编辑，然后应用。
- **AI 视频**：把镜头动画成视频片段：每台服务器上都有免费的静帧运动，或在你自己的密钥上使用 fal.ai 模型（Seedance、Kling、Wan、Hailuo、PixVerse、Veo、Grok）或服务商自己的 API（Google Veo、Kling、Runway、MiniMax、BytePlus），运行前按秒定价，可并排比较；视频用这些片段代替静态图像。长达 60 秒的镜头由多个部分制成，每个部分从前一部分的最后一帧继续。从简报生成广告、每个镜头画面上的文字、压低的音乐床和片段自带的声音；来源记录列出每个片段和音乐的许可。一个 60 秒广告（脚本、参考图、11 张静态图、11 个 480p 的 Seedance 片段、旁白和 1080p 渲染）花费约 $1.40。见 [AI_VIDEO](docs/AI_VIDEO.md)。
- **AI 代理（MCP）**：连接 ChatGPT 或 Claude（OAuth）或任何 MCP 代理（个人访问令牌）来像你一样构建项目——故事、分析、章节规划、分镜、旁白、导出、生产运行和 Update production——包括在无 API 密钥的粘贴模式下走完整条流水线，`get_image` 让代理查看图像、页面和参考图，它可以删除导出、旁白音频和回收站资产。每个连接都有自己的 scope、项目和审批模式；花费、删除和其他敏感操作可以在应用中等待你的批准。见 [MCP](docs/MCP.md)。
- **描述图像**：上传一张参考图——视频中的一帧、你喜欢的页面——并提取它的美术风格、角色、服装、地点、光照、构图、氛围、道具、年代或技法，以及你自己的自由文本问题。风格、角色和地点结果会直接应用到项目中；上传的文件留在素材库中作为后续生成的参考。
- **服务商批处理**：把图像或文本生成发送到 OpenAI 或 Google 的批处理 API，**半价**，24 小时内出结果，每次运行可选启用。
- **成本仪表盘**：今天/7 天/30 天/总生命周期、按服务商和操作细分、参考图尺寸实验、重新生成/接受率。**管理**：用户、任务、队列、Kokoro 状态、存储、错误、速率快照、维护，以及存储策略（按存在时长或总大小删除可弃文件，自动或在批准后执行，在有批准待处理时显示无法关闭的警告）。
- **在手机上可用**：页头的链接折叠为菜单，页面适配 390 px 屏幕而无需横向滚动。

## 示例

用 OpenManga 制作的作品。点击在 YouTube 上观看。

<a href="https://www.youtube.com/watch?v=pBqFZr8k-ps"><img alt="I Finally Unlocked A System, And My Luck Started At -99 — a narrated manhwa recap made with OpenManga (watch on YouTube)" src="https://img.youtube.com/vi/pBqFZr8k-ps/maxresdefault.jpg" width="720"></a>

*I Finally Unlocked A System, And My Luck Started At -99*——一部带旁白的韩漫解说。

更多：[*Every Push-Up Pays Me $100, So I Became The Richest Athlete Alive*](https://www.youtube.com/watch?v=1AP6CExnX9E)
——一部带旁白的韩漫解说。

更多：[*A Mysterious Iron Box Gives Him A Random Item Every Week… Then One Drop Makes Him Filthy Rich!*](https://www.youtube.com/watch?v=fSANwLfYI0E)
——一部带旁白的韩漫解说。

## 截图

来自一个运行中的实例，使用真实项目。点击任意图片查看完整尺寸。

### 从故事到页面

| | |
|---|---|
| [![Projects](docs/images/projects.webp)](docs/images/projects.webp) | [![Project overview](docs/images/project-overview.webp)](docs/images/project-overview.webp) |
| **项目**——每个故事及其封面、格式、章节和花费。 | **概览**——流水线状态、相对于项目预算的花费、导出前的就绪状态。 |
| [![Chapters](docs/images/chapters.webp)](docs/images/chapters.webp) | [![Page editor](docs/images/page-editor.webp)](docs/images/page-editor.webp) |
| **章节**——规划成场景、页面和分镜，并显示每章的旁白覆盖情况。 | **页面编辑器**——画布上的分镜、对话气泡和字幕；旁边是分镜的规格、角色和接缝。 |

### 相同的角色和场景，每一格都是

| | |
|---|---|
| [![Cast](docs/images/cast.webp)](docs/images/cast.webp) | [![Character bible](docs/images/character-bible.webp)](docs/images/character-bible.webp) |
| **角色**——角色、已批准的参考版本，以及有多少分镜使用每一个。 | **角色圣经**——作为身份事实来源的外观版本；已批准的版本为只读。 |
| [![World](docs/images/world.webp)](docs/images/world.webp) | [![Assets](docs/images/assets.webp)](docs/images/assets.webp) |
| **世界**——反复出现的地点和道具及其各自的参考图；*Generate all* 一次绘制所有缺失项。 | **资产**——每个权威文件及其派生图，此处筛选为已批准的角色参考图。 |

### 漫画、电影或垂直条

| | |
|---|---|
| [![Film shots](docs/images/film-shots.webp)](docs/images/film-shots.webp) | [![Vertical strip reader](docs/images/vertical-reader.webp)](docs/images/vertical-reader.webp) |
| **电影**——一章作为 16:9 镜头，每页一个，渲染成带旁白的视频。 | **垂直条**——章节作为一个滚动列，包含接缝和嵌字，与其导出完全一致。 |
| [![Video preview](docs/images/video-preview.webp)](docs/images/video-preview.webp) | [![Exports](docs/images/exports.webp)](docs/images/exports.webp) |
| **视频预览**——带运镜和旁白的剪辑，在浏览器中接近全屏，下方是旁白行；在决定渲染前先检查它。 | **导出**——带旁白的视频、PDF、条漫条和包，逐章列出。 |

### 旁白、队列和成本

| | |
|---|---|
| [![Narration](docs/images/narration.webp)](docs/images/narration.webp) | [![Generation queue](docs/images/generation.webp)](docs/images/generation.webp) |
| **旁白**——先文本，再逐段本地 Kokoro 语音，并显示各章节的进度。 | **生成**——实时队列：每个任务、其成本和延迟，以及实际发送的确切内容。 |
| [![Project cost](docs/images/cost.webp)](docs/images/cost.webp) | |
| **成本**——按服务商和操作的花费，图像对比文本，本地 TTS 为 $0。 | |

## 架构
Bun monorepo（`apps/web`、`apps/api`、`apps/worker`、`apps/mock-ai`、`packages/*`、`services/kokoro`），在单一域名下
以 Docker Compose 运行在 nginx 之后：`/app` SPA、`/api` API、`/cdn` 授权资产、`/mcp` 及其供 AI 代理使用的 OAuth 路由、`/healthz`。

| 文档 | 涵盖内容 |
|---|---|
| [ARCHITECTURE](docs/ARCHITECTURE.md) | 进程、请求与任务流、各包负责什么 |
| [DATA_MODEL](docs/DATA_MODEL.md) | 表，以及故事状态、版本和资产如何关联 |
| [AI_PIPELINE](docs/AI_PIPELINE.md) | 分析 → 规划 → 分镜 → 旁白，以及每次运行的服务商解析 |
| [WITHOUT_API_KEYS](docs/WITHOUT_API_KEYS.md) | 手动驱动整条流水线：粘贴文本答案、上传图像、无需服务商密钥 |
| [ANSWER_FORMATS](docs/ANSWER_FORMATS.md) | 粘贴式运行可能要求的每个答案：每个字段的解释、类型和示例 |
| [MCP](docs/MCP.md) · [MCP_TOOLS](docs/MCP_TOOLS.md) | 让 ChatGPT 和其他 AI 代理在项目上工作：OAuth、访问令牌、scope、审批；生成的工具目录 |
| [PROMPT_SYSTEM](docs/PROMPT_SYSTEM.md) | 带版本的模板、校验、修复 |
| [IMAGE_REFERENCES](docs/IMAGE_REFERENCES.md) | 权威参考图、派生图、每次请求发送什么 |
| [VIDEO_EXPORT_REFERENCE](docs/VIDEO_EXPORT_REFERENCE.md) | 页面切分和分镜切分如何渲染 |
| [AI_VIDEO](docs/AI_VIDEO.md) · [VIDEO_PROVIDERS](docs/VIDEO_PROVIDERS.md) | 每个镜头的视频片段（免费静帧运动、fal 模型）、从简报生成广告、画面文字、音乐；背后的视频 API |
| [PRINT](docs/PRINT.md) | 印刷书籍：内页选项、包绕封面、预检和软打样 |
| [AUTH](docs/AUTH.md) · [SECURITY](docs/SECURITY.md) | 会话、CSRF、授权；安全模型和密钥处理 |
| [STORAGE](docs/STORAGE.md) | 磁盘上的资产布局和授权提供 |
| [REQUIREMENTS](docs/REQUIREMENTS.md) · [DEPLOYMENT](docs/DEPLOYMENT.md) | 需要在哪里运行它，以及如何部署和备份 |
| [COSTS](docs/COSTS.md) | 实测的服务商花费和应用内控制 |
| [TESTING](docs/TESTING.md) | 单元、集成、浏览器和冒烟测试套件 |
| [EXTENDING](docs/EXTENDING.md) | 新增服务商、提示、导出类型、任务类型、版式、迁移或路由 |
| [ROADMAP](docs/ROADMAP.md) | 接下来做什么，以及不会构建什么 |

## 要求
- Docker Engine 与 Compose v2（其余一切都在容器中运行）
- 启用本地 TTS 时约 8 GB RAM（Kokoro 为每个 worker 进程加载一份模型副本），不启用时约 4 GB
- 磁盘随输出增长：50 个项目约 2.7 GB 资产，导出共享同一卷
- 开发时宿主机可选：Bun ≥ 1.3

完整细节，包括 arm64 和离线环境注意事项：[docs/REQUIREMENTS.md](docs/REQUIREMENTS.md)。

## Docker 部署
```bash
cp .env.example .env         # set POSTGRES_PASSWORD, SESSION_SECRET (openssl rand -hex 32), public URLs, INITIAL_ADMIN_*
docker compose up -d --build
docker compose ps            # migrate exits 0; api/nginx healthy
open http://127.0.0.1:3480/app/
bun db:seed                  # optional demo project, mock art, no API calls
                             # (in the api container: docker compose exec api bun db:seed --owner <user>)
```
注册默认关闭（`REGISTRATION_ENABLED=false`）：用 `.env` 中的 `INITIAL_ADMIN_*`
或 `docker compose exec api bun admin:create` 创建第一个账户，只有当你希望任何拿到 URL 的人
都能注册时，才开放注册。新项目初始 $5 的花费上限，超过前会请求确认；
在项目设置中更改或清除它。

预构建镜像只在打了标签的发布版本发布到 GHCR，linux/amd64（不发布任何分支）：
`ghcr.io/pr0h0/openmanga-app`、`ghcr.io/pr0h0/openmanga-nginx`、`ghcr.io/pr0h0/openmanga-kokoro`、
`ghcr.io/pr0h0/openmanga-whisper`。要运行它们而不是在本地构建，请在 compose 覆盖文件中固定一个标签：

```yaml
# docker-compose.override.yml — compose merges this automatically
services:
  migrate: { image: "ghcr.io/pr0h0/openmanga-app:0.23.0", build: !reset null }
  api: { image: "ghcr.io/pr0h0/openmanga-app:0.23.0" }
  worker: { image: "ghcr.io/pr0h0/openmanga-app:0.23.0" }
  mock-ai: { image: "ghcr.io/pr0h0/openmanga-app:0.23.0" }
  nginx: { image: "ghcr.io/pr0h0/openmanga-nginx:0.23.0", build: !reset null }
  kokoro: { image: "ghcr.io/pr0h0/openmanga-kokoro:0.23.0", build: !reset null }
  whisper: { image: "ghcr.io/pr0h0/openmanga-whisper:0.23.0", build: !reset null }
```
然后 `docker compose pull && docker compose up -d`。使用一个确实存在的发布标签版本，并固定它
而不是 `latest`，这样升级就是你自己选择的事（每个发布也带有其次要标签，这里是 `0.22`）。`!reset`
需要 Compose v2.24 或更新版本；在更旧的版本上，去掉 `build:` 键并运行 `docker compose up -d --no-build`。

## 本地开发
```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis kokoro
bun install
DATABASE_URL=postgres://openmanga:<pw>@localhost:55432/openmanga REDIS_URL=redis://localhost:56379 ASSET_ROOT=./data/assets TEMP_ROOT=./data/tmp \
  KOKORO_URL=http://localhost:58000 AI_MOCK_MODE=true NODE_ENV=development bun db:migrate
bun dev                      # api :3000, worker, web :5173 (proxies /api and /cdn)
```
（开发覆盖文件在 55432 暴露 Postgres、在 56379 暴露 Redis、在 58000 暴露 Kokoro，全部仅回环；使用 `TTS_PROVIDER=fake` 跳过 Kokoro。）为避免在宿主机上安装 Bun，可在命令前加 `./scripts/bunx.sh`。

完整容器开发：`docker compose up --build`。

## 环境配置
所有配置都在启动时由 `packages/config`（Zod）校验。只有三个变量是必需的：
`DATABASE_URL`、`REDIS_URL`、`SESSION_SECRET`——其余一切都有默认值。**没有服务端级别的
服务商密钥**：AI 密钥属于用户（见下文）。其他有用的变量：`IMAGE_QUALITY`（`low`）、
`IMAGE_SIZES`（约 2 MP 菜单）、`REFERENCE_MAX_WIDTH/HEIGHT`（192/288）、`AI_TEXT_*`/`AI_IMAGE_*` 超时和
并发、`ASSET_ROOT`、`STORAGE_DRIVER`/`S3_*`（资产放在 S3 兼容存储桶中，见
[Storage](docs/STORAGE.md)）、`TTS_ENABLED`、`KOKORO_URL`、`APP/API/CDN_PUBLIC_URL`、`REGISTRATION_ENABLED`、
`DEV_MAILBOX_ENABLED`、`IMPORT_*` 限制、`MCP_*`（见 [MCP](docs/MCP.md)）、worker 并发、`WORKER_QUEUES`（worker 消费哪些队列）、
`OPENAI_BATCH_MAX_ENQUEUED_TOKENS`/`BATCH_POLL_INTERVAL_SECONDS`（服务商批处理）、`STALLED_JOB_TIMEOUT_MINUTES`。见 [.env.example](.env.example)。

## 数据库迁移
```bash
bun db:generate   # after schema changes (drizzle-kit, commits SQL to packages/db/drizzle)
bun db:migrate    # apply (the compose migrate service runs this automatically)
bun db:seed       # demo project, no API calls
bun admin:create  # interactive admin creation
```

## 在没有任何 API 密钥的情况下运行

**手动运行真实流水线。** 选择 *Paste it yourself — no key needed* 作为文本服务商，每个步骤——
分析、章节规划、分镜提示、旁白——都会停在一个提示上，你把它复制到你已经使用的任何聊天工具中。
把回复粘贴回来，它会在应用任何内容之前，逐字段地按照与服务商答案完全相同的 schema 校验。
图像也以同样的方式工作：任何分镜都可以接收你上传的图像。旁白语音是本地合成的。
完整的走查见 [WITHOUT_API_KEYS](docs/WITHOUT_API_KEYS.md)；每个答案的形态见
[ANSWER_FORMATS](docs/ANSWER_FORMATS.md)。

<p align="center">
  <a href="docs/images/paste-answer.webp"><img alt="A job waiting for a pasted answer, with the answer's format explained field by field" src="docs/images/paste-answer.webp" width="760"></a>
</p>

或者先随便看看——有两种方式可以在花任何钱之前看到整个东西。**导入示例项目是更好的
一种**：它是真实的生成图像和旁白，不是占位符。

### 导入示例项目——真实图像，无需密钥，不花钱
`bun db:seed` 用占位美术构建一个演示，不调用 AI 也不花钱。要加载一个有真实
图像的项目，导入任意 `zip_package` 导出——你自己的，或
[示例项目](https://github.com/pr0h0/openmanga-samples)（一个故事作为漫画页面和作为带旁白的 16:9
影片，可解包浏览，可从发布资产导入）：

- 在应用中：**Projects → Import project**，并上传 ZIP。GitHub 的 *Download ZIP* 可以直接使用，
  包括包装目录，因此作为可浏览仓库发布的项目无需重新打包即可导入。包含
  多个项目的归档每次导入恢复其中一个，并说明它忽略了哪些。
- 通过 HTTP，作为**原始请求体**——multipart 上限为 64 MB，因为它必须整个缓冲，而原始
  请求体会流式写入磁盘。`-T` 从文件流式发送；`--data-binary` 会把它全部读进 curl 的内存：
  ```bash
  curl -X POST -T project.zip "https://your-instance/api/projects/import?name=project.zip" \
    -H "content-type: application/zip" -H "x-csrf-token: $CSRF" -b cookies.txt
  ```
  文件名来自 `?name=`（或 `x-file-name` 头）；任何非 multipart 的内容都被视为文件
  本身。`IMPORT_MAX_UPLOAD_MB` 是上限，该 nginx 路由上的 `client_max_body_size` 必须与之匹配。
- 或在服务器上，从 URL 或路径：
  ```bash
  docker compose exec api bun db:seed --owner <user> \
    --samples https://github.com/pr0h0/openmanga-samples/releases/latest/download/openmanga-sample-film.zip \
    --sha256 5820a8c2fd34fddfeebf6cd350e6b9a0e2bb16a1810dc7a84d42092e2e08ba9f
  ```
  每个项目重复 `--samples`（和 `--sha256`）；本地路径也可以。SHA-256 总会打印，
  只有在你传入 `--sha256` 时才比较。每个包都交给 UI 使用的同一导入路径，因此 worker
  必须正在运行。

导入也是在安装之间移动项目的方式：**Exports → ZIP package** 生成的正是这种
形态。

### Mock 模式——自己走一遍流水线，使用假输出
`AI_MOCK_MODE=true` 使用进程内的 fake 服务商：故事分析、规划、旁白和占位图像都能
工作，因此你可以免费驱动整条流水线和导出。当你想*操作*应用而不是查看完成的作品时使用它——
上面的示例是判断它产出什么更好的方式。除非 `AI_MOCK_ALLOW_IN_PRODUCTION=true`，否则在生产中会被拒绝。
要改为走真实服务商代码路径，启用 `mock` compose profile，设置
`AI_ALLOW_PRIVATE_BASE_URLS=true`（仅开发用），并添加一个指向 `http://mock-ai:4010/v1` 的
`openai_compatible` 凭证。
见 [docs/TESTING.md](docs/TESTING.md)。

## Kokoro 设置
由 `tts` compose profile 启用。第一次旁白会把 `hexgrad/Kokoro-82M` 下载到 `kokoro-cache` 卷（重启时不重新下载）；模型按需加载，并在空闲 `KOKORO_IDLE_UNLOAD_SECONDS`（默认 600）后卸载。`/readyz` 单独报告 Kokoro；应用在其加载时或 TTS 被禁用（`TTS_ENABLED=false`）时仍保持可用。音色：美式/英式英语，以及 es、fr、it、pt-br、hi。

## AI 服务商（自带密钥）
在 **Account → AI providers** 中添加密钥。它们静态加密（AES-256-GCM），仅显示为 `…last4`，仅其所有者可用，且绝不离开服务器。每个生成界面都有服务商/模型选择器，因此不同的
运行可以使用不同的服务商，选择会记录在任务上，以便重试时保留它。

### 建议的配置

**最便宜——Meta Muse**
- 文本（分析、规划、提示、旁白）：`muse-spark-1.3-contributor`
- 图像（参考图、分镜、封面）：`muse-image-1.0`——固定**每张图像 $0.01**，不按输入 token 计费，因此
  参考图可以发送大图（应用对固定费率服务商自动这样做）
- 权衡：Muse 的内容过滤器是受支持服务商中最严格的，会拦截其他服务商接受的提示。
  `-contributor` 文本档更便宜，因为 Meta 可能会用提示和补全进行训练。

**便宜又可靠——DeepSeek 或 GPT-5.6 Luna，加上 OpenAI 图像**
- 文本：`deepseek-flash` **或** `gpt-5.6-luna`——在同一章节规划上测得：DeepSeek $0.0229 / 90 秒，
  Luna $0.0096 / 64 秒。Luna 更便宜是因为它的输出 token 少约 2.4 倍，而不是因为其费率更低
  （Luna $0.20/$1.20 每 1M，对比 DeepSeek 非高峰 $0.15/$0.60、高峰 $0.30/$1.20）。DeepSeek 返回了更丰富的规划——
  它把章节拆成场景，几乎在每个分镜上规划气泡空间，并写出了更密集的连续性——因此
  漫画优先用它；Luna 更精简的规划适合电影项目，后者没有气泡或对白。
- 图像：`gpt-image-2` 在 `low` 质量（默认 `IMAGE_QUALITY`）——测得**每个分镜 $0.0138–0.0158**
- 权衡：每张图像比 Muse 略贵，且参考图按输入 token 计费，但内容过滤器拒绝少得多。

无论哪种方式，文本都只占账单的一小部分：一个 2 小时的旁白故事（约 1,100 个分镜、约 46 章、约 1.2M 文本
token）文本花费约 **$0.50–1.13**，图像花费 **$11–17**。

实测数据以及让花费保持可见的控制项：[docs/COSTS.md](docs/COSTS.md)。在一次 50 项目的运行中，
1,226 张图像花费 **$14.31**，每章 14–47 个分镜（规划器决定多少）。
应用内成本仪表盘报告每个服务商的花费，并区分图像/文本，每个项目可以设置预算
上限，超过前会请求确认。管理员也可以为整个服务器设置每月花费上限。

### 所有受支持的服务商

| 服务商 | 文本 | 图像 | 旁白（TTS） | 备注 |
|---|---|---|---|---|
| Meta Muse | `muse-spark-1.3-contributor`, `muse-spark-1.3` | `muse-image-1.0` | — | 最便宜；最严格的内容过滤器 |
| OpenAI | `gpt-5.6-luna`, `gpt-5`, `gpt-5-mini` | `gpt-image-2`, `gpt-image-1-mini` | `gpt-4o-mini-tts`, `tts-1-hd`, `tts-1` | 旧版 `tts-1*` 提供的音色较少 |
| DeepSeek | `deepseek-flash`, `deepseek-v4-pro` | — | — | 便宜的文本，JSON 模式 |
| Google Gemini | `gemini-3.6-flash` | `gemini-3.1-flash-lite-image`, `gemini-2.5-flash-image`, `gemini-3.1-flash-image` | `gemini-2.5-flash-preview-tts`, `gemini-2.5-pro-preview-tts` | 高并发时会触发每分钟速率限制 |
| Anthropic | `claude-opus-5`, `claude-sonnet-5`, `claude-haiku-4-5-20251001` | — | — | 适合视觉一致性检查 |
| OpenRouter | `deepseek/deepseek-chat` | `google/gemini-2.5-flash-image` | — | 一个密钥，多个模型 |
| ElevenLabs | — | — | `eleven_multilingual_v2`, `eleven_flash_v2_5`, `eleven_turbo_v2_5` | 高级旁白音色 |
| OpenAI 兼容（自定义 URL） | 任意 | 任意 | 任意 | 必须是公开的 HTTPS 端点 |
| Kokoro（本地） | — | — | 内置 `Kokoro-82M` | 无需密钥、无成本，在 Docker 中运行 |

旁白默认使用本地 Kokoro；如果愿意，可以每次运行选择云端语音服务商。模型列表是
选择器中的建议——服务商接受的任何模型 id 都可以输入。

## 备份
```bash
./scripts/backup.sh            # backups/<timestamp>/{postgres.dump,assets.tar.gz,config,SHA256SUMS}; KEEP=7
```

## 恢复
```bash
./scripts/restore.sh backups/<timestamp>        # asks for confirmation; --yes to skip
```

## 常见故障排查
| 症状 | 修复 |
| --- | --- |
| `migrate` 退出码 1 | `docker compose logs migrate`；通常是 `DATABASE_URL`/密码与已有的 `postgres-data` 卷不匹配 |
| API 拒绝启动："AI_MOCK_MODE=true is refused in production" | 设置 `AI_MOCK_MODE=false` 或改用 `mock` HTTP profile |
| 首次旁白很慢 | Kokoro 在第一次旁白时下载其模型，并在空闲一段时间后再次加载；查看 `docker compose logs -f kokoro` |
| 登录成功但会话丢失 | `COOKIE_SECURE=true` 需要 HTTPS；对纯 HTTP 本地访问使用 `COOKIE_SECURE=false` |
| 脚本收到 `csrf_failed` | 先请求 `/api/auth/me`，并把 `om_csrf` cookie 的值作为 `x-csrf-token` 发送 |
| 通过 `/cdn` 图像 404 | 资产已被扔进回收站或无项目访问权限；检查 `docker compose logs api nginx` |
| 任务一直排队 | `docker compose logs worker`；检查 Redis 健康状况和 Admin → Overview 中的 `outbox pending` 计数 |
| Cloudflare 1033 / 530 | 隧道未连接：`docker compose logs cloudflared`；QUIC 被阻止 → 保持 `CLOUDFLARED_PROTOCOL=http2` |
| 服务商失败 | Generation → 任务检查器显示经过净化的原因和服务商请求 id；认证/策略错误不会重试 |

## 许可证与参与贡献
Apache-2.0（[LICENSE](LICENSE)，署名见 [NOTICE](NOTICE)）。名称和 logo 不在代码
许可证的覆盖范围内——见 [TRADEMARK.md](TRADEMARK.md)。贡献需要 `Signed-off-by` 行（DCO，无 CLA）：
[CONTRIBUTING.md](CONTRIBUTING.md)、[CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。漏洞：
[SECURITY.md](SECURITY.md)。发布说明：[CHANGELOG.md](CHANGELOG.md)。
