/**
 * Bilingual server messages: the English strings the API, worker, mail, MCP and CLI send, and their Chinese
 * counterparts. The English text stays the stored/on-the-wire form (job rows, logs, audit); this module is the one
 * place that turns it into what a Chinese UI or client shows. Unknown text falls back to the original, never throws.
 */

export type ServerLang = "en" | "zh";

export function normalizeServerLang(value: string | null | undefined): ServerLang {
  if (typeof value !== "string") return "en";
  const v = value.trim().toLowerCase();
  if (v === "zh" || v.startsWith("zh-") || v.startsWith("zh_")) return "zh";
  return "en";
}

/** The message catalogue: English source text → Chinese. */
const ZH: Record<string, string> = {
  // Authentication and access
  "Please sign in": "请先登录",
  "You do not have permission to do that": "你没有权限执行此操作",
  "Security token missing or invalid. Reload the page and try again.": "安全令牌缺失或无效。请刷新页面后重试。",
  "Too many failed attempts. Please wait and try again later.": "失败次数过多。请稍后再试。",
  "Too many requests. Please slow down.": "请求过多。请放慢速度。",
  "Too many open event streams. Close a tab and try again.": "打开的事件流过多。请关闭一个标签页后重试。",
  "Too many chats are streaming. Close a tab and try again.": "同时进行的对话过多。请关闭一个标签页后重试。",
  "Too many MCP requests from this connection. Please slow down.": "此连接的 MCP 请求过多。请放慢速度。",

  // Generic request handling
  "Invalid input": "输入无效",
  "Request body must be valid JSON": "请求体必须是有效的 JSON",
  "Nothing to update: name at least one field": "没有可更新的内容：请至少指定一个字段",
  "Something went wrong. Please try again.": "出了点问题，请重试。",
  "Bearer token required": "需要 Bearer 令牌",
  "Execution was interrupted before its outcome was recorded; it may or may not have taken effect.":
    "执行在记录结果前被中断；该操作可能已生效，也可能没有。",
  "If an account exists, a reset link has been sent.": "如果该账户存在，重置链接已发送。",
  "This connection attempt expired; try again.": "此连接请求已过期，请重试。",

  // Domain entities
  "Resource not found": "未找到资源",
  "Route not found": "未找到路由",
  "Chapter not found": "未找到章节",
  "Chapter no longer exists": "章节已不存在",
  "Panel not found": "未找到分镜",
  "Panel no longer exists": "分镜已不存在",
  "Page not found": "未找到页面",
  "Page no longer exists": "页面已不存在",
  "Project not found": "未找到项目",
  "Project no longer exists": "项目已不存在",
  "Story revision no longer exists": "故事修订已不存在",
  "Artwork not found": "未找到画面",
  "Artwork no longer exists": "画面已不存在",
  "Character version not found": "未找到角色版本",
  "Location version not found": "未找到地点版本",
  "Location state not found": "未找到地点状态",
  "Prop version not found": "未找到道具版本",
  "Project style not found": "未找到项目风格",
  "Mask not found": "未找到蒙版",
  "Snapshot not found": "未找到快照",
  "Template not found": "未找到模板",
  "Version not found": "未找到版本",
  "Expert not found": "未找到专家",
  "Chat not found": "未找到对话",
  "Message not found": "未找到消息",
  "Image not found": "未找到图片",
  "Attachment not found": "未找到附件",
  "Finding not found": "未找到检查项",
  "Extraction not found": "未找到提取结果",
  "Narration fix not found": "未找到旁白修正",
  "Outfit not found": "未找到服装",
  "Segment was deleted": "片段已删除",
  "Channel profile not found": "未找到频道配置",
  "Not found": "未找到",
  "Job not found": "未找到任务",
  "Batch not found": "未找到批次",
  "Thumbnail not found": "未找到缩略图",
  "Approval request not found": "未找到审批请求",
  "Credential not found": "未找到密钥",
  "Narration segment not found": "未找到旁白片段",
  "Board item not found": "未找到参考板条目",
  "Reference not found": "未找到参考图",
  "Connection not found": "未找到连接",
  "Rule not found": "未找到规则",
  "Sign-in not found": "未找到登录记录",
  "Production run not found": "未找到制作运行",
  "Bubble not found": "未找到对话气泡",
  "Clip not found": "未找到片段",
  "Export not found": "未找到导出",
  "Outfit change not found": "未找到服装变化",
  "Character not found": "未找到角色",
  "Invite not found": "未找到邀请",
  "User not found": "未找到用户",
  "Invalid username/email or password": "用户名/邮箱或密码不正确",
  "Invalid invite token": "邀请链接无效",
  "Invalid API key": "API 密钥无效",

  // Budgets, plans and snapshots
  "Panel has no artwork to edit": "该分镜没有可编辑的画面",
  "Add a chapter before saving a production snapshot": "保存制作快照前请先添加章节",
  "Another member started this run; only they can continue it.": "另一位成员发起了此运行；只有他们可以继续。",
  "Approved or locked chapter content cannot be replaced": "已批准或锁定的章节内容不能被替换",
  "Approved or locked content cannot be replaced by a snapshot": "已批准或锁定的内容不能被快照替换",
  "Cancelled before start": "开始前已取消",
  "Cancelled while waiting in a batch": "在批次中等待时已取消",
  "Cannot generate references for a superseded version": "无法为已被取代的版本生成参考图",
  "Invalid data for this action": "此操作的数据无效",
  "That image could not be read — it looks truncated or corrupt": "无法读取该图像——它看起来已截断或损坏",
  "That outfit belongs to another character": "该服装属于其他角色",
  "That state belongs to another location": "该状态属于其他地点",
  "This snapshot format is not supported": "不支持此快照格式",
  "No jobs reference this batch": "没有任务引用此批次",
  "The batch this panel was waiting in could not be submitted. Retry it.": "此分镜等待的批次无法提交，请重试。",
  "Only MP3, WAV, OGG, FLAC and M4A audio is allowed": "仅允许 MP3、WAV、OGG、FLAC 和 M4A 音频",
  "Only PNG, JPEG and WebP images are allowed": "仅允许 PNG、JPEG 和 WebP 图像",
  "The dev mailbox is restricted to administrators.": "开发邮箱仅限管理员使用。",
  "You already have an import in progress.": "已有一个导入正在进行中。",

  // Worker jobs
  "Narration synthesis is disabled": "旁白合成已禁用",
  "Narration synthesis is disabled (TTS_ENABLED=false)": "旁白合成已禁用（TTS_ENABLED=false）",
  "The worker stopped while processing this job. Retry it.": "Worker 在处理此任务时停止，请重试。",
  "Worker stopped during synthesis": "Worker 在合成期间停止",
  "Worker stopped during export": "Worker 在导出期间停止",
  "The reply was interrupted. Retry it.": "回复被中断，请重试。",
  "The reply was cancelled. Retry it.": "回复已取消，请重试。",
  "The user who published this no longer exists": "发布此内容的用户已不存在",
  "The video was deleted. Render it again, then publish.": "视频已删除。请重新渲染后再发布。",
  "The chapter has no narration to check": "该章节没有可检查的旁白",
  "None of the chosen findings is still open on this chapter": "所选检查项在此章节上已不再开放",
  "The flagged lines no longer exist": "被标记的台词已不存在",
  "No voiced narration to check: voice the chapters first": "没有已配音的旁白可检查：请先为章节配音",
  "The audio file of this line can't be read (missing or damaged): re-voice the line.":
    "此行的音频文件无法读取（缺失或损坏）：请重新配音该行。",
  "No pages to export": "没有可导出的页面",
  "The project has no chapters yet": "项目还没有章节",
  "Page has no panels": "页面没有分镜",
  "This action needs a chat about a project": "此操作需要针对某个项目的对话",
  "Unknown agent phase": "未知的代理阶段",
  "Speech recognition is not set up on this server (WHISPER_URL is empty)":
    "此服务器未配置语音识别（WHISPER_URL 为空）",
  "Speech recognition stopped before the end of the recording": "语音识别在录音结束前停止",
  "The uploaded recording is gone; upload it again": "上传的录音已不存在，请重新上传",
  "There is no narration text to match the recording to": "没有可用于匹配录音的旁白文本",
  "Something went wrong running this step.": "运行此步骤时出了问题。",
  "The in-app agent's access was turned off.": "应用内代理的访问权限已被关闭。",

  // Experts
  "The expert is still answering the last message": "专家仍在回答上一条消息",
  "The expert is still answering": "专家仍在回答",
  "Write a message or attach an image": "请写一条消息或附加图片",
  "There is no reply to write again": "没有可重新撰写的回复",
  "This reply is not waiting for an answer": "此回复未在等待回答",
  "Only a finished reply from the expert can be turned into something": "只有已完成的专家回复才能转化为其他内容",
  "This chat is not about a project. Choose the project it is about first.": "此对话未关联项目。请先选择它对应的项目。",
  "This extraction belongs to no project": "此提取结果不属于任何项目",

  // Projects and prompts
  "Unknown preset or template": "未知的预设或模板",
  "Move the project to trash before deleting it permanently": "永久删除前请先将项目移到回收站",
  "None of these findings can be fixed by rewriting lines (silences and pace need lines added)":
    "这些检查项无法通过重写台词修复（静音和节奏需要添加台词）",
  "Pick up to 3 panels to preview": "请选择最多 3 个分镜进行预览",
  "A panel is not in this project": "有一个分镜不属于此项目",
  "Chapter timestamps need at least three chapters of 10 s or more, the first at 0:00.":
    "章节时间戳需要至少三个时长 10 秒以上的章节，且第一个从 0:00 开始。",
  "Set a number of days, a size, or both": "请设置天数、大小，或两者都设置",
  Untitled: "未命名",
};

/** Messages with a variable part, `{what}` standing for the English noun the code passed in. */
const WHAT_ZH: Record<string, string> = {
  Resource: "资源",
  Route: "路由",
  Chapter: "章节",
  Panel: "分镜",
  Page: "页面",
  Project: "项目",
  Artwork: "画面",
  Character: "角色",
  Location: "地点",
  Prop: "道具",
  Snapshot: "快照",
  Template: "模板",
  Version: "版本",
  Expert: "专家",
  Chat: "对话",
  Message: "消息",
  Image: "图片",
  Attachment: "附件",
  Finding: "检查项",
  Extraction: "提取结果",
  "Narration fix": "旁白修正",
  "Channel profile": "频道配置",
  Outfit: "服装",
  Segment: "片段",
};

/** Nouns that appear in `X not found` and `Invalid X`, with their Chinese form. */
const NOUN_ZH: Record<string, string> = {
  ...WHAT_ZH,
  Job: "任务",
  Batch: "批次",
  Thumbnail: "缩略图",
  "Approval request": "审批请求",
  Credential: "密钥",
  "Narration segment": "旁白片段",
  "Board item": "参考板条目",
  Reference: "参考图",
  Connection: "连接",
  Rule: "规则",
  "Sign-in": "登录记录",
  "Production run": "制作运行",
  Bubble: "对话气泡",
  Clip: "片段",
  Export: "导出",
  "Outfit change": "服装变化",
  Character: "角色",
  Invite: "邀请",
  User: "用户",
  Model: "模型",
  "API key": "API 密钥",
  "invite token": "邀请链接",
  "username/email or password": "用户名/邮箱或密码",
};

/** The Chinese noun for `what`, keeping an unknown noun in English. */
function whatZh(what: string): string {
  return NOUN_ZH[what] ?? what;
}

/**
 * The Chinese form of a server message, or the English text unchanged when it is unknown. Exact matches win over
 * the `X not found` pattern, so a message that has its own wording keeps it.
 */
export function localizeServerMessage(message: string, lang: ServerLang): string {
  if (lang !== "zh") return message;
  const text = message.trim();
  const exact = ZH[text];
  if (exact) return exact;
  // Only a noun this catalogue knows becomes Chinese: an unknown one would otherwise mix languages ("未找到Job")
  // or read as a claim ("username/email or password无效"), so the English sentence stands as it is.
  const notFound = text.match(/^(.+) not found$/);
  if (notFound) return NOUN_ZH[notFound[1]!] ? `未找到${NOUN_ZH[notFound[1]!]}` : message;
  const invalid = text.match(/^Invalid (.+)$/);
  if (invalid) return NOUN_ZH[invalid[1]!] ? `${NOUN_ZH[invalid[1]!]}无效` : message;
  return message;
}

/** Common Zod issue messages, with their Chinese counterparts. */
const ISSUE_ZH: Record<string, string> = {
  Required: "必填",
  "Invalid input": "输入无效",
  "Invalid input: expected string, received undefined": "输入无效：应为 string，实际为 undefined",
  "Invalid input: expected number, received string": "输入无效：应为 number，实际为 string",
  "Invalid input: expected number, received undefined": "输入无效：应为 number，实际为 undefined",
  "Invalid input: expected number, received nan": "输入无效：应为 number，实际为 nan",
  "Invalid input: expected boolean, received string": "输入无效：应为 boolean，实际为 string",
  "Invalid input: expected object, received string": "输入无效：应为 object，实际为 string",
  "Invalid input: expected object, received undefined": "输入无效：应为 object，实际为 undefined",
  "Invalid input: expected array, received undefined": "输入无效：应为 array，实际为 undefined",
  "Invalid UUID": "UUID 无效",
  "Invalid email": "邮箱格式无效",
  "Invalid url": "URL 格式无效",
  "Invalid date": "日期无效",
  "Too small": "值太小",
  "Too big": "值太大",
};

/** A Zod issue message in Chinese (the schema's own messages stay English when unknown). */
export function localizeIssue(message: string, lang: ServerLang): string {
  if (lang !== "zh") return message;
  const exact = ISSUE_ZH[message];
  if (exact) return exact;
  const expected = message.match(/^Invalid input: expected (\w+), received (\w+)$/);
  if (expected) return `输入无效：应为 ${expected[1]}，实际为 ${expected[2]}`;
  const legacy = message.match(/^Expected (\w+), received (\w+)$/);
  if (legacy) return `应为 ${legacy[1]}，实际为 ${legacy[2]}`;
  const startsWith = message.match(/^String must contain at least (\d+) character/);
  if (startsWith) return `至少需要 ${startsWith[1]} 个字符`;
  if (/^Invalid datetime$/.test(message)) return "日期时间无效";
  return message;
}

/** The language of a request from its explicit header or `Accept-Language`, preferring the explicit one. */
export function serverLangFromHeaders(headers: { get(name: string): string | null }): ServerLang {
  const explicit = headers.get("x-om-lang");
  if (explicit) return normalizeServerLang(explicit);
  const accept = headers.get("accept-language");
  if (!accept) return "en";
  for (const part of accept.split(",")) {
    const lang = normalizeServerLang(part.split(";")[0]);
    if (lang === "zh") return "zh";
    if (lang === "en") return "en";
  }
  return "en";
}
