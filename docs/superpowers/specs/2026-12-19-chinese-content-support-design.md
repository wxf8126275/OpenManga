# 中文内容支持设计（Chinese content support）

日期：2026-12-19 · 状态：待批准

## 目标

让中文故事可以完整走通 OpenManga 的「内容生产」链路：

- 中文故事 → 分析/规划/对白/旁白/文案（现有 Prompt 已带 `project.language`，保持不变）
- 中文对白、旁白框、SFX、标题卡、封面/缩略图文字在**编辑器预览**和**导出页面/视频/PDF**中都能正确渲染
- 视频烧录中文字幕可用
- 中文长旁白不丢字、断句正确，旁白 QA 的计数/相似度检查在中文下可用
- 本地 Kokoro 能合成中文旁白（云 TTS 保持现状）

## 非目标

- Web 管理界面中文化（无 i18n 框架，独立项目）
- 日/韩/泰/印地语等其它语言的字体支持：`CAPTION_FONTLESS_LANGUAGES` 只移除 `zh`，其余保持
- 繁体/粤语专门支持：以简体普通话（`zh` / `zh-CN`）为准；`zh-TW` / `zh-HK` 依靠 Noto Sans SC 的 CJK 统一表意区覆盖可渲染但不承诺字形与配音，本地配音为普通话
- 中文录音导入的对齐（`narration-align.ts` 按空格分词，Whisper 中文分词的接入留作后续）
- 自定义字体上传/管理（方案 C，后续可做）
- 修改任何文案/规划 Prompt 的语义；不改英文场景的默认视觉与断行结果

## 现状（要点）

- 镜像只装 `fonts-dejavu-core`、`fonts-comic-neue`；Web `@font-face` 与设置页字体列表只有 Comic Neue、DejaVu Sans（`deploy/docker/app.Dockerfile:33`、`apps/web/src/styles/app.css:5`、`apps/web/src/features/project/SettingsPage.tsx:447`、`apps/web/src/features/pages/editor/LetteringTab.tsx:306`）
- 渲染字体链：`packages/services/src/compose.ts:64`、`apps/worker/src/lib/print.ts:8`、`apps/worker/src/lib/video.ts:359,371`、`apps/web/src/features/pages/editor/shapes.tsx:30`
- 编辑器与服务端排版共用 `packages/domain/src/text.ts` 的 `measureText`/`wrapText`（`shapes.tsx:385`、`compose.ts:253`）
- 字幕白名单：`packages/domain/src/video.ts:414`（`zh` 被拒，导出路由 `apps/api/src/routes/exports.ts:241`）
- 旁白分段：`packages/domain/src/narration.ts` 的 `splitSentences` 只认 ASCII 句末标点；`splitLong` 在无空格超长文本上 `slice(0, max)` 截断
- 旁白 QA：`packages/domain/src/narration-lint.ts` 的 `words()` 用 `[\p{L}\p{N}']+`，整段中文会被当成一个词
- Kokoro：`services/kokoro/app.py` 的 `VOICES` 无中文音色；`services/kokoro/requirements.txt` 只有 `misaki[en]`

## 方案（已选 A）

- **A（已选）**：内置一份 Noto Sans SC（Web 与 Worker 使用同一文件），修正中文文本处理，打开中文字幕，补本地 Kokoro 中文音色。
- B：不内置字体、靠用户挂载字体；开箱体验差且预览/导出不一致，弃。
- C：支持用户上传字体；涉及存储/权限/font-face 动态注册，首期过大，弃。

## 设计

### 1. 字体

- 新增随仓库分发的字体：
  - `apps/web/public/fonts/NotoSansSC-Regular.otf`、`NotoSansSC-Bold.otf`
  - 来源：`notofonts/noto-cjk` 的 `Sans/SubsetOTF/SC/`（各约 8.3 MB），OFL 1.1，已有 `licenses/OFL-1.1.txt`
  - CSS 族名统一为 `Noto Sans SC`（OTF 内部 family 名即为此）
- Web：`apps/web/src/styles/app.css` 增加 Regular/Bold 两个 `@font-face`，路径 `/app/fonts/...`
- Worker 镜像：`deploy/docker/app.Dockerfile` runtime 阶段从构建上下文 `COPY` 上述字体到 `/usr/share/fonts/opentype/noto/` 并 `fc-cache -f`；不额外 apt 安装 `fonts-noto-cjk`，保证与 Web 同文件，镜像只增约 17 MB
- 字体列表与回退：
  - 在 `packages/domain`（browser-safe）导出一个字体清单与字体栈函数（如 `LETTERING_FONTS = ["Comic Neue", "DejaVu Sans", "Noto Sans SC"]`、`fontStack(font)` 含 CJK 回退），替换各处重复定义：
    - 设置页 `FONTS`、图层面板下拉选项、`shapes.tsx` 的 `FONT_STACK`
    - `compose.ts` 的 `FONT_STACK` 以及写死的 `'DejaVu Sans', sans-serif` 标题卡/封面/缩略图栈
    - `print.ts` 的 `PRINT_FONT`
  - `packages/services/src/provenance.ts` 的 `FONT_LICENCES` 增加 `Noto Sans SC: SIL Open Font License 1.1`
  - 默认字体不变（Comic Neue / DejaVu Sans），中文项目由用户/预设选 Noto Sans SC；字体缺失时的 print preflight 自动识别已安装
- 编辑器 canvas：字体声明后，确保 `document.fonts` 加载完成再测量绘制（沿用/补充 `shapes.tsx:548` 的 `document.fonts.ready`）

### 2. 文本度量与换行（`packages/domain/src/text.ts`）

- `measureText`：CJK/全角字符（CJK 标点、假名、谚文、汉字扩展、全角形式）按 1.0em；其余字符保持现有 0.82/0.32/0.64/0.54 权重，纯英文结果不变
- `wrapText`：把段落拆成可断单元——CJK 字符各自为一个单元，拉丁词保持整体；CJK 行首禁则标点（。，、；：！？）」』】》等）附着到前一个单元，避免行首标点；贪心填充；单个超宽单元仍走逐字硬断
- 因为编辑器（`shapes.tsx`）与导出（`compose.ts`）都用 `layoutBubbleText`/`wrapText`，二者自动一致

### 3. 旁白分段与旁白 QA

`packages/domain/src/narration.ts`：

- `splitSentences`：增加中文句末标点 `。！？｡` 及连续组合（如 `！？`、`……`），并把尾随的 `」』】》”’）` 归入当前句；保持英文现有输出（含 `content-lint.test.ts` 的用例）
- `splitLong`：按 CJK 标点（无需后随空格）切分；无空格超长片段按码点切成 ≤max 的块，**保留全部文本**，不再截断
- `segmentNarration` 拼接句子时：中文字符之间不插入空格，英文保持空格

`packages/domain/src/narration-lint.ts`：

- `words()` 对含 CJK 的文本用 `Intl.Segmenter`（`zh`/`ja` 词粒度）分词，英文继续走现有正则；使 repeated opening / similarity / flat rhythm / near duplicate 对中文有效
- `name_overuse`：CJK 名称在无空格中文文本中改为子串匹配（不再依赖拉丁词边界）
- `restates_dialogue` 等内容词过滤：CJK 词不做 `length > 3` 字母阈值（改为按分词结果或 ≥2 汉字）

### 3b. 「词数」口径统一（实现者裁决）

- 规划/时长预算/重排预算继续用 `countWords` 的口径：CJK 按「字符数 / 2 ≈ 词」估算说话时长（`packages/schemas/src/planning.ts:249`），这是既有的、按朗读时间校准的口径
- 但 `timing.ts:55`、`apps/api/src/routes/video.ts:155`、`apps/worker/src/handlers/text.ts:353` 目前各自用空白分词，中文整句会被算成 1 个词。抽出共享的 `spokenWords(text, language)` 并在这几处（以及 `timing` 重写预算、章节时长预算）统一使用，让中文的词数显示和预算一致
- QA 的词汇比较（相似度、重复开头、人名）用 `Intl.Segmenter`，与「说话词数」口径分开

### 3c. 自动生成的文字面（标题卡/缩略图/引用图/封面）

- `packages/services/src/compose.ts` 的 `wrapWords` 只按空格分词，长中文标题会变成一行超长文本。改为复用 CJK-aware 的断行（与 `wrapText` 同一切分规则），用于 `renderThumbnail`、`renderVideoCard`、`renderQuoteImage`
- `renderCover` 按 `title.length` 估字号，CJK 字符应改用 `measureText` 按全角宽度估算，过长时降字号/换行，避免溢出
- 这些文字面的字体栈加上 `Noto Sans SC` 回退

### 4. 视频烧录字幕（`apps/worker/src/lib/video.ts`）

- `CAPTION_FONTLESS_LANGUAGES` 移除 `"zh"`（保留 `ja/ko/hi/th`）；更新 `video.test.ts`
- ASS 样式字体：CSS 无法书写字体栈，`toAss` 根据字幕/overlay 文本是否含 CJK 选择 `Noto Sans SC`，否则保持 `DejaVu Sans`
- `captionChunks` 支持中文：按「拉丁词 / CJK 单字」切 token；含 CJK 时分组上限用 `chars`（字符数）而不是 `words`；显示拼接时 CJK token 之间不加空格（拉丁词之间仍加空格），两行断点按 token 对半；英文现有行为不变

### 5. 本地 Kokoro 中文音色（`services/kokoro/`）

- `app.py` 的 `VOICES` 增加中文音色：`zf_xiaobei`、`zf_xiaoni`、`zf_xiaoxiao`、`zf_xiaoyi`（女），`zm_yunjian`、`zm_yunxi`、`zm_yunxia`、`zm_yunyang`（男），`language` 标 `zh-cn`
- `requirements.txt` 增加 `misaki[zh]==0.9.4`（与 `misaki[en]` 同版本）
- 引擎已按 `voice[0]` 选 `lanuguage code`（`z` → 中文 pipeline），无需改 `engine.py`
- 若 Docker 构建时 `misaki[zh]` 依赖装不上，退化为只支持云 TTS 并在 PR 中注明（实现时验证）

### 6. 测试

- `packages/domain`：CJK `measureText`≈1em；中文 `wrapText` 逐字断行、行首无标点、英文结果不变；`splitSentences` 中文句末标点；`segmentNarration` 长中文不丢字、拼接无多余空格
- `narration-lint.test.ts`：中文分词下重复开头/相似度/人名可用，`restates_dialogue` 对中文有效
- `timing.test.ts` / `text` 相关测试：`spokenWords` 对中文按 2 字符/词，英文不变
- `compose` 相关测试：中文标题卡/缩略图/引用图换行，封面字号估算不溢出
- `apps/worker/src/lib/video.test.ts`：`captionsSupported("zh")` 为 true；`captionChunks` 中文无空格、英文不变；`toAss` 中文字体选择
- `packages/services`：字体许可表含 Noto Sans SC（若有对应断言）
- 运行 `bun test packages apps/api apps/worker apps/web`、类型检查、`bunx biome check .`；Docker 镜像构建与 `/voices` 冒烟由实现时验证

## 留给实现者

- 字体清单/字体栈函数的具体命名与放置文件（`packages/domain/src/lettering.ts` 或 `text.ts`）
- `Intl.Segmenter` 的可用性兜底（Bun/Node 均带完整 ICU，浏览器 lint 不在前端运行）
- 是否需要为已有中文项目自动把 lettering 默认字体切到 Noto Sans SC（本期不做自动迁移）
