> 中文译本，对应英文原文 [docs/WITHOUT_API_KEYS.md](../WITHOUT_API_KEYS.md)。翻译可能滞后于英文原文。

# 在没有任何 API 密钥的情况下运行

整条流水线都可以手动驱动。每个文本步骤都会编译其提示词、暂停，并等待你从已经在用的任意聊天中粘贴答案；每个分格和参考图都接受你上传的图像；旁白在本地合成。此模式下不会联系任何服务商，也不会产生任何费用。

| 步骤 | 有密钥 | 没有密钥 |
| --- | --- | --- |
| 故事分析、改写、规划、分格提示词、旁白文本、一致性检查、描述、YouTube 包文本、故事圣经提取、连续性检查、专家输出操作 | 服务商作答 | **你粘贴答案** |
| 分格画面、参考图 | 服务商绘制 | **你上传图像** |
| 封面、视频缩略图、蒙版编辑 | 服务商绘制 | 没有图像密钥时不可用 |
| 旁白音频 | TTS 密钥，或本地 Kokoro | 本地 Kokoro，不变 |

## 使用 Claude 或 ChatGPT 订阅

介于密钥与手动粘贴之间：文本运行（包括视觉检查）可以通过 Claude Code 或 Codex 智能体 SDK 进行，并使用订阅而非 API 密钥。用量行会记录 token 和 $0，因为该套餐每次调用不收费；套餐自身的 5 小时和每周限制仍然适用，达到限制的运行会以 `quota` 失败。

- **Claude 订阅（Claude Code）：** 在任意登录了 Pro 或 Max 套餐的机器上运行 `claude setup-token`，将它打印出的 `sk-ant-oat…` 令牌粘贴到账户 → AI 服务商。它会像任何密钥一样加密存储，只有其所有者可以使用。
- **ChatGPT 订阅（Codex）：** Codex 没有可粘贴的令牌，因此这里使用服务器自己的登录，且只有管理员可以添加。将服务器登录一次（设备码，在浏览器中完成）：
  `docker compose exec -it worker bun run codex:login`。它落在 `agent-login` 卷中，由 `api` 和 `worker` 共享，与任何人的个人 `~/.codex` 分离。不要复制个人的 `auth.json` 进去：两份副本会刷新同一个令牌，其中一份会被登出。

智能体只作答，不做别的：没有工具、没有 shell、没有 MCP 服务器、没有设置或插件、工作目录为空，也没有服务器的任何环境变量。故事文本是不可信的，而一个能执行命令的智能体可能被诱导打印服务器的机密。Codex 每次运行的会话记录会在结束时删除。

每个都会运行一个捆绑的 CLI，默认不包含在应用镜像中。在 `.env` 中打开你需要的那个并重新构建（`docker compose build migrate api worker`）：Claude 订阅用 `WITH_CLAUDE_CODE=true`（+约 550 MB），Codex 用 `WITH_CODEX_CLI=true`（+约 610 MB）。缺少 CLI 的服务商会从服务商列表中隐藏。“Sign in with ChatGPT”不需要 CLI，始终可用。

## 理念

粘贴的答案不是二等输入。它会经过与服务商回复相同的漏斗：`runStructured` 提取 JSON，用相同的 Zod schema 校验它，相同的 applier 写入相同的行。唯一被替换的是*文本来自哪里*——被替换的是服务商，而不是处理器。这与 [provider batches](AI_PIPELINE.md#provider-batches-half-price-up-to-24h) 用来让任务暂停最长 24 小时、之后再重放答案的机制相同。

值得事先了解的结果：

- 不符合 schema 的答案会**以准确的校验错误被拒绝**，任务会等待另一个答案。永远不会应用任何部分内容。
- 不会发起 JSON 修复调用——修复存在的意义是再次询问模型，而这里没有模型可问。你反而会得到错误，而这正是修复答案所需的东西。
- 不会产生费用，因为没有发送任何东西。用量行会以零 token 和零费用写入。

## 在应用中

1. 打开模型选择器（任意生成按钮旁的芯片），选择 **Paste it yourself — no key needed** 作为文本服务商。它按浏览器记忆，所以你只需选择一次。
2. 照常运行操作——分析故事、规划章节、准备页面提示词等等。
3. 一个 toast 会提示任务正在等待你的答案，并带有 **Open it in Generation →**。（它也会作为**等待输入**（awaiting input）出现在生成队列中，队列摘要会统计有多少个在等待。）
4. 复制**编译后的提示词**（Compiled prompt）——它与发送给服务商的内容完全一致，包括答案必须满足的 schema——然后粘贴到任意聊天中。
5. 将回复粘贴到**Waiting for your answer**，或将其作为 `.json`/`.txt` 文件上传，然后提交。

不确定回复应该是什么样子？在同一张卡片上打开 **What should the answer look like?** 它会展示*那个确切问题*的一个有效答案——由任务自己的提示词构建，因此其形状适用于大纲、场景、旁白或所询问的任何内容，并且测试套件会检查它通过校验。其内容是占位符：用它查看形状，或用来对照你聊天的回复，而不是把它当作答案。

如果答案未通过校验，任务会回到*等待输入*，并在输入框上方显示原因，屏幕上的提示词就是该答案所对应的那个。修正后再次粘贴；尝试次数没有限制，被拒绝的答案也不产生费用。

**有些操作会询问不止一个问题。** 规划章节会先要求大纲，然后要求每个场景的页面，所以任务会为每个问题暂停一次，面板会显示你正处在哪个问题。你给出的每个答案都会被保留并按顺序重放，因此被拒绝的答案只损失它自己——绝不会影响之前的答案。

**有些问题关于图像**——描述参考图、检查分格。复制的提示词只是文本，所以面板会在提示词下方列出图像以供下载，提示词会标记它应放在哪里（`[attach image 1: asset …]`）。将其连同提示词一起附加到你的聊天中；没有图像就回答图像问题只是猜测。

通过 MCP 连接的 AI 智能体可以为你完成粘贴：它读取相同的提示词和答案格式（包括问题所涉及的图像）并逐题提交答案。参见 [MCP](MCP.md#asynchronous-jobs-and-manual-paste-mode)。

暂停的任务可以在同一页面取消。重试它会开始一次新的运行：给已取消任务的答案不会被带入。

## 通过 API

```bash
# 1. Start any text operation with manual: true — no credential is named, and none is needed.
curl -sX POST "$API/api/story-revisions/$REVISION_ID/analyze" \
  -H 'content-type: application/json' -b cookies -H "x-csrf-token: $CSRF" \
  -d '{"ai": {"manual": true}}'
# => 202 {"job": {"id": "…"}}

# 2. Once it is parked, fetch the prompt (status becomes awaiting_input within a second or two).
curl -s "$API/api/generations/$JOB_ID/manual" -b cookies
# => {"status":"awaiting_input","awaitingAnswer":true,"prompt":"### system\n…","lastError":null,
#     "attachments":[],"answered":0,"example":"{\n  \"title\": …"}

# 3. Send the answer back — as JSON, or as a file.
curl -sX POST "$API/api/generations/$JOB_ID/manual" \
  -H 'content-type: application/json' -b cookies -H "x-csrf-token: $CSRF" \
  -d "$(jq -Rs '{text: .}' < answer.json)"
curl -sX POST "$API/api/generations/$JOB_ID/manual" -b cookies -H "x-csrf-token: $CSRF" -F file=@answer.json
# => 202 {"accepted": true}
```

随后任务会自行运行至完成，下游的一切——审核、应用、事件——都照常运行。轮询 `GET /api/generations/:id` 获取 `completed`，或若答案被拒绝则再次获取 `awaiting_input` 并带有 `failureReason`。

`GET /api/generations/:id/manual` 对于指定了服务商的任务返回 `409`：没有可手动回答的提示词，因为该任务会得到自己的提示词。

## 答案应是什么样子

**[ANSWER_FORMATS](ANSWER_FORMATS.md) 是完整参考**：应用可能要求的每一个答案，以 TypeScript 接口呈现，每个字段都有解释、精确类型、标记为可选或必填，并给出示例值——外加每个答案的完整示例。任务页面会为你面前的问题显示相同的接口。

简而言之：提示词要求什么就是什么。提示词总是以 schema 结尾，所以给聊天的可靠指令就是简单的*“answer with JSON matching this schema”*——这正是提示词已经说过的。围栏和周围的散文是可以容忍的：提取器会在放弃之前从代码围栏、尾随逗号和截断的响应中恢复 JSON。

一个 `StoryAnalysis` 答案，缩减为一个角色、一个地点和一个章节（真实内容会按故事需要包含任意多个）：

```json
{
  "title": "The Lamp at Vell",
  "summary": "Ines repairs lighthouses nobody visits, and one of them has started turning itself.",
  "genre": "drama",
  "subgenre": "urban",
  "tone": "moody, tense",
  "themes": ["identity", "courage"],
  "setting": "A cold coastline of failing lighthouses",
  "period": "contemporary",
  "pacing": "measured build to a tense ending",
  "visualMotifs": ["light and shadow"],
  "protagonistKey": "ines",
  "characters": [
    {
      "key": "ines",
      "name": "Ines",
      "aliases": ["the engineer"],
      "role": "protagonist",
      "bible": {
        "genderPresentation": "female",
        "ageRange": "late thirties",
        "height": "average height",
        "build": "wiry",
        "faceShape": "oval",
        "skinTone": "light olive",
        "eyes": "dark brown narrow eyes",
        "eyebrows": "straight, defined",
        "nose": "straight",
        "mouth": "thin lips",
        "hair": "black shoulder-length messy hair",
        "facialHair": "",
        "distinctiveFeatures": ["burn scar across the right palm"],
        "wardrobe": "navy work overalls, sleeves rolled",
        "accessories": [],
        "weapons": [],
        "props": [],
        "personality": "reserved, determined",
        "visualMannerisms": "keeps hands in pockets",
        "defaultExpression": "calm",
        "immutableTraits": ["black hair", "dark brown eyes"],
        "outfitVariants": [],
        "summary": "Ines, a lighthouse engineer."
      }
    }
  ],
  "relationships": [],
  "locations": [
    {
      "key": "vell",
      "name": "Vell Light",
      "description": {
        "kind": "lighthouse",
        "architecture": "squat stone tower on a shale headland",
        "layout": "spiral stair to a single lamp room",
        "palette": "muted blues and greys",
        "lighting": "soft overcast daylight",
        "atmosphere": "quiet",
        "keyFeatures": ["salt-pitted railing", "brass lamp housing"],
        "immutableTraits": ["shale headland"],
        "summary": "The lighthouse at Vell, kept by one man and visited by nobody."
      }
    }
  ],
  "props": [],
  "chapters": [
    {
      "order": 1,
      "title": "The Lamp Turns",
      "summary": "Ines stays awake to see whether the lamp really turns by itself.",
      "beats": ["Ines arrives at Vell", "The keeper explains", "At three the lamp turns"]
    }
  ]
}
```

其他每个操作都以相同方式使用自己的 schema：`ChapterOutline` 然后是每个场景一个 `ScenePages`、`PanelPromptDraft`、`NarrationDraft`、`StoryRewrite`、`PanelCheck`、`ImageDescription`、`YoutubePackage`、`BibleExtraction`、`ContinuityReport`。你永远不必凭记忆写一个——你复制的提示词里就有。

## 画面

`POST /api/panels/:id/artwork/upload`（multipart `file`），或分格编辑器版本标签页中的 **Upload artwork**。它会填充生成本应填充的同一个槽位，出现在普通的版本历史中，并且可以像任何生成的版本一样被取代或还原。参见 [AI pipeline → Bring your own artwork](AI_PIPELINE.md#bring-your-own-artwork)。

## 生产运行

[production run](AI_PIPELINE.md#production-runs) 像任何其他操作一样从其选择器获取文本选择，所以在选择 *Paste it yourself* 时，它启动的每个文本步骤（分析、规划、分格提示词、旁白、YouTube 文本）都会照常暂停，运行会等待该步骤，直到每个任务都得到回答。它不会改变的事情：

- **批量策略不适用于粘贴的答案。** 粘贴的答案无法在服务商批次中等待，所以在 *Paste it yourself* 下，无论项目的批量策略如何，运行都不会请求任何批次。
- **图像仍然需要密钥。** 没有图像密钥时，参考图和画面步骤会被拒绝并记录（可自行上传画面），除非项目已有缩略图，否则视频缩略图步骤会使运行失败。

## 限制

- **仅限文本。** 图像不能作为文本粘贴回来；请将它上传到分格。
- **一次一个问题。** 一个任务显示一个提示词，每轮接受一个答案。逐场景规划的章节是一连串粘贴——一个大纲一次，每个场景一次——而不是单次。
- **提示词就是它本身。** 在粘贴到聊天之前编辑提示词是可以的，但答案仍会按任务期望的 schema 校验。
