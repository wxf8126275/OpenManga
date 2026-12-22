> 中文译本，对应英文原文 [docs/VIDEO_EXPORT_REFERENCE.md](../VIDEO_EXPORT_REFERENCE.md)。翻译可能滞后于英文原文。

# 视频导出 — 导出器如何工作

有三种导出类型会从项目渲染出带旁白的 MP4：`video_pages`（页面剪辑，每页一个镜头）、`video_panels`（分格剪辑，每格一个镜头，Ken Burns 运动）和 `video_shorts`（由挑选的分格组成的预告片，默认 3 分钟，默认竖屏；见 Shorts 剪辑）。它们都是确定性的 ffmpeg 合成，其中不含任何 AI，符合“导出是确定性合成”这一不变量。`ffmpeg` 已经是 `packages/audio`（`ffmpegConvert`）的依赖，用于音频转码和响度归一化，而 `ffprobe` 用于最终时长检查。

项目的装饰性页面边缘（`settings.edges.page`：波浪、撕裂、粗糙、笔刷或焦边）会在页面剪辑中被抠出：页面图像保持其边缘之外的部分透明，因此镜头模糊的背景会在其周围显示。浏览器内预览请求相同的抠出页面图像（`?cutout=1`）。分格边框和形状无论如何都是页面图像的一部分；分格剪辑显示每个分格的完整画面。

代码：

| 部分 | 位置 |
| --- | --- |
| 渲染器、ffmpeg 调用、影片组装 | `apps/worker/src/lib/video.ts` |
| 纯几何和计时数学（与浏览器预览共享） | `packages/domain/src/video.ts` |
| 镜头列表和旁白查找 | `packages/services/src/video-plan.ts` |
| 导出选项和默认值 | `apps/api/src/routes/exports.ts`、`apps/worker/src/handlers/export.ts` |
| YouTube 包导出（`youtube_package`） | `apps/worker/src/handlers/export.ts` |

浏览器预览（`GET /api/video-preview`，`apps/web/src/features/video/VideoPreview.tsx`）调用相同的镜头规划器和相同的 `@openmanga/domain` 辅助函数（通过其 `browser` 入口），因此它播放的就是渲染所执行的计划。因此，任何同时属于两者的计时或取景规则都放在 `packages/domain/src/video.ts` 中，而不是 worker 中。

*字幕*（Subtitles，或 C）在画面上绘制旁白：正在朗读的片段，其计时与渲染的 `.srt` 提示（`subtitleAt`）一致；或者在某个镜头没有配音音频时显示其整行内容；片段之间的停顿期间不显示任何内容。它默认开启，并按浏览器记忆，像 *Lines* 一样。

预览覆盖一个章节、页面或分格（导出也可以采用整个项目或一个页面选择）。它在 Web Audio 时钟上播放：每个旁白片段都提前调度到浏览器的音频时钟上，画面读取同一个时钟，因此旁白在后台标签页（动画帧停止的地方）中会继续播放，画面在返回时追上。它以窗口的 95% 打开，并有可选的全屏模式。

## 输出目标与选项

默认值来自导出请求 schema；每个值都可在每次导出时覆盖。

| 选项 | 默认值 | 说明 |
| --- | --- | --- |
| `height` | `1080` | `720`、`1080` 或 `1440`：画框的短边（`frameSizeFor`），长边由此推导并强制为偶数 |
| `aspect` | `"16:9"` | `"9:16"`（竖屏）或 `"1:1"`（方形）；`video_shorts` 默认为 `"9:16"`。见画框配置 |
| `fps` | `30` | 12–60 |
| `minHoldMs` | `2500` | 每个镜头的下限。设置项目的目标时长 `minShotSeconds` 时，导出页面会用它预填；API 默认值不变 |
| `breathMs` | `150` | 镜头旁白之后、剪切之前的静音（`VIDEO_BREATH_MS`） |
| `framing` | `"width"` | 页面剪辑：`width` = 页面按 `pageWidthRatio` 显示并限制滚动；`height` = 整页；`scroll` = `width` 框在整个保持期间遍历整页 |
| `pageWidthRatio` | `0.6`，竖屏/方形为 `1` | 页面剪辑，`framing: "width"` 或 `"scroll"` |
| `pageHeightRatio` | `0.96` | 页面剪辑，`framing: "height"` |
| `maxScrollPxPerSec` | `60` | 页面剪辑的滚动速率上限 |
| `zoom` | `0.06` | 分格剪辑：保持期间相机移动（6% 缩放，或平移跨越的余量） |
| `concurrency` | `VIDEO_ENCODE_CONCURRENCY`（4） | 同时渲染和编码的片段数 |
| `shortsSeconds` | `180` | 仅 `video_shorts`：剪辑长度，15–600 秒；见 Shorts 剪辑 |
| `captions` | `off` | 仅 `video_shorts`：绘制到画面中的字幕（`bottom`、`center`、`two_line`）；见 Shorts 剪辑 |
| `maxDurationMs` | 未设置 | 部分渲染：在达到此长度的镜头之后停止（10 秒到 24 小时）；见下文 |

在 `video` 桶之外，请求的 `pageIds`（最多 500）会将影片缩小到这些页面；见镜头列表。

## 画框配置

`aspect` 选择画框：1080 给出 1920×1080 横向、1080×1920 竖屏（Shorts、Reels、TikTok）或 1080×1080 方形。不会以新形状生成任何内容——图像服务商返回的 9:16 是被挤压的——所以每个配置都从现有画面取景：

- **分格剪辑。** 横向像以前一样保留整个分格（当形状不同时适配在模糊副本之上）。竖屏和方形画框（`cropsToFrame`）则围绕分格的焦点（`computeCrop`，使用分格的图像变换，与页面裁剪相同的辅助函数）将每个分格的画面裁剪成画框自己的形状，以便镜头填满画框，运动锚定在该裁剪内的焦点上（`focusInCrop`）。没有画面的分格保持其适配的带字裁剪。
- **页面剪辑。** 页面填满画框宽度（`pageWidthRatio` 为 1）并像以前一样滚动。
- **卡片和水印**按画框尺寸绘制（卡片路由上的 `?aspect=`）。

预览有相同的 Shape 设置，并播放相同的裁剪（镜头列表每个分格上的 `fill`）。

## Shorts 剪辑

`video_shorts` 将挑选的分格渲染成预告片：`panelIds`（1–100，项目的分格）无论以什么顺序给出都按故事顺序播放，每个镜头都有自己的旁白（仅附加到页面的行在该页面的第一个分格被挑选时在该分格上播放；跨度会被忽略），直至其长度：`video.shortsSeconds`，默认 180（`SHORTS_DEFAULT_MS`，YouTube 的 Shorts 限制）且为 15–600。影片会在将超过该长度的镜头之前结束，无论长度如何。允许超过 180 秒的长度，但 YouTube 会将任何超过 3 分钟的内容作为普通视频上传，因此当挑选的镜头运行时间超过该值时，`POST /api/projects/:projectId/exports` 会以 `warnings: ["YouTube doesn't accept Shorts over 3 minutes; this will upload as a regular video."]`（`shortsLengthWarning`）响应，导出页面会在选择上方显示相同的警告。它没有片头或片尾卡（水印保留），其就绪检查为空，因为选择器只提供有画面的分格。文件命名为 `…_shorts_9x16_1080p.mp4`。

`GET /api/projects/:projectId/shorts?chapterId=&minHoldMs=&lengthSeconds=`（MCP `suggest_shorts`）将章节或项目的每个分格列为候选，附带其保持时长（通过 `timeGroup` 计算其自己的旁白，至少 `minHoldMs`）、其旁白文本、戏剧性评分和自动选择，以及 `pickedMs` 和当选择超过 3 分钟时的相同 `warning`。`pickShorts`（`packages/domain/src/video.ts`）按镜头类型（特写、近景和插入镜头优先）加上其台词（`lineDrama`：感叹、疑问、简短有力的台词、表示突然动作的词）为其打分，将故事分成与镜头填满长度一样多的段落，并取每一段的最佳者，使预告片跨越整个故事而不是其开头；然后丢弃最弱的直到符合长度，并加入剩余最强的直到达到 30 秒。在导出页面（*Shorts*）上，长度是选择上方的设置，选择是一个带运行长度的清单；更改任一，预览它（`/api/video-preview?panelIds=…&aspect=9:16`，以相同的长度限制播放）并渲染它。

钩子（`video.hook`，仅 Shorts 剪辑，最多 200 个字符）是旁白者在第一个镜头之前说的一句台词，用于阻止滑动的观众：再利用计划的 *Write titles, captions and hooks* 任务（`social-copy` v2）为每个 Short、预告片和先导片各写一个，每个条目的 *Hook line* 都可以编辑。渲染会使用项目的旁白音色、速度和发音词典在本地音色上为它配音（合成关闭时以 400 拒绝），像每次录音一样修剪，并将录音作为以朗读文本、音色和速度为键的音频文件保留（`metadata.shortsHook`），因此相同词语的下一次渲染会复用它。它作为第一个镜头的第一行旁白加入计划，因此该镜头保持足够长的时间，长度上限会计入它，而 `.srt`、字幕和预览的字幕都从它开始。（浏览器预览不播放钩子。）

字幕（`video.captions`，默认关闭）将旁白绘制到画面中，用于 Shorts、Reels 和 TikTok，这些平台自动静音播放。每个旁白片段的字幕提示会被切成短字幕（`captionChunks`：均匀大小的词组，因此不会有一个词的孤行结尾，每个按其长度在提示中所占份额显示）并写成 ASS 文件（`toAss`，白色粗体 DejaVu Sans 带黑色描边，按画框短边调整大小）：`bottom` 最多 5 个词，位于画面低位，避开 Shorts 按钮；`center` 最多 3 个大词位于中部；`two_line` 最多 8 个词，作为两行位于底部。libass 在响度处理阶段绘制它们，该阶段会重新编码视频一次（如上所述使用 H.264），而不是复制它；缓存的部分保持无字幕，因此开启或关闭字幕都会复用它们。浏览器预览的 *Subtitles* 显示相同的文本，但没有字幕样式。其他视频类型忽略该选项，只保留 `.srt`。长于一行字幕的词（长复合词、URL、没有空格书写的脚本）会被分成片段。渲染镜像附带 DejaVu Sans，它覆盖拉丁、西里尔、希腊、阿拉伯和越南文，但不覆盖日文、韩文、中文、印地文或泰文，因此这些旁白语言的字幕会被拒绝（400；`captionsSupported`），选择框会被禁用，而不是绘制空框。

编码：每个片段 H.264 `-preset veryfast -crf 20`（页面剪辑使用 `-tune stillimage`，它是裁剪下的静止图像；分格剪辑不用，因为 `zoompan` 会移动每一帧），复用时 AAC 192 kbit/s 48 kHz 立体声，复用和归一化输出都使用 `-movflags +faststart`。文件一大 faststart 就很重要：否则多 GB 的上传在完全缓冲之前无法开始播放。

每次导出都会写入 MP4 和一个具有相同基本名称的旁白片段 `.srt` 附属文件，当影片跨越多个章节时还会写入 `.chapters.txt`（见章节时间戳）。

## 镜头列表

`planVideoShots` 从数据库构建镜头——章节 → 页面 → 按阅读顺序的分格——范围可以是一个分格、一个页面、一组页面（`pageIds`，无论以什么顺序给出都按阅读顺序播放）、一个章节或整个项目（全部为 null，章节按顺序，一部影片）。带 `pageIds` 的导出会使用该选择代替其 `chapterId`；页面必须属于该项目。导出页面以这种方式发送所选章节内的从–到页面范围。

- **页面剪辑：** 每页一个镜头。附加到页面或其任何分格的旁白行在该页面上播放。
- **分格剪辑：** 按阅读顺序每个分格一个镜头。附加到分格的行在该分格上播放；仅附加到页面的行在该页面的第一个分格上播放。

落在范围之外的行会被计数并作为 `unplacedLines` 报告在导出上，因此无声地从影片中遗漏的旁白是可见的，而不是丢失的。页面、页面选择或分格范围不计入它们：把其余部分排除在外正是目的。

## 镜头设置

每个分格在 `panels.video`（`ShotVideo`；编辑器 → 分格 → *Video shot*，`PATCH /api/panels/:id` `{ video }`，MCP `update_panel`）中携带其作为视频镜头的设置：

| 字段 | 值 | 效果 |
| --- | --- | --- |
| `motion` | `auto`（默认）、`static`、`pan-left`、`pan-right`、`pan-up`、`pan-down`、`push-in`、`pull-out` | 分格剪辑的相机运动（见下） |
| `fade` | `auto`（默认）、`on`、`off` | 切入此镜头的剪切：遵循项目的场景切换淡出、始终淡入黑场，或始终硬切 |
| `disabled` | `false`（默认） | 将该镜头及其旁白排除在所有视频之外；分格仍留在页面上 |
| `holdMs` | `null`（默认） | 镜头自己的最短保持时长（毫秒，500–60 000），替代导出的 `minHoldMs`；绝不短于其旁白。可手动设置或由计时处理设置 |

禁用的分格会从分格剪辑中排除，其旁白会从两种剪辑中排除；所有分格都被禁用的页面也会从页面剪辑中排除。禁用的分格会报告为 `disabledPanels`，而不是未放置的行。将预览范围限定到禁用的分格仍会播放它，以便检查其运动。

**淡出。** `settings.video.fadeAtSceneBreaks` 在场景变化处淡入黑场（分格的场景，否则其页面的场景）。淡出是在最后一个镜头上半秒淡出，在下一个镜头上半秒淡入（`VIDEO_FADE_MS`），绝不超过任一片段的三分之一，在 ffmpeg 中渲染为按帧计数的 `fade` 滤镜。片段长度不变，因此保持时长的计算和时长检查不受影响。在页面剪辑中，页面的覆盖值是其第一个分格的。`@openmanga/domain` 中的 `fadeCuts` 和 `fadeOpacity` 是共享规则和渐变。

**跨镜旁白。** 旁白行的 `video`（`NarrationLineVideo`，`PATCH /api/narration-lines/:id` `{ video }`，MCP `edit_narration`）包含 `untilPanelId`、`startOffsetMs` 和 `endOffsetMs`。`untilPanelId`（同一章节中的分格）将行的镜头连接到直到该分格的每个后续镜头，使这一串共享一个保持时长（见计时）。偏移是行前和行后的静音，适用于任何行，无论是否跨镜。当结束分格被禁用时，跨度结束在它之前的最后一个镜头上。

## 计时：帧精确的保持时长

`holdFor(narrationMs, hasNarration, minHoldMs, fps, breathMs)` 是单个镜头的计时规则：

```
frames = ceil(max(minHoldMs, narrationMs + (hasNarration ? breathMs : 0)) * fps / 1000)
holdMs = frames * 1000 / fps
```

`timeGroup` 将其应用于一个*保持组*：一个镜头，或跨镜行连接的一串镜头（`shotGroups`）。一个组的行依次播放——每行的起始偏移、其片段及它们之间的停顿、其结束偏移，然后是下一行之前的最后一次停顿——组保持这些加上呼吸，每个镜头至少 `minHoldMs`，以整帧在各镜头间均匀分配（较早的镜头取奇数帧）。没有偏移的单个镜头正好按 `holdFor` 计时。渲染和预览都调用 `timeGroup`。

保持时长是整帧，因此片段及其音频长度完全一致。这就是为什么流水线中任何地方都没有 `-shortest`，也没有可累积的每片段漂移：拼接使用 `-t (totalFrames / fps)` 复用，音频轨道则按相同长度构建。

**最短保持约 2.5 秒。** 一小部分分格带有故意设计的短节拍，说话时长远低于 1.5 秒。放任不管就会变成闪帧。下限用静音填充它们，而不是强迫写作变长。

**呼吸 150 毫秒。** 片段在存储时会修剪静音（`TTS_TRIM_SILENCE`），因此呼吸和片段自己的 `pauseAfterMs` 是剪切处唯一的停顿。在未修剪的语音填充之上加上更大的呼吸会使每次镜头切换都成为可听见的约 1.2 秒空洞，这就是 150 毫秒的由来。

## 音频组装

第 1 遍按顺序遍历保持组，将旁白写入磁盘上的单个 `narration.wav`——绝不在内存中处理整部影片。每组：

1. 读取每个片段的活动音频素材。任何不是 24 kHz 单声道 16 位 PCM 的内容先经 `ffmpegConvert` 转换。
2. 用 `timeGroup` 为组计时，它给每个片段在组的时钟上分配起点。
3. 将每个片段写入其在影片时钟上的采样位置，之前填充静音，然后填充静音直到组结束。位置是绝对的，因此舍入永远不会累积。
4. 在相同位置记录字幕提示，以及每个镜头的报告字段（`holdMs`、`segments`、`missingAudio`；组的第一个镜头还有 `narrationMs`，以及适用时的 `spanShots` 和 `fade`）。

最后一个组写入后，会用最终大小重写 WAV 头。完全没有旁白的镜头只是该轨道中 `minHoldMs` 的静音——没有单独的静音输入，也没有 `anullsrc`，因此混合了有旁白和无旁白页面的影片仍能作为单一均匀流拼接。

## 页面剪辑取景

`pageShotBox` 决定前景尺寸：

- 已经处于画框宽高比（在 0.02 以内）的页面填满画框。这是电影项目的情况：在 3/5 宽度下，16:9 的镜头会以柱状信箱形式坐在模糊底图上，没有可滚动的溢出，即一个完全静态的视频。
- `framing: "width"` → 宽度为 `frameW * pageWidthRatio`，高度来自页面宽高比。
- `framing: "height"` → 高度为 `frameH * pageHeightRatio`，宽度来自页面宽高比。
- `framing: "scroll"` → 尺寸与 `width` 完全相同。

页面以带字形式（`renderPageImage`）按显示宽度的 1.25 倍渲染——钳制在页面自身大小的 0.25–3 倍之间——并调整到该框。当框高于画框时，它被裁剪到画框高度，裁剪窗口在保持期间向下移动；当它适合时，则简单地居中。

**限制滚动速率（默认 60 px/s）。** 在无论多短的保持期间遍历整页，会让短页面产生无法观看的平移——在标准比例的 3/5 宽度页面上，1080 高的画框留下几百像素的溢出，1.1 秒的保持会以数百 px/s 穿越。`scrollPlan` 将行程钳制为 `maxPxPerSec * holdSec`，当保持时长无法以该速率覆盖溢出时，它**居中**可见窗口而不是从顶部开始，因此快速页面显示其中部而不是只有其头部。实际速率按页面报告为 `scrollPxPerSec`。

**连续滚动剪辑**是 `framing: "scroll"`：相同的渲染器，但 `scrollPlan(…, "scroll")` 返回 `y0 = 0`，行程 = 整个溢出，忽略上限，因此无论保持多短，每个页面都在其保持期间从顶部读到其底部。预览将取景传递给相同的 `scrollPlan`，因此它播放相同的运动。

## 分格剪辑取景

`panelShotBox` 取分格在页面上的宽高比（画框尺寸 × 页面尺寸）：

- 与画框宽高比在 0.02 以内 → 填满画框，无背景。电影项目走这条路径。
- 否则 → 3% 边距内该宽高比的最大偶数框，居中于其自身画面的模糊背景之上。漫画分格画面有多种形状，没有一个是 16:9，因此背景确实在发挥作用。

来源是**干净画面**，按其在页面上出现的精确方式裁剪（`computeCrop`，来自分格的画框宽高比和图像变换）——没有气泡。没有活动画面的分格回退到渲染页面的带字裁剪（报告为 `source: "lettered-page-crop"`），它保留带有气泡的真实画面，而不是留下一个洞。

运动是镜头的 `motion`。`auto` 来自分格自己的 `shotType`：`close`、`extreme-close` 和 `insert` **拉远**；其他所有都**推近**（`kenBurnsPullsOut`）——除非前一个镜头做了相同的运动，在这种情况下它改为向图像焦点平移（横向，否则向上或向下；`resolveMotions`），这样一连串广角镜头不会读起来像一个长变焦。显式运动保持原样。

`motionPath` 给出运动的起点和终点：缩放，以及可见窗口在缩放所留余量中的位置（0 = 左/上，1 = 右/下）。推近和拉远锚定在图像焦点（`focusInCrop`）而不是几何中心，因此运动结束在分格的主题上；平移保持 `1 + zoom` 并在其轴上遍历整个余量，同时在另一轴上保持焦点；`static` 是静止帧。渲染将其转换为片段各帧上的 `zoompan`（`zoompanFor`），例如一个推近：

```
zoompan=z='(1.0000+0.0600*on/<frames>)':x='(iw-iw/zoom)*<focus.x>':y='(ih-ih/zoom)*<focus.y>':d=1:s=<w>x<h>:fps=<fps>
```

**在 `zoompan` 之前超采样 3 倍。** 在显示尺寸下缩放源会量裁剪并明显抖动。将前景渲染为框的 3 倍，并让 `zoompan` 以框尺寸输出，可以完全消除它。预览通过 `motionAt` 读取相同的 `motionPath`。

## 背景

**以 1/10 比例模糊，而不是全分辨率。** 模糊全尺寸画框每个片段要花费数十秒，在几十个片段上就是渲染时间的大部分。`backdrop()`（`@openmanga/services`）以 `fit: "cover"` 调整到 `frameW/10 × frameH/10`，模糊、变暗（`brightness: 0.55`），再用三次核放大回去——对于如此重的底图，视觉上完全相同，且大约快一个数量级。它使用 Sharp，而不是 ffmpeg 的 `boxblur`，因为前景和背景 PNG 在调用 ffmpeg 之前就准备好了。

## 品牌

`settings.video` 下的项目设置（项目设置 → 视频，或 `update_project`）适用于每次视频导出，并显示在预览中：

| 设置 | 形状 | 效果 |
| --- | --- | --- |
| `watermark` | `{assetId, corner, opacity (0.8), size (0.12)}` 或 null | 覆盖每一帧的 logo，包括卡片 |
| `intro`、`outro` | `{title, subtitle, durationMs (3000)}` 或 null | 影片之前或之后的标题卡 |
| `hooks` | `[{id, label, text, panelIds (1–6), title, thumbnailHeadline}]` | 钩子变体：备选开场。带 `video.hookId` 的 `video_panels` 导出会先播放钩子的分格（故事顺序，一个共享保持），其文本像 Shorts 钩子一样在它们之上配音，然后播放片头卡和影片；只编码那些镜头，影片的各个部分被复用 |
| `chapterCards` | `[{chapterId, title, subtitle, durationMs}]` | 章节第一个镜头之前的标题卡（在其第一串镜头的开始处），绘制在该章节第一幅画面之上；其章节时间戳指向该卡片 |

**水印。** logo 是项目的一张图像：用 `POST /api/projects/:projectId/video-logo` 上传一张（存储为 `source_image` 素材，带 `metadata.role = "video_logo"`，因此会计入项目的磁盘使用量），然后设置其 id；设置路由会拒绝不是同一项目图像的 id。`watermarkBox` 放置它：按 logo 自身宽高比的画框宽度 `size`，偶数尺寸，在所选角，边距为画框短边的 3%。worker 每次渲染将 logo 缩放到该框一次，每个片段最后叠加它，在任何场景切换淡出之后，因此 logo 在淡出期间保持显示：

```
[base][N:v]format=rgba,colorchannelmixer=aa=<opacity>[wm];[base][wm]overlay=<x>:<y>,format=yuv420p[v]
```

素材已被删除的 logo 会被省略，而不是让渲染失败。复制项目会复制 logo；交换包将其作为 `project.videoLogo` 携带。

**卡片。** `renderProjectVideoCard`（在 `@openmanga/services` 中）按画框尺寸绘制卡片：项目的画面作为深色底图（40% 亮度的 `backdrop`；YouTube 缩略图画面，否则封面，否则第一个分格的画面，否则纯深灰色）位于标题和副标题之后，居中，使用项目的旁白字体。预览从 `GET /api/projects/:projectId/video-card/:which.png` 加载相同的 PNG（以及来自 `/api/public/shares/:token/video-card/:which.png` 的读者链接）。卡片是 `cardFrames(durationMs, fps)` 整帧的静止图像，音频轨道为静音，作为自己的片段编码，因此它不会给计时规则增加任何东西：片头之后的一切——字幕、章节时间戳（第一个仍固定在 `0:00`）、时长检查——只是相应地晚开始。部分渲染（`maxDurationMs`）结束时没有片尾。章节卡片的 `which` = `chapter-<chapterId>`（读者链接只能到达其自己章节的）；Shorts 剪辑没有卡片。

**用文字编辑。** `POST /api/projects/:projectId/video-edits { instruction }` 会排队一个 `video_edit` 文本任务，其结果列出编辑项（`VideoEditOp`：停顿、保持、镜头、卡片、场景淡出）及每项会改变什么；`POST /api/projects/:projectId/video-edits/:jobId/apply { ops? }` 通过 `@openmanga/services` 中的 `applyVideoEdits` 应用它们（或勾选且已更改的那些），并针对届时项目的状态重新计算。

## 增量渲染

每个片段——一个镜头或一张卡片——都是一个在导出之间保留的**部分**。其键是对决定其像素和长度的所有内容的 SHA-256：`SECTION_VERSION`（当编码器或滤镜变化时递增）、画框尺寸、fps 和水印（logo 哈希、框、不透明度），外加对于页面剪辑镜头，带字页面的渲染指纹（`pageRenderFingerprint`：页面、分格框和变换、画面哈希、气泡、SFX；与读者链接渲染使用的相同）、页面尺寸、取景和滚动设置、以帧计的保持时长和淡出；对于分格剪辑镜头，画面的哈希（或没有画面时带字页面的指纹）、分格的框和变换、运动、焦点、缩放、帧数和淡出；对于卡片，卡片 PNG 的哈希及其帧数。

第 2 遍首先查找键。有已存片段的键会从存储复制进来，而不是编码；任何其他片段都会被编码并作为 `export` 素材存储，带 `metadata.renderSection = {key}`。拼接、旁白轨道、整部影片的单次响度归一化和时长检查在每次渲染时照常运行，因此音频始终重新混合；只跳过视频编码。导出报告给出 `sections: {reused, encoded}`，也保存在任务的 `result` 中。

**声明与清理。** 编码之前，渲染会将其影片的每个键写入其任务的 `result.sectionKeys`，并带一个 `series` 哈希（类型、范围、语言和视频选项）。`sweepRenderSections` 删除没有导出声明的部分：未由排队或运行中的视频导出列出的键，或由已完成但其文件仍存在的导出列出的键。它在每次渲染之后、导出被删除之后以及维护周期中运行（维护周期还会在 30 天后使导出文件过期）。完成的渲染会从同一系列的较早渲染那里取走声明，因此它们的部分会被删除，除非新影片也使用它们。缓存的部分作为*视频渲染缓存*计入项目的磁盘使用量，素材列表会隐藏它们。

## 组装与响度

第 2 遍并行编码片段（`ConcurrencyLimiter`，`VIDEO_ENCODE_CONCURRENCY`）——在拼接之前镜头是独立的。第一个错误会被保留，直到每个运行中的编码完成，因此没有任何东西写入一个已在删除的临时目录。

然后：拼接并复制视频流，将组装好的旁白作为 AAC 复用，并对完成后的文件进行**一次**两遍响度归一化，同时再次复制视频：

```
ffmpeg -i raw.mp4 -af loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json -f null -     # measure
ffmpeg -i raw.mp4 -c:v copy -af loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=…:measured_TP=…:measured_LRA=…\
       :measured_thresh=…:offset=…:linear=true -c:a aac -b:a 192k -movflags +faststart out.mp4   # apply
```

Kokoro 的输出远低于广播电平，因此归一化不是可选的。**不要**按片段或按片段归一化再拼接：单遍 `loudnorm` 从其前面的内容推导增益，因此每个接合处都会得到可听见的电平阶跃。整部影片归一化一次可保持接合处听不见。测量到的响度 JSON 保存在导出报告中。

## 对照源音频验证，而不是构建日志

最后一步探测渲染后的文件，并将其与为它构建的旁白轨道进行比较：

```
audioMs  = assembled narration bytes / (sample rate * 2)
videoMs  = ffprobe -show_entries format=duration
tolerance = 80 + 10 * clipCount   ms
```

超出容差时导出会**失败**，消息中包含两个数字。由于保持时长是帧精确的，唯一预期的差异是编码器舍入（AAC 预填充、末帧时长）——每个片段几毫秒。任何更大的差异都是真正的映射缺陷，而这个检查会捕捉到它：说“写了 N 个片段”的构建日志只能证明循环运行了，而页面音频映射错误在那里会报告成功。`driftMs` 和 `driftPerClipMs` 会记录在每次导出中，连同 `clips`、`subtitleCues` 和每个镜头的报告。

## 字幕

提示在第 1 遍期间从驱动保持时长的相同片段时长累积，因此它们不会与音频漂移。`toSrt` 发出标准的 `HH:MM:SS,mmm` 计时，文件作为 `application/x-subrip` 与 MP4 一起提供。字幕从不烧录。

## 计时处理

章节的旁白配音完成后，其真实长度决定节奏。`GET /api/chapters/:id/timing`（以及针对每个章节的 `GET /api/projects/:projectId/timing`；*Timing* 页面；MCP `get_timing`）使用预览和渲染所用的同一 `timeShots` 为分格剪辑计时，并报告（`packages/domain/src/timing.ts` 中的 `timingIssues`）：

| 类型 | 何时 |
| --- | --- |
| `long` | 镜头保持超过最长镜头设置（目标时长的 `maxShotSeconds`，否则 8 秒） |
| `flash` | 镜头保持低于最短镜头设置（`minShotSeconds`，否则 4 秒） |
| `still` | 一张画面在屏幕上超过 12 秒 |
| `silence` | 无声空白：旁白片段之间的间隙，或旁白之后的静音尾部（为补足到最短时长而填充的镜头），超过 3 秒 |

以及章节长度与其目标时长份额的对比（`runtimeBudget`，按词计，按目标的每分钟词数）。没有音频的片段被视为静音。它提供三种修复（`timingFixes`），每种都附带其效果——它改变的每个保持时长前后，以及章节长度的变化——在应用任何内容之前在同一时间线上计算：

- **Spread**（分散）：当一个镜头的旁白长于最长镜头设置时，将其最长台词分散到同一场景的下一个镜头（该行的 `video.untilPanelId`；见跨镜旁白）。仅使用现有画面。
- **Holds**（保持）：镜头自己的最短保持时长（`ShotVideo.holdMs`）在最小/最大设置范围内，绝不低于其旁白：闪帧保持到最短长度，被过度填充超过旁白（或静音超过最长长度）的镜头只保持所需时间。
- **Trim or expand**（修剪或扩展）：当章节与其目标差距超过十分之一时，为每个配音台词给出使其达到目标的词预算。一个文本任务（`narration_retime`，提示词 `narration-retime` v1，答案 `NarrationRetime`）只重写用户选择的那些行；其结果是每行的前后对比，在 `POST /api/chapters/:id/narration/retime/:jobId/apply` 保留所选之前不会有任何变化（重新分段，未更改的片段保留其音频），而 `narration/synthesize { lineIds }` 只重新为那些行配音。

分散和保持用 `POST /api/chapters/:id/timing/apply` 应用（MCP `apply_timing_fix`），重写用 MCP `retime_narration`。没有修复会生成图像。

## 再利用

*Repurpose* 页面（`GET /api/projects/:projectId/repurpose?shorts=3`，MCP `suggest_repurpose`）规划一个已完成项目被切成什么，从它自己的有画面分格出发（`packages/domain/src/repurpose.ts`）：

- **Shorts**：`pickShortsSet` 将故事切成 `shorts` 个连续部分，并在每个部分内运行 `pickShorts`，因此 Shorts 从不共享镜头并展示不同的时刻（每个 30–60 秒，9:16）。
- **Trailer**（60–90 秒，16:9）和 **teaser**（15–30 秒，9:16）：在整个故事上运行 `pickShorts`。
- **Carousel**（轮播）：`pickCarousel`，10 个段落各自最强的分格（每张幻灯片权重相同）。
- **Quote images**（引言图）：`pickQuotes`，按故事的三分之一，选择其旁白或对白有最值得引用句子的分格（`bestSentence`：12–160 个字符，按 `lineDrama` 打分）。

响应包含已保存的计划（`items`，来自 `settings.repurpose`；不再存在的分格被丢弃）、新的 `suggestion` 以及每个 `candidate` 分格及其保持时长、旁白和可引用行。在审核之前不渲染任何内容：页面编辑每个条目的选择、长度、画框、引文、标题和说明，并用 `PATCH /api/projects/:projectId` 保存计划。*Write titles and captions*（`POST /api/projects/:projectId/repurpose/copy`，MCP `write_social_copy`）排队一个 `social_copy` 文本任务（`social-copy` v1，答案 `SocialCopy`），根据每个已保存条目的旁白为其写入标题和说明。

每个条目都作为导出渲染：Shorts、预告片和先导片作为 `video_shorts`，文件名中包含条目的 `label`（`…_trailer_1080p.mp4`）及其长度和画框；`carousel` 作为 1080×1080 或 1080×1350 PNG 的 ZIP（`still.aspect`），每个挑选的分格一张，围绕分格焦点从其画面裁剪（`renderPanelArt` 及其图像变换，如同竖屏视频裁剪）；`quote_image` 作为第一张分格的一张 PNG，`still.text` 位于底部，在旁白字体书写的渐变之上，项目标题在其下（`renderQuoteImage`）。导出的 `social` `{title, caption}` 与它一起提供（对于轮播在 ZIP 内），作为 `…_caption.txt`。它们的就绪检查为空：只使用挑选分格的画面。钩子行（每个 Short 编写并配音的短旁白行）尚不属于此功能。

## 部分渲染

`maxDurationMs` 只渲染影片的开头，用于在承诺长时间渲染之前检查节奏或取景。第 1 遍在运行时钟达到限制后停止追加，在越过它的镜头之后：部分渲染总是在完整镜头上结束，因此它至少运行 `maxDurationMs`，最多多一个镜头。剩余的镜头在编码任何片段之前被丢弃，音频轨道、字幕、章节标记和时长检查都只覆盖保留的内容。导出页面将其提供为“only the first … minutes”，与页面范围并列。

## 章节时间戳

第 1 遍记录每个镜头在影片时钟上的起点；渲染器将其转换为每个章节第一个镜头的起点。当影片跨越两个或更多章节时，导出会添加 `<name>.chapters.txt`，使用 YouTube 的描述格式（`packages/domain/src/video.ts` 中的 `youtubeChapters`）：每个章节一行 `m:ss`（或从一小时起 `h:mm:ss`），标题为 `Chapter <order>: <title>`，第一个固定在 `0:00`，因为 YouTube 只读取从那里开始的列表。单章节影片不会得到文件。

## YouTube 包

`youtube_package` 是一种单独的导出类型，不渲染任何内容：它压缩已存在的内容，因此也不进行任何 AI 调用。

- **发布文本**来自 `settings.youtubePackage`（标题、描述、标签、置顶评论、缩略图标题）。一个文本任务写入它（`POST /api/projects/:projectId/youtube-package`，类型 `youtube_package`，提示词 `youtubePackageV1`，答案 schema `YoutubePackage`，支持粘贴模式和服务商批次），并可在项目设置中保持可编辑。在至少有一个标题之前，导出会以不可恢复错误失败。
- **视频**是相同范围最新的*已完成* `video_pages` 或 `video_panels` 导出：同一章节，或未给出章节时的整个项目渲染。部分渲染（`maxDurationMs`）和页面选择（`pageIds`）会被跳过：包始终采用完整影片。没有这样的导出时，导出会失败并说明原因。

ZIP（用 `ZipWriter` 构建）包含 `video/`，其中有该导出的文件——MP4 逐块流式写入（在 `AssetStorage.stream` 上使用 `ZipWriter.addStream`），因此多 GB 的影片从不驻留内存——外加其 `.srt` 和 `.chapters.txt`；有已保存缩略图时，从中渲染的 `thumbnail.png`，以及随之而来的 `thumbnails/<n>-<headline>.png`，将包的每个缩略图标题合成在同一画面上（用于比较或上传到 YouTube 的 Test & compare 的变体，一次三个；它们不花费图像）；`description.txt`（附加了章节时间戳的描述）；`titles.txt`；`tags.txt`（逗号分隔）；以及非空时的 `pinned-comment.txt` 和 `thumbnail-headlines.txt`。与视频类型一样，它需要 `art` 和 `narration` 就绪区域。

## 尺寸预期

在开始渲染之前判断渲染很有用：保持时长受旁白约束，因此运行时间大致是旁白加上每个镜头 `breathMs` 的总和，`minHoldMs` 作为短镜头的下限。Kokoro 在速度 1.0 下测得约每分钟 210 词，因此约 20 词的旁白是一个约 6 秒的镜头。编码在 `veryfast` 下大致为每个并发片段一个核心，一个几百镜头的 1080p 分格剪辑影片会达到数百 MB。YouTube 包在 ZIP 内不压缩地存储视频，因此它是该影片在磁盘上的第二份副本。
