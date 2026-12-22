> 中文译本，对应英文原文 [docs/IMAGE_REFERENCES.md](../IMAGE_REFERENCES.md)。翻译可能滞后于英文原文。

# 图像参考

本系统中的身份来自已批准的规范参考图。因此每个图像请求都会附加参考图——而由于按 token 计费的服务商会对输入像素收费，附加的是一个小型缓存衍生图，绝不是规范文件。

## 每个参考图的两种形式

| | 规范参考图 | 提示词参考衍生图 |
| --- | --- | --- |
| 位置 | `assets` 行（`*_reference`、`panel_art`，……） | `asset_variants` 行（`variant = prompt_ref`） |
| 分辨率 | 完整的服务商输出或原始上传 | 适配在 `REFERENCE_MAX_WIDTH × REFERENCE_MAX_HEIGHT`（192×288）内，保持宽高比，从不放大 |
| 角色 | 事实来源、UI 预览、导出 | 仅用于请求优化 |
| 生命周期 | 保留 | 一次性：闲置 30 天后删除，按需重建 |

尺寸框按服务商而定：对输入 token 计费的服务商使用小框，按每张图像固定价格计费的服务商（Meta Muse）使用 `FLAT_RATE_REFERENCE_MAX_WIDTH × FLAT_RATE_REFERENCE_MAX_HEIGHT`（768×1152），因为在那里细节不花额外费用（`packages/services/src/assets.ts` 中的 `referenceParams()`）。项目可以在设置 → 参考衍生图尺寸（`settings.referenceMaxWidth/Height`）中覆盖该框。

衍生图使用 Sharp 生成，并且逐字节可复现，因此缓存键就是完整的配方（`referenceCacheKey`，`packages/image-utils/src/index.ts`）：

```ts
sha256(`${canonicalSha256}:${maxWidth}x${maxHeight}:${fit}:${up}:${format}:${enc}`)
// defaults: sha256("<sha>:192x288:inside:noup:webp:q85")
```

除非设置了 `REFERENCE_ALLOW_UPSCALE`，否则 `up` 为 `noup`；`enc` 为 `q<REFERENCE_QUALITY>`（PNG 则为 `lossless`）。由于键从规范素材的 SHA-256 开始，同一张图像绝不会产生两个衍生图，改变后的图像也绝不会复用旧的衍生图。它们在参考图被**批准**时创建，在每次规划任务时再次创建，并由 `asset-processing` 队列按需创建。

## 生成流程

```
character bible (text model) → image model → FULL RESOLUTION CANONICAL REFERENCE
    → UI preview / storage / export
    → Sharp → ~192×288 PROMPT DERIVATIVE → later image requests
```

参考图从不会以 192×288 *生成*——规范文件就是服务商返回的任何内容，并且从不修改。

### 服装参考图取自已批准的设计

服装参考图是重新给角色穿衣，而不是重新发明角色，因此生成它需要在该版本上有一个**已批准**（或已锁定）的主参考图，并将其作为图像 1 附加；提示词（`character-reference` v5，`fromBaseline`）告诉模型精确复现那个人物，只改变服装。没有基线时，每套服装都会漂移成不同的脸和体型，而这正是参考图要防止的事情。服装编辑器中的每套服装生成按钮在该主参考图被批准之前是禁用的，并会标记已经拥有主参考图的服装。

### 分格采用哪套服装

服装在分格上切换，就像故事中发生换装一样。在分格编辑器中，为角色选择一套服装，并选择**From this panel on**（从此分格起，一直保持到下一次更换，跨页面和章节）或**Only this panel**（仅此分格）。角色页面按阅读顺序列出每次更换。对于分格上的每个角色，`resolveOutfits`（`packages/services/src/outfits.ts`）按从强到弱取：

1. 在此分格上设置的服装（先是仅此分格，然后是从此分格起）；
2. 分格自己的服装文本所命名的服装（包含服装名称的文本，例如 “rain coat, hood up” 命名了 “Rain Coat”）；
3. 阅读顺序中位于它之前的最后一次“从此分格起”更换（章节、页面、分格）；
4. 当分格的服装文本为空时，角色的默认服装，但仅在从其默认服装所针对的外观版本绘制的分格上（或为无版本创建的默认服装）。其他版本上的分格穿该版本自己的衣橱，因此新造型不会被穿上旧造型的衣服。编辑草稿版本的衣橱会更新由它生成的默认服装，除非该服装的描述已被手动改写。

章节规划以与编辑器相同的方式切换服装。规划器会看到每个角色的服装名称，当分格的服装文本命名了一个不同于角色当时所穿服装的服装时，应用规划会在那里记录一次“从此分格起”的更换；当规划将该角色的 `outfitScope` 设为 `panel` 时，则记录一次“仅此分格”的更换（例如淋浴后的毛巾）。重新规划章节会用新规划的更换替换那些更换。

它解析到的服装为 WARDROBE 行提供名称和描述，分格的服装文本作为细节（除非该文本命名了不同的服装），并发送其已批准的参考图。既未命名任何服装、也未解析到服装的文本保持旧行为：文本本身就是衣橱。

### 地点与道具参考图的种类

每一种都是一张图像，使用在地点或道具页面上选择的种类：

| 主体 | 种类 | 绘制内容 |
| --- | --- | --- |
| 地点 | `location`（广角视图） | 该空间的一幅平视定场镜头。默认值。 |
| 地点 | `location_panorama` | 横跨整个空间的一次连续扫视，仿佛相机原地转动，使每一面墙和区域都出现一次。 |
| 地点 | `location_sheet` | 一张图像分成 2x2，每个分格朝向空间的不同侧面。 |
| 道具 | `prop`（单一视图） | 一个四分之三视图。默认值，也是只从一个侧面见过的物体的正确选择。 |
| 道具 | `prop_multi_angle` | 物体正面、侧面、背面和顶部视图排成一行。 |

分格发送主要的（带星号的）已批准参考图，无论其种类如何。当它是全景图、拼图或多角度转面图时，分格提示词（`panel-generation` v15）会说明：用它确定东西的位置和外观，只绘制分格所需的那一个视图，绝不绘制拼图的分割布局或全景图的弯曲。

**地点状态。** 一个地方可以随故事时间拥有状态（“火灾之后”“被雪封住”“夜晚”），每个状态都有与设计不同之处、与会话时间和天气匹配的词语，和/或一个章节范围（世界 → 地点 → *States over story time*；`location_states`）。场景显示它手动选择的状态（`scenes.location_state_id`），否则显示词语匹配其时间或天气的状态，再否则显示章节包含它的状态（起始最晚者胜出；`pickLocationState`）。状态可以有自己的参考图（`reference_assets.location_state_id`），从带有 `locationStateId` 的地点版本生成，并从该地方的已批准设计绘制，以便保持可识别（`location-reference` v6）；此类场景中的分格会代替设计的参考图发送它，提示词会说明该地方现在的样子。设计自己的参考图从不包含状态。

**生成所有地点 / 道具**（Generate all locations / props），以及演员页面上的**生成所有角色参考图**（Generate all character references），会为项目中的每个地点、道具或角色绘制一张参考图，使用你选择的种类（`location`、`prop` 或 `character` 的 `scope.references`，外加 `POST /api/projects/:projectId/generations/bulk` 上的 `scope.referenceKind`；角色的种类为 `full_body`（默认）、`portrait`、`multi_angle` 或 `expression_sheet`）。它会经历与批量分格相同的估算 → 确认 → 可选服务商批次步骤。估算会说明有多少个已经拥有每种种类（`existing`），而“仅缺失”意味着缺少正在绘制的种类，因此有广角视图的地点仍能获得它的第一张拼图。每张参考图都按条目的当前版本绘制，作为草稿，像任何其他参考图一样等待批准。

**仅主参考图策略。** 设置 `settings.referencePolicy = "main"`（项目设置 → 制作 → *References to generate in bulk*）后，这些批量运行会跳过角色为 `minor` 的角色，以及当前版本出现在少于两个分格中的地点和道具；它们的提示词文本会改为描述它们。估算会将它们计为跳过（`skippedReasons.minor`）。计数来自已规划的分格，因此在尚未规划任何内容时（例如生产运行在规划之前绘制参考图），每个地点和道具都会被绘制。该策略只影响批量运行（包括生产运行的参考图步骤）；在各自页面上生成的参考图总会绘制。

### 将角色、地点或道具移入回收站

将其中一个移入回收站会连同它的参考图一起移入，恢复它会精确恢复那些图像，而不是之前单独删除的图像。当它在回收站中时，其图像会以变暗形式显示，并带有一个恢复按钮。

### 分格从哪个版本绘制

分格固定自己的 `characterVersionIds`，并从 `approvedReference(...)` 获取身份，它只接受 `approved` 或 `locked` 参考图——**草稿的参考图从不用于身份**。新分格固定角色的*当前*版本，因此：

- 新版本在创建时**不会**成为当前版本（`makeCurrent` 仅适用于还没有任何版本的角色，即其第一个版本）；
- 草稿根本无法设为当前版本——否则会使新分格在生成时没有参考图；
- **批准**（或锁定）版本才是将其提升为当前版本的操作。

## 分格请求附加什么

`GenerationPlanner.previewPanel/enqueuePanel`（`packages/services/src/planner.ts`）最多填充 `MAX_REFERENCES = 8` 个槽位，按此顺序：

1. **出现在分格中**的角色的已批准规范参考图——主要参考图优先，然后按种类偏好 `portrait → full_body → multi_angle → uploaded → outfit → expression_sheet`。
2. 角色在该分格上所穿服装的已批准服装参考图（见下文），紧接在该角色的身份参考图之后（随后提示词会说只复制服装，而不是脸）。
3. 分格地点版本的已批准地点参考图。
4. 分格道具的已批准道具参考图。
5. 已批准的项目风格参考图。
6. 分格的**布局引导图**（layout guide），当它有时（角色 `layout_guide`，见下文）。它总是保留一个槽位：当主体参考图会填满全部八个时，其最后一个让位，而引导图绝不会。
7. **最后**，同一场景中的前一个分格，标记为 `previous panel (continuity only)`。

### 布局引导图（姿势与草图）

一个分格可以携带一张粗略草图、火柴人姿势或构图缩略图（`panels.guide`：`{ assetId, strength }`）。用 `POST /api/panels/:id/guide` 上传一张（multipart `file`，可选 `strength=loose|strict`；作为经过校验并重新编码的 `source_image` 存储），或在分格检查器中绘制（钢笔、直线、橡皮擦、可摆姿势的火柴人，下方淡淡显示分格画面以供描摹；绘图通过同一路由保存）。带 `guide` 的 `PATCH /api/panels/:id` 可将其指向项目中的任何其他图像、更改强度，或移除它（`null`）。

引导图排在所有身份、地点、道具和风格参考图之后，因此它绝不优先于它们（身份来自角色参考图），并且在始终最后的上一分格之前。

它是唯一**不**作为小衍生图发送的参考图：它获得自己的缓存变体，一张适配在 1024 px 内的无损 PNG（`planner.ts` 中的 `GUIDE_REFERENCE`；从不放大）。姿势存在于细线条中，而在通常的 192 px 框里，一个双手叉腰的火柴人会缩成 806 字节的一团，被文字构图在竞争中压过；而草图以 PNG 压缩本来也只有几 kB。批量请求读取相同的已记录输入，因此以相同尺寸发送它。

提示词两次说明它是什么。紧接目标行之后，一个 `POSE / LAYOUT` 部分指向草图：在 `strict` 模式下，它说复制每个人物的姿势、位置和取景，并且当文字构图、动作或故事节拍在这些方面与它不一致时，草图胜出（身份、服装和外观仍来自参考图和描述）；在 `loose` 模式下，它只说从草图开始，描述可以调整。随后参考图列表会重复它（“Reference image N is a rough layout/pose sketch: …”），并附上忽略其绘画风格、线条质量和其中任何文字的指示。

**描述姿势**（`POST /api/panels/:id/guide/describe`，或通过 MCP 使用带 `action: "describe_guide"` 的 `run_panel_check`）在引导图上运行一个带有 `pose` 方面的 `image_describe` 任务：视觉模型写一句关于姿势、位置和取景的简单句子（`description.pose.summary`）。它是一个普通的排队文本任务（生成列表会列出它，它会计价并受预算门槛约束，粘贴模式也可用）；检查器会显示该句子以供审核，并且只有用户确认时才将其写入引导图的**姿势文本**，可追加或替换。姿势文本也可以直接输入（引导图下方的 *Pose, in words*，通过 `PATCH /api/panels/:id` 或 `update_panel` 设置 `guide.pose`）；分格提示词会将它放在草图旁边的 `POSE / LAYOUT` 中，因此它会像严格草图一样优先于文字构图。生成和每次重新生成都会发送它；蒙版编辑不会（它们保留现有构图）。使用提示词覆盖时图像仍会附加，但只有覆盖自身的文本会描述它。每个受支持的图像服务商都接受参考图，因此没有服务商会忽略它。复制分格或项目会保留它，交换格式的导出和导入也会携带它。

草稿参考图从不用于身份。没有已批准参考图的角色会回退到其规范文本描述，因此分格始终可以生成。

封面或视频缩略图会附加为其挑选的角色的已批准参考图（其当前版本），然后是项目风格参考图。

任务会在 `generation_inputs` 中记录每个输入：角色、规范素材 id、变体 id、实际发送的宽度和高度、规范尺寸、最大框、fit、格式和字节大小。提示词检查器（Prompt Inspector）读取这些行，以显示“以小型衍生图 W×H 发送”与“全分辨率”的对比。

## 蒙版编辑

`FULL RESOLUTION CURRENT PANEL (image 1) + FULL RESOLUTION MASK + SMALL AUXILIARY DERIVATIVES`。

浏览器以画面的自然尺寸绘制蒙版。`toEditMask()`（`packages/image-utils`）将其调整到恰好目标尺寸并转换为 OpenAI 的约定——允许编辑处完全透明，其他地方不透明——将任何 alpha > 16 且 `r+g+b > 96` 的像素视为已绘制。编辑会生成一个新素材，其 `parent_asset_id` 是被编辑的素材；不会覆盖任何内容。

没有蒙版参数的服务商（Gemini、Meta）在 `packages/ai-image` 中处理：发送全分辨率目标，然后将蒙版作为附加的指示图像发送；参见 `docs/AI_PIPELINE.md`。

## 实验

全局（`REFERENCE_MAX_*`）或按项目更改框。`GET /api/usage` 返回 `referenceExperiments`：已完成的 `panel_generation` 任务按其输入上记录的 `maxWidth×maxHeight` 分组，包含每组的平均图像输入 token、平均费用和平均延迟，以及重新生成率和批准率。应用代码从不为某个尺寸假定 token 费用——它会记录服务商报告的用量，并让仪表盘进行比较。

## 测试

`packages/image-utils/src/image-utils.test.ts`：对于 160×80 的框，1600×800 → 160×80，800×1600 → 40×80，关闭放大时 100×50 保持 100×50，有效的 WebP 输出，确定性的缓存键和逐字节一致的输出，规范缓冲区未被改动，编辑蒙版的透明度，以及从输出菜单中选择最接近的尺寸。集成流程断言分格请求携带在配置上限内的衍生图，而编辑目标和蒙版使用全分辨率。
