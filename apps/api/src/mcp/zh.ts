/**
 * Chinese titles and descriptions for the MCP tools, keyed by tool name. Kept beside the tool modules rather than in
 * each of them so the English registry stays what the catalogue and tests read. The MCP server shows these to a client
 * that asks in Chinese; `scripts/mcp-docs.ts` writes docs/zh-CN/MCP_TOOLS.md from the same map.
 */

export const MCP_TOOLS_ZH: Record<string, { title: string; description: string }> = {
  get_server_info: {
    title: "服务器信息",
    description:
      "OpenManga 版本与构建、MCP 协议版本、答案 schema 名称、限制、本连接已授权的 scope/项目/审批模式，以及用户已保存的 AI 服务商密钥（只有 id 和类型，绝不含密钥内容），供 `ai` 参数使用。会话开始时先调用。只读。",
  },
  get_answer_schema: {
    title: "答案 schema",
    description:
      "手动（粘贴模式）任务可能要求的某一种答案格式的实时 JSON Schema，含每个字段的说明、带注释的 TypeScript 接口和完整示例。始终来自本服务器运行中的版本。只读。get_manual_prompt 已包含当前问题的格式；用本工具提前准备。",
  },
  describe_api: {
    title: "描述 REST API",
    description:
      "搜索 OpenManga 的 REST API 描述（来自实时 OpenAPI 注册表），了解某个操作做什么、接受什么。最多返回 20 个匹配操作，只有 `includeSchemas` 为 true 时才带 schema。仅作参考：动手要用 MCP 工具，没有通用 REST 调用工具。只读。",
  },
  get_approval_request: {
    title: "审批请求状态",
    description:
      "查询本连接创建的审批请求（pending_approval 结果中的 approvalRequestId）。返回 pending、executed（带原工具保存的结果——从它继续，不要再次调用原工具）、denied、expired、stale 或 failed。请在合理延迟后或用户说已决定时再查，绝不要密集轮询。只读。",
  },
  list_projects: {
    title: "列出项目",
    description:
      "列出本连接可见的用户项目，按最近活动排序，含章节/分镜/生成数量与花费。分页（默认 25，最大 100）。详情用 get_project。只读。",
  },
  get_project: {
    title: "获取项目",
    description:
      "一个项目的概览：设置（格式、语言、预算、旁白、文字排版）、计数（章节、页面、分镜、有图分镜、角色、活跃任务、花费）与当前风格。只读。下一步：get_story、list_chapters、list_library。",
  },
  list_channel_profiles: {
    title: "列出频道配置",
    description:
      "用户的频道配置：发布身份（默认预设、目标时长、旁白音色与速度、图像质量、参考图与批量策略、品牌、缩略图风格、YouTube 标题规则、描述模板与标签、视频输出）。把配置 id 作为 create_project 的 profileId。只读。",
  },
  create_project: {
    title: "创建项目",
    description:
      "新建项目（可选带第一版故事文本 `story`）。需要连接有创建项目的权限；限定项目的连接会自动获得新项目。`format`：漫画页、竖向条漫或影片（16:9 镜头；`filmFrame` 为 9:16 时每个镜头都按竖屏规划绘制）。`profileId`（来自 list_channel_profiles）从频道配置起步。新项目默认 $5 预算上限。非异步。下一步：save_story_revision / run_story_analysis。",
  },
  update_project: {
    title: "更新项目",
    description:
      "修改项目标题、描述、类型、语言、阅读方向、颜色模式或 `settings`（合并进当前设置：预算、旁白音色/速度、发音词典、文字排版默认值、图像质量、视频淡入淡出、水印、片头/片尾卡、hooks、音乐、广告简报等）。提高或清除预算上限属于敏感操作，可能需要用户批准。页面存在后格式不能改。",
  },
  set_project_status: {
    title: "归档 / 回收 / 恢复项目",
    description:
      "归档/取消归档、移到回收站或从回收站恢复项目。回收站会将其移出日常使用（delete 类，可能需要批准）。永久删除请用 delete_project。",
  },
  delete_project: {
    title: "永久删除项目",
    description: "永久删除已在回收站中的项目及其所有文件。不可撤销。始终是 delete 类操作（可能需要用户批准）。",
  },
  duplicate_project: {
    title: "复制项目",
    description:
      "把项目深拷贝为新项目（故事、角色、章节、页面、分镜、画面参考）。需要创建项目权限；敏感（可能需要批准）。副本会授权给本连接。",
  },
  search_project: {
    title: "搜索项目",
    description: "按文本搜索一个项目中的角色、地点、道具、章节、场景和分镜。只读。",
  },
  get_project_checks: {
    title: "就绪 / 预检",
    description:
      "check=readiness：导出会缺什么（缺少画面、旁白覆盖与音频、草稿或已被取代的版本）以及用户是否有可用的服务商密钥。check=preflight：图像生成前的试运行（敏感词、过期或缺失的参考图、灯光问题）。check=shot_variety：按章节找出阅读顺序中重复的镜头运行。可限定到章节或页面。只读；批量生成或导出前运行。",
  },
  get_project_usage: {
    title: "项目用量与成本",
    description: "项目的 AI 用量与预估成本明细（按类型、服务商和模型）及其预算。只读。",
  },
  get_youtube_stats: {
    title: "YouTube 数据",
    description:
      "项目已发布视频在 YouTube 上的表现。不带 linkId：每个已关联视频（正片或 Short、其频道、来源导出或 Short）的当前观看、点赞和评论，已连接频道的缩略图展示总量、发布后 48 小时曲线，以及跨视频、正片与 Short、各频道的汇总。带 linkId：该视频的每日历史（分析数据或快照）与每日展示与点击率。关联视频和连接频道在应用内完成。只读。",
  },
  project_storage: {
    title: "项目存储策略",
    description:
      "项目自己的存储策略与上限。get：策略、已存字节、可删除的类型与试运行。set（所有者）：{ enabled, maxAgeDays, kindAges, capGb }，在每小时维护时应用；超出上限时 AI 工作与导出会被拒绝。apply（所有者）：执行试运行列出的删除（delete 类，可能需要批准）。分镜实际使用的画面、已批准画面、参考图、上传文件与使用中的旁白永不删除。",
  },
  prompt_lab: {
    title: "提示词实验室",
    description:
      "项目对自己内置提示词的规则（章节规划、分镜提示词、旁白；以及追加到分镜图像提示词的额外规则）。list：本项目格式可改写的提示词、内置规则、当前版本与全部版本。preview：按规则编译的提示词及其与内置版的差异。save：把规则保存为下一个版本并启用。activate：启用某个版本，0 表示回到内置。模板头、数据规则和答案格式永远不能改。",
  },
  list_series: {
    title: "列出系列",
    description:
      "用户的系列：共享一个素材库（角色、地点、道具、风格、故事圣经）与频道配置的项目。每个系列有 libraryProjectId（用常规项目工具读写的素材库项目）和集数。只读；需要能访问全部项目的连接。",
  },
  get_series: {
    title: "获取系列",
    description:
      "系列看板：每集的状态、章节、已绘分镜、花费、导出、未解决评论和 `behind`（尚未同步的素材库条目、风格或事实），以及总计和素材库计数。带 `appearances` 时，改为列出该素材条目在各集中的全部出场。只读。",
  },
  manage_series: {
    title: "管理系列",
    description:
      "创建与运营系列。create 创建一个系列及其素材库项目；update 修改系列与公开阅读页；add_episode 新建一集项目；adopt 把已有项目设为下一集；detach 解除关联；sync 让各集与素材库同步；split 按章节标题把长故事拆成多集（不带 confirm 时只预览）。创建项目需要权限；操作可能需要用户批准。",
  },
  get_story: {
    title: "故事概览",
    description:
      "项目的故事修订（元数据和长度，最新在前）与分析（状态和 id，不含完整结果）。正文用 get_story_revision，分析用 get_story_analysis。只读。",
  },
  get_story_revision: {
    title: "读取故事修订",
    description: "一版故事修订的文本，每次最多 50000 字符（用 offset 继续读取）。只读。",
  },
  save_story_revision: {
    title: "保存故事修订",
    description:
      "在项目中新建一版故事修订（projectId），或编辑已有修订（revisionId）。编辑已锁定（已分析）的修订会分叉出新修订，结果里有 `forked`。传入读取时的 baseSha256 可拒绝覆盖他人更新的编辑。非异步。下一步：run_story_analysis。",
  },
  run_story_analysis: {
    title: "分析故事",
    description:
      "为一个故事修订排队分析：提出角色、地点、道具和章节（StoryAnalysis），并锁定该修订。异步：立即返回任务，轮询 get_job。ai.manual=true 时无需密钥、不花钱，任务进入 awaiting_input：用 get_manual_prompt 取出提示，再用 submit_manual_answer 提交 StoryAnalysis。使用服务商时消耗用户额度（可能需要批准）。完成后用 get_story_analysis 审阅，必要时 edit_story_analysis，再 apply_story_analysis。",
  },
  get_story_analysis: {
    title: "获取故事分析",
    description:
      "一个已完成分析及其完整结果。diff=true 会给出应用后的变化（保留、改名、新增和删除的章节及其页面与画面；角色、地点和道具的增删）：在已有章节的项目上执行 apply_story_analysis 前先展示给用户。应用永不删除任何内容。只读。",
  },
  edit_story_analysis: {
    title: "编辑故事分析",
    description:
      "应用前替换已完成分析的结果（整个 StoryAnalysis 对象；见 get_answer_schema）。按服务商答案的同一标准校验。此时不创建任何内容；apply_story_analysis 才创建。",
  },
  apply_story_analysis: {
    title: "应用故事分析",
    description:
      "创建已完成分析提出的角色（含版本与服装）、地点、道具和章节。一次创建大量实体，属敏感操作（可能需要用户批准）。在已有章节的项目上，它是增量的：有页面的章节按标题或位置保留匹配，新章节就地插入，不删除任何内容；先读 get_story_analysis diff=true。下一步：list_chapters，然后对新章节 run_chapter_plan。",
  },
  run_story_rewrite: {
    title: "改写故事",
    description:
      "按 `instruction` 排队 AI 改写一个修订；结果是新修订（原修订保留）。异步：返回任务，轮询 get_job。手动模式（ai.manual=true）通过 get_manual_prompt / submit_manual_answer 索取 StoryRewrite 答案；服务商运行会消耗额度。",
  },
  write_ad_script: {
    title: "撰写广告脚本",
    description:
      "AI 视频广告：根据简报撰写脚本（product 必填；受众、核心信息、优惠、行动号召、备注、时长 10-600 秒、基调）。脚本按长度节奏写出场景（VISUAL、VOICEOVER、ON SCREEN），保存为新故事修订，可像普通故事一样分析和规划；简报保存在项目设置中。异步：返回任务，轮询 get_job。手动模式索取 AdScript 答案；服务商运行消耗额度。",
  },
  get_story_coverage: {
    title: "故事覆盖报告",
    description:
      "项目最新的故事覆盖报告：被遗漏、被多章重复讲述、或分镜占比与其权重严重不符的原文段落，每项含原文位置与对应章节场景；还有各章的原文/分镜/旁白占比，以及报告后故事或计划是否已变化（stale）。只读；run_story_coverage 生成新报告。",
  },
  run_story_coverage: {
    title: "检查故事覆盖",
    description:
      "排队故事覆盖检查：把已应用的故事修订逐部分映射到章节与场景。异步：返回任务，轮询 get_job，然后读 get_story_coverage。手动模式按原文每个部分索取 StoryCoverageMap；服务商运行消耗额度。",
  },
  get_story_bible: {
    title: "获取故事圣经",
    description:
      "项目的故事圣经：事实（类型、主体、文本、章节范围、fixed 硬性规则、visual 可画面化）和角色状态（伤病、外观、服装、物品、地点、身份或知识，从某章某场起），以及它们引用的章节与角色和最近一次提取任务。带 chapterId（和 sceneNumber）时，还会给出该章规划与旁白实际收到的内容。只读。",
  },
  manage_story_bible: {
    title: "编辑故事圣经",
    description:
      "add_fact / edit_fact / delete_fact / add_state / edit_state / delete_state。生效中的事实和状态从此刻起进入章节规划、分镜提示词、旁白和画面生成。删除属 delete 类（可能需要批准）。",
  },
  run_bible_extraction: {
    title: "从故事提取圣经",
    description:
      "排队文本任务：从项目章节（或某一章）及其章节记忆中提出故事圣经事实和角色状态。不保存任何内容：在 get_job 的 result.data（或 get_story_bible 的 extraction）中审阅，再 apply_bible_extraction。异步：返回任务，轮询 get_job。ai.manual=true 时无需服务商，等待 BibleExtraction 答案；服务商运行消耗额度。",
  },
  apply_bible_extraction: {
    title: "应用圣经提取",
    description:
      "把已完成提取的事实和状态保存进故事圣经：全部，或传入你审阅过的列表。未指名角色或章节的条目会被跳过并列出。重复应用会被拒绝（409 already_applied），除非 again=true。非异步。",
  },
  get_timeline: {
    title: "获取故事时间线",
    description:
      "故事时间线：按故事时间排序的事件（闪回放在实际发生处），每个含 when、day（故事日编号）、距上一有日期事件的时间、outOfOrder、角色年龄（来自出生事件）以及讲述它的章节和场景；还有故事圣经角色状态所对应的事件与最近提取任务。只读。",
  },
  manage_timeline: {
    title: "编辑故事时间线",
    description:
      "新增、编辑、删除或重排故事时间线事件。add：事件字段（title 必填；day 用于经过时间与年龄；kind 为 birth 且给一个角色时给出其年龄；chapterId 与 sceneNumber 表示讲述位置；after 表示插入位置）。edit、delete、reorder（按故事时间顺序，每个事件一次）。非异步。",
  },
  run_timeline_extraction: {
    title: "从故事提取时间线",
    description:
      "排队文本任务：从项目章节（或某一章）提出故事时间线：按故事时间排序的事件、when、day、出生与讲述章节。不保存：在 get_job 的 result.data（或 get_timeline 的 extraction）中审阅，再 apply_timeline_extraction。异步：返回任务，轮询 get_job。手动模式等待 TimelineExtraction 答案；服务商运行消耗额度。",
  },
  apply_timeline_extraction: {
    title: "应用时间线提取",
    description:
      "把已完成提取的事件保存进时间线：全部或传入审阅过的列表。有日期的事件按 day 合并。匹配不到的角色或章节会列在 skipped。重复应用会被拒绝（409），除非 again=true。非异步。",
  },
  run_continuity_check: {
    title: "检查连续性",
    description:
      "把一章（chapterId）或所有有分镜或旁白的章节与故事圣经（事实、角色状态、固定规则）及相邻章节比较：每章一个文本任务。不带 confirm=true 时只返回章节数与预估成本；带上则排队任务（异步；轮询 get_job，再读 get_continuity_report）。新的发现会替换该章未解决的发现；每条固定规则得到 pass/warn/fail。手动模式每章索取 ContinuityReport；服务商运行消耗额度。",
  },
  get_continuity_report: {
    title: "获取连续性报告",
    description:
      "项目的连续性问题（严重程度、说明、被引用的台词或节拍、矛盾的圣经条目或相邻章节、位置、状态 open/fixed/ignored/explained）以及每条固定规则在各章最新检查中的 pass/warn/fail。可按 chapterId 与 status 过滤。只读。",
  },
  list_library: {
    title: "列出角色、世界观与风格",
    description:
      "kind=characters：角色及其当前版本、状态与参考图就绪情况。kind=locations / props：世界观实体。kind=styles：项目风格版本与参考图。kind=style_presets：内置预设。只读。",
  },
  get_library_item: {
    title: "获取角色 / 地点 / 道具",
    description:
      "一个角色、地点或道具及其全部版本（draft / approved / locked / superseded）、参考图，角色还含别名与服装。只读。",
  },
  create_library_item: {
    title: "创建角色 / 地点 / 道具",
    description:
      "向项目添加一个角色（名称、定位、视觉设定字段、别名）、地点或道具，并带第一个草稿版本。普通写操作。描述字段与 get_answer_schema 中 StoryAnalysis 解释的一致。",
  },
  update_library_item: {
    title: "改名 / 切换版本 / 回收",
    description:
      "update：改名（角色还可改定位）。switch_version：把另一个版本设为当前（新分镜与生成使用它，已有分镜保持原版本）——敏感。trash / restore：移入或移出回收站（delete 类）。",
  },
  manage_library_version: {
    title: "角色 / 地点 / 道具的版本",
    description:
      "已批准和锁定的版本不可变：要修改就新建一个版本（作为当前版本的草稿副本），编辑草稿后批准。create、edit（只能改草稿）、set_status（批准/锁定/取代，敏感）、delete（删除无人使用的草稿版本，delete 类）。",
  },
  manage_character_details: {
    title: "别名与服装",
    description:
      "add_alias / remove_alias：故事中使用的其他名称。add_outfit / update_outfit / delete_outfit：服装变体。outfit_timeline：该角色按阅读顺序的每次服装变化（只读）。普通写操作；delete_outfit 属 delete 类。",
  },
  migrate_character_panels: {
    title: "把分镜迁移到另一个角色版本",
    description:
      "明确把分镜（全部或 panelIds）从一个版本移到另一个版本，让它们下次生成时按新外观绘制。目标版本没有已批准参考图且未指定 force=true 时拒绝（分镜将失去身份锚定）。敏感：可能需要批准。不会重新生成。",
  },
  manage_references: {
    title: "参考图",
    description:
      "generate：为角色/地点/道具版本或项目风格排队生成参考图（肖像、全身、多角度等；角色可选服装；地点可选某个状态的参考图）。消耗图像额度（可能需要批准）；异步返回任务。set_status：批准 / 锁定 / 取消批准（批准使其成为分镜生成时的身份参考；敏感）。make_primary：设为主参考（敏感）。trash：移到回收站（delete 类）。上传自己的参考图需在应用界面完成。",
  },
  project_style: {
    title: "项目风格",
    description:
      "get：项目风格历史与参考图。set：按预设键和/或自定义描述创建新风格版本并设为当前，之后所有生成都用它（敏感）。make_current：切换回较早的风格版本（敏感）。",
  },
  manage_location_states: {
    title: "管理地点状态",
    description:
      "地点在故事时间中的状态（“被毁”“被雪封”“夜晚”）：列出、新增、编辑或删除。状态有名称、与设计不同之处、用于匹配场景时间与天气的关键词，和/或章节范围。场景按手工指定、关键词匹配或章节范围选择状态；其分镜按状态描述和状态自己的参考图绘制。非异步。",
  },
  manage_reference_board: {
    title: "参考板",
    description:
      "项目的参考板：收集用于氛围与观感的图片。list、add（把项目中已有的图片放上参考板）、note、remove、use（把图片应用到角色/服装/地点/道具/风格，生成待批准的草稿参考图；或作为某分镜的构图参考）。描述参考板图片的某个方面请用 describe 工具。",
  },
  list_chapters: {
    title: "列出章节",
    description:
      "项目章节按顺序列出，含场景/页面/分镜数、有图分镜数、旁白覆盖率以及是否已有规划。只读。逐章推进：get_chapter，然后 run_chapter_plan。",
  },
  translate_lettering: {
    title: "翻译文字",
    description:
      "一章的对话气泡和页内字幕在另一种语言中的版本，用于同一画面的翻译版。get、translate（文本任务，异步；手动模式索取 LetteringTranslation 答案；服务商运行消耗额度）、edit（手改，空文本表示删除）。导出与页面渲染接受 `language` 选择版本。",
  },
  get_chapter_source: {
    title: "获取章节来源追溯",
    description:
      "章节的分镜、场景和旁白行来自文本的哪里：规划所读文本、每个分镜和场景的字符区间、旁白行按分镜的归属，以及该章在最新故事修订中的位置。规划后又改过文本的分镜标记为 `changed` 并给出 `was`。不使用 AI。只读。",
  },
  get_chapter: {
    title: "获取章节",
    description:
      "一章：记忆（摘要、开闭状态、连续性）、场景及节拍、页面及分镜数。除非 includeSource=true，来源摘录截断到 2000 字符。分镜用 list_chapter_panels（分页）与 get_page / get_panel。只读。",
  },
  manage_chapter: {
    title: "创建 / 编辑 / 删除章节",
    description:
      "create：向项目添加章节（标题、摘要、来源摘录）。update：编辑字段与章节记忆、重排、设置 planStatus 或 publishAt（发布到系列阅读页的时间）。delete：删除章节及其页面与分镜（已生成图片保留在素材库）——delete 类，可能需要批准。",
  },
  run_chapter_plan: {
    title: "规划章节",
    description:
      "排队把一章规划成场景、页面与分镜（影片项目为镜头；竖向条漫每页一个分镜）。异步：返回任务，轮询 get_job。ai.manual=true 时依次提问：先是 ChapterOutline，然后每个场景一个 ScenePages，直到完成。已有页面的章节需要 replace=true（敏感）。一次只能有一个规划。",
  },
  manage_scene: {
    title: "创建 / 编辑场景",
    description:
      "create：向章节添加场景。update：编辑字段、地点、角色与连续性状态。replace_beats：替换场景节拍。delete：删除场景（页面保留但不再归属；delete 类，可能需要批准）。",
  },
  list_chapter_panels: {
    title: "列出章节分镜",
    description:
      "一章的分镜按阅读顺序给出紧凑摘要（页面、镜头、机位、节拍、角色与地点版本 id、状态、批准、是否有图、复查标记）。分页（默认 25，最大 100）。详情用 get_panel。只读。",
  },
  get_page: {
    title: "获取页面",
    description: "一页的编辑器文档：各分镜及其当前 spec、对话气泡、音效和页内旁白框，以及章节和相邻页面。只读。",
  },
  manage_page: {
    title: "编辑页面",
    description:
      "create、update、set_layout（内置模板键或 custom:<id>）、add_panel、reorder_panels、update_document（一次性原子写入移动/缩放/重排与气泡/音效/字幕几何，敏感）、delete（delete 类）。",
  },
  manage_lettering: {
    title: "文字排版",
    description:
      "应用排版：由 OpenManga 在画面上绘制文字（不调用图像模型，不花钱）。letter_from_plan、add_dialogue / update_dialogue、add_sfx、apply_defaults、clear（删除页/章/项目的排版，旁白行与音频保留）。跨大量分镜的章级或项目级改动属敏感操作。",
  },
  get_panel: {
    title: "获取分镜",
    description:
      "一个分镜：字段（镜头、机位、节拍、角色/地点/道具版本、提示词覆盖、批准）、当前 PanelSpec（含历史）、画面版本、最近任务和角色名。只读。",
  },
  update_panel: {
    title: "更新分镜",
    description:
      "编辑分镜：镜头、机位、节拍、角色/地点/道具版本、提示词覆盖、画面、场景、批准状态、视频设置（`video`：运动、切点淡出、禁用、holdMs、影片片段、片段提示词、片段音频、ON SCREEN 文字）、漫画效果、构图参考（`guide`）、alt 文本，以及保存新的 PanelSpec 版本（`spec`）。锁定的分镜只读。把 approvalStatus 设为 approved/locked 属敏感操作。不生成画面；用 generate_panel。",
  },
  manage_panel_outfits: {
    title: "分镜服装",
    description:
      "get：每个角色在此分镜中穿什么、在哪里决定、还能穿什么。set：从此分镜起（跨越章节，直到下次变化）或仅此分镜更换服装。remove：删除服装变化记录（assignmentId），被覆盖的分镜回退到上一个。",
  },
  get_panel_prompt: {
    title: "预览分镜提示词",
    description:
      "分镜实际会使用的图像提示词及其参考图计划（发送哪些角色/地点/道具参考、什么尺寸），不生成任何内容。可指定已保存的密钥/模型。只读。",
  },
  prepare_page_prompts: {
    title: "准备页面提示词",
    description:
      "排队用文本模型为页面每个分镜准备图像提示词（PanelPromptDraft）。异步：返回任务，轮询 get_job。手动模式通过 get_manual_prompt / submit_manual_answer 索取答案；服务商运行消耗额度。",
  },
  generate_panel: {
    title: "生成分镜画面",
    description:
      "为一个分镜排队生成画面。始终创建新的画面版本（旧版本保留），消耗用户的图像额度（可能需要批准）。operation 为 same_prompt 或带指令的变体。立即返回任务，轮询 get_job。多个分镜请用 estimate_bulk_generation + run_bulk_generation。",
  },
  coverage_sheet: {
    title: "覆盖图",
    description:
      "一个分镜瞬间的九种机位合成图（3x3），用于挑选取景。generate：排队生成（图像任务，消耗额度，可能需要批准；轮询 get_job）。",
  },
  panel_image_tools: {
    title: "分镜图像工具",
    description:
      "对分镜当前画面运行图像工具，每次生成新的画面版本并设为当前（旧版本保留）。无 AI：upscale（2x）、lineart、palette。蒙版编辑需要应用界面。",
  },
  find_duplicates: {
    title: "查找近似重复",
    description:
      "无需 AI 的近似重复查找：run=true 排队扫描（轮询 get_job），run=false 读取最新报告：近似相同的分镜、非相邻分镜中相同的角色站位、跨场景相同背景，以及近似的封面/缩略图。只读或异步扫描。",
  },
  compare_models: {
    title: "对比图像模型",
    description:
      "用 2–4 个图像模型并排绘制同一个分镜。run：逐个运行（每个消耗该密钥的额度，可能需要批准）；异步返回任务。get：最新对比结果。",
  },
  video_clips: {
    title: "镜头视频片段",
    description:
      "AI 视频：某个镜头的视频片段（从画面图生视频，或仅凭文字生成），在视频渲染中替代静帧与镜头运动。models 列出视频模型及其时长、分辨率、形状、尾帧与声音支持与每秒价格。生成消耗额度（可能需要批准）。",
  },
  manage_panel_artwork: {
    title: "分镜画面版本",
    description:
      "list：分镜的画面版本。activate：把较早版本设为当前画面（敏感）。trash：把已停用的旧版本移到回收站（delete 类）。蒙版编辑和上传自己的画面需在应用界面完成。",
  },
  run_panel_check: {
    title: "检查分镜画面",
    description:
      "check：排队对分镜当前画面做视觉检查（角色与人数，加上项目设置中开启的视觉检查项）。发现不符可触发重新绘制（按项目设置）。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。",
  },
  manage_panel: {
    title: "拆分 / 删除分镜",
    description: "split：把一个分镜拆成两个（水平或垂直）。delete：删除分镜（delete 类，可能需要批准）。",
  },
  manage_layouts: {
    title: "管理页面版式",
    description:
      "用户保存的页面版式（含自定分镜、形状与边框，可用于其任何项目）。list、save（把页面布局保存为版式）、apply（套用到项目或章节）。",
  },
  list_comments: {
    title: "列出评论",
    description:
      "项目成员留下的评论线程。带 panelId：该分镜的线程及回复。带 projectId：项目线程（默认只看未解决），可按章节过滤，按最新活动排序，含位置信息。只读。",
  },
  post_comment: {
    title: "评论分镜",
    description:
      "在分镜上开启评论线程，或回复某个线程（threadId）。写 @username 提及项目成员，他们会收到通知。以用户身份发布，并标记为通过代理连接撰写：成员能看到它来自代理，且只有用户知道是哪个连接。",
  },
  resolve_comment: {
    title: "解决评论线程",
    description:
      "在要求的事情完成后把线程标记为已解决（commentId 为线程首条评论或其中任一条），或用 resolved=false 重新打开。记录为用户通过代理连接解决。建议先用 post_comment 说明改了什么。",
  },
  assign_comment: {
    title: "指派评论线程",
    description:
      "请项目成员处理某个评论线程（commentId；username），或传 username 为 null 取消指派。成员会收到通知。list_comments 的 assignedToMe 列出指派给自己的。",
  },
  get_image: {
    title: "查看图片",
    description:
      "以图像内容返回图片本身（不只是 id）：分镜当前画面、读者看到的页面（含气泡、音效和字幕）、角色/地点/道具/风格参考图，或项目中的任何图片。只读。",
  },
  manage_assets: {
    title: "素材库与回收站",
    description:
      "项目保存的图片和文件，与应用中的素材与回收站页面一致。list（trash=true 查看回收站；type 过滤）、trash（不能是分镜当前画面或已锁定；delete 类）、restore。",
  },
  asset_library: {
    title: "搜索与归类素材",
    description:
      "素材库。search 按名称、类型、标签、集合、收藏、角色/地点/道具、来源、模型等过滤。tag、collect、favourite 等写操作归类素材。",
  },
  list_jobs: {
    title: "列出任务",
    description:
      "项目的 AI 生成任务，最新在前，带状态计数。可按 status、kind、targetId 或 batchId 过滤，用 cursor 分页。不含提示词（见 get_manual_prompt / get_job）。只读。",
  },
  get_job: {
    title: "获取任务",
    description:
      "按 id 查询任意任务：生成（文本或图像）、旁白音频或导出/导入。queued/submitted/processing 表示仍在运行（几秒后再查，不要密集轮询）；awaiting_input 表示手动任务在等你的答案（get_manual_prompt）；completed/failed/cancelled 为最终状态。只读。",
  },
  get_manual_prompt: {
    title: "获取手动提示词",
    description:
      "对处于 awaiting_input 的手动任务：服务商会收到的完整编译提示词、此问题的答案格式（带注释的接口）、一个有效示例答案、已提交的答案数、上次校验错误。只读。",
  },
  submit_manual_answer: {
    title: "提交手动答案",
    description:
      "回答手动任务等待的问题。OpenManga 会像服务商回复一样校验并应用。异步：任务重新排队，轮询 get_job；随后完成或提出下一个问题（再次 awaiting_input）。被拒绝时任务保持 awaiting_input 并给出 lastError，只修它指出的地方再提交。",
  },
  control_job: {
    title: "取消或重试任务",
    description:
      "cancel：停止排队中的任务（运行中的会被要求停止）。retry：把失败或取消的生成作为新任务重新运行。重试服务商任务会再次消耗额度（可能需要批准），手动任务不花钱。",
  },
  estimate_bulk_generation: {
    title: "估算批量图像生成",
    description:
      "统计并估价页面、场景、章节、分镜列表或所有地点/道具参考图的图像生成，不启动任何内容：数量、跳过原因、预估美元、服务商/模型、项目预算、预检报告与密钥就绪情况。只读。",
  },
  run_bulk_generation: {
    title: "运行批量图像生成",
    description:
      "启动 estimate_bulk_generation 估算过的图像生成（同样参数加 estimateToken）。消耗用户图像额度：始终是 spend 操作（可能需要批准）。会先重新估算，数量、价格、服务商或模型变化时以 estimate_changed 拒绝。",
  },
  manage_batch: {
    title: "批量批次",
    description:
      "list、status、pause（未开始的任务停止，运行中的完成）、resume（继续并恢复花费；可能需要批准）、poll（让 Worker 立即检查服务商批次）、cancel。",
  },
  generate_cover: {
    title: "生成封面",
    description:
      "为项目排队封面画面（标题由应用合成，不由模型绘制）。消耗图像额度（可能需要批准）。异步：返回任务，轮询 get_job。",
  },
  get_chapter_narration: {
    title: "获取章节旁白",
    description:
      "view=lines：章节的旁白行、其 TTS 片段、音频和任务状态。view=timeline：机器可读的时间线（panelId、audioAssetId、startMs、durationMs）。可限定一种语言。只读。",
  },
  get_narration_status: {
    title: "旁白进度",
    description: "项目各章的合成进度：片段数、多少已有音频、还有哪些在运行。只读。",
  },
  edit_narration: {
    title: "编辑旁白",
    description: "新增、编辑、拆分或合并章节的旁白行及其分镜归属。改动会使已有音频过期。普通写操作。",
  },
  run_narration_generation: {
    title: "撰写旁白",
    description:
      "排队为章节撰写 AI 旁白。异步：返回任务，轮询 get_job。手动模式索取 NarrationDraft；服务商运行消耗额度。",
  },
  synthesize_narration: {
    title: "合成旁白音频",
    description:
      "排队为章节的旁白行合成语音（本地 Kokoro 或云语音）。异步：返回任务，轮询 get_job。使用云语音会消耗额度（可能需要批准）。",
  },
  run_narration_lint: {
    title: "检查旁白（QA）",
    description:
      "排队旁白 QA：重复开头、名称滥用、近似重复、复述对白、跨章重复、拥挤与静默镜头和节奏。异步：返回任务，轮询 get_job；结果用 get_narration_qa 读取。",
  },
  get_narration_qa: {
    title: "旁白 QA 发现与密度",
    description: "一个项目的旁白 QA 发现（每项可审阅、忽略或修复）和每章的密度检查。可按章节和状态过滤。只读。",
  },
  update_narration_finding: {
    title: "忽略或重新打开旁白发现",
    description: "把一条旁白 QA 发现标记为忽略，或重新打开。普通写操作。",
  },
  propose_narration_fix: {
    title: "提出旁白修复",
    description:
      "排队只改写被标记旁白行的方案，先给出差异再审阅。异步：返回任务，轮询 get_job。应用用 apply_narration_fix。",
  },
  apply_narration_fix: {
    title: "应用旁白修复",
    description: "应用审阅过的旁白修复：只有你保留的行会被改写并重新配音。",
  },
  delete_narration_audio: {
    title: "删除旁白音频",
    description: "删除某章或整个项目的旁白音频（旁白行保留，可重新合成）。delete 类（可能需要批准）。",
  },
  get_timing: {
    title: "时序检查",
    description: "看哪些镜头停留过长或一闪而过、画面停滞或音频过静，以及每章离目标时长多远。只读。",
  },
  apply_timing_fix: {
    title: "应用时序修复",
    description: "应用审阅过的时序修复：把长句分摊到后续镜头、调整停留、或按词数预算重写台词并只重新配音这些行。",
  },
  retime_narration: {
    title: "压缩或扩展旁白",
    description:
      "排队按各自词数预算改写选定的旁白行，使章节达到目标时长。只提出方案，应用需另一步。异步：返回任务，轮询 get_job。",
  },
  create_export: {
    title: "创建导出",
    description:
      "为项目排队导出（页面 PNG/JPG、PDF、PSD/分层包、CBZ、EPUB、条漫、视频、Shorts、轮播、引用图、YouTube 包、音频包、项目 JSON、ZIP、代理交接包）。异步：返回任务，轮询 get_job；结果用 list_exports。",
  },
  edit_video: {
    title: "用自然语言编辑视频",
    description:
      "把编辑的指示转成时间线编辑（停顿、停留、镜头取舍与运动、标题卡、场景切换淡出），先预览再应用。异步：返回任务，轮询 get_job。",
  },
  export_targets: {
    title: "平台导出目标",
    description: "各发布平台的导出目标及其限制与说明。只读。",
  },
  get_accessibility: {
    title: "无障碍检查与文字稿",
    description: "项目的无障碍检查：缺少 alt 文本的分镜、字幕与文字稿状态。只读。",
  },
  get_provenance: {
    title: "来源记录",
    description: "项目的生成来源记录：每次生成使用的模型与服务商、素材的字体与音乐许可。只读。",
  },
  suggest_shorts: {
    title: "建议 Shorts 剪辑",
    description:
      "从故事中挑出戏剧性镜头，为竖屏预告/Shorts 提出剪辑方案，可调整后再渲染。只读（渲染用 create_export）。",
  },
  suggest_repurpose: {
    title: "建议再创作方案",
    description:
      "为一个项目提出多个互不重叠的 Shorts、预告、先导、Instagram 轮播和引用图方案。只读（渲染用 create_export）。",
  },
  write_social_copy: {
    title: "撰写社交文案",
    description: "为剪出的各项撰写社交标题与文案。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。",
  },
  list_exports: {
    title: "列出导出",
    description: "项目的导出任务与文件，最新在前，含状态、大小与可下载链接。只读。",
  },
  delete_exports: {
    title: "删除导出",
    description: "删除已完成的导出，含其文件。delete 类（可能需要批准）。",
  },
  estimate_production_run: {
    title: "估算制作运行",
    description:
      "在启动制作运行前按章节逐项估价（规划、提示词、分镜、旁白、参考图、缩略图），拆出立即运行与等待半价批量的部分，并给出将占用的磁盘与剩余预算。只读。",
  },
  get_staleness: {
    title: "过期内容",
    description:
      "从故事到视频，哪些步骤已过期：修改过的故事需要重新分析，章节的规划或旁白需要重做，视频需要重渲染。只读。",
  },
  get_project_health: {
    title: "项目健康",
    description: "项目是否可以发布，以及每个阻塞问题及其修复位置。只读。",
  },
  keep_publishing_text: {
    title: "保留 YouTube 文案或缩略图标题",
    description: "把当前 YouTube 文案或缩略图标题标记为保留，使生产更新不再重写它。普通写操作。",
  },
  keep_stale_chapter: {
    title: "保留章节规划或旁白",
    description: "把章节的规划或旁白标记为保留，使更新制作时不重做它。普通写操作。",
  },
  start_production_run: {
    title: "启动制作运行",
    description:
      "一键运行整条流水线：分析、参考图、章节规划、提示词、画面、旁白、音频、缩略图、视频与 YouTube 包，跳过已存在的内容，可在你要求处暂停审阅，花费不超过项目预算。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。",
  },
  update_production: {
    title: "更新制作",
    description:
      "只运行已过期的步骤：重新分析修订后的故事（先列出变化供批准）、保留已有章节的页面、只重新编码变化过的镜头。异步：返回任务，轮询 get_job。",
  },
  get_production_run: {
    title: "制作运行",
    description: "项目的制作运行及其步骤、进度、花费与未解决项。只读。",
  },
  continue_production_run: {
    title: "继续制作运行",
    description: "从暂停处继续一次制作运行。异步：返回任务，轮询 get_job。",
  },
  cancel_production_run: {
    title: "停止制作运行",
    description: "取消制作运行：尚未开始的任务取消，已在服务商处运行的任务会完成。敏感（可能需要批准）。",
  },
  list_experts: {
    title: "列出专家",
    description:
      "内置与自定义的头脑风暴专家（选题、标题、缩略图、故事、角色、世界观、钩子、旁白、试读、频道策略等）。只读。",
  },
  manage_expert_chat: {
    title: "专家对话",
    description: "创建、列出或读取与专家的对话，选择模型、关联项目和图片。只读与普通写操作。",
  },
  send_expert_message: {
    title: "给专家发消息",
    description:
      "在对话中向专家发送一条消息；回复由文本任务写出，可选附带一张生成的图像。异步：返回任务，轮询 get_job。消耗额度（可能需要批准）。",
  },
  answer_expert_reply: {
    title: "粘贴专家回复",
    description: "把手动模式等待中的专家回复以粘贴文本（可选图片）提交。普通写操作。",
  },
  retry_expert_reply: {
    title: "重试专家回复",
    description: "重新撰写一条被中断或失败的专家回复。消耗额度（可能需要批准）。",
  },
  use_expert_reply: {
    title: "使用专家回复",
    description:
      "把一条已完成的专家回复转化为新项目、项目前提、大纲修订或 YouTube 文本：先提取，用户审阅后再应用。敏感（创建内容时可能需要批准）。",
  },
};

/** Chinese server instructions, shown to a client that asks for Chinese. */
export const SERVER_INSTRUCTIONS_ZH = `OpenManga 把故事制作成漫画、条漫和旁白视频。你以已登录用户的身份行动，权限限于该连接被授予的 scope 和项目。

自上而下、小步推进：项目 → 故事 → 章节 → 场景 → 页面 → 分镜。一个项目可能有 20 多章、1000 多个分镜；一次只读改一章或一页，列表要分页。

异步工作：启动 AI 工作的工具会立即返回任务。用 get_job 轮询（不要密集轮询，间隔几秒）。queued/processing 表示等待；awaiting_input 表示手动（粘贴模式）任务在等你的答案；completed/failed/cancelled 为最终状态。

手动（粘贴）模式不需要服务商密钥：给文本工具传 ai: { manual: true }。任务进入 awaiting_input 时，调用 get_manual_prompt，按它展示的 schema 写出答案（get_answer_schema 解释每个 schema），再用 submit_manual_answer 提交。章节规划会依次提多个问题（先是 ChapterOutline，然后每个场景一个 ScenePages）：重复直到任务完成。答案被拒绝时任务保持 awaiting_input 并给出 lastError；只修它指出的地方再提交。

花费：图像生成、服务商文本、视觉和云语音使用用户自己的服务商密钥和预算。批量工作先用 estimate_bulk_generation 估算再 run_bulk_generation。绝不绕过 budget_exceeded、instance_budget_exceeded 或 credentials_required；告诉用户。

审批：有些调用不直接执行，而是返回 status "pending_approval"。这不是错误。告诉用户有审批在等待并给出 approvalUrl。不要再次调用原工具。稍后用 get_approval_request 检查（不要循环）；executed 时从其结果继续；denied 时尊重；expired 时仅在仍需要时重新提议；stale 时先重新读取目标。

错误带 code：scope_missing 和 project_not_granted 表示此连接未获该访问权限（请用户在 OpenManga → 代理访问中修改）；approval_denied_by_rule 表示用户在此处总是拒绝该操作；conflict 通常意味着版本已批准/锁定或任务状态不对（创建新的草稿版本，而不要编辑锁定版本）。`;
