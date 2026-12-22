import { EXPERT_PROMPTS } from "./expert-prompts.ts";
import {
  type ChatMessage,
  DATA_RULE,
  DATA_RULE_ZH,
  defineTextTemplate,
  templateHeader,
  untrusted,
} from "./text-templates.ts";

/**
 * A built-in expert: a system prompt with a name, for brainstorming and developing a series outside any chapter.
 * `image` is what a reply's picture is for, when it has one: the chat offers "generate image" on by default when set,
 * at that aspect ratio.
 */
export type BuiltinExpert = {
  key: string;
  name: string;
  description: string;
  systemPrompt: string;
  starters: string[];
  image?: { byDefault: boolean; aspectRatio: number };
};

export const BUILTIN_EXPERTS: BuiltinExpert[] = [
  {
    key: "topic-scout",
    name: "选题侦察员",
    description: "寻找强钩子的故事创意与设定，并说明它们面向谁。",
    ...EXPERT_PROMPTS["topic-scout"]!,
  },
  {
    key: "title-doctor",
    name: "标题医生",
    description: "为系列、章节和视频起标题：引人好奇、清晰，并且一眼就能读完。",
    ...EXPERT_PROMPTS["title-doctor"]!,
  },
  {
    key: "thumbnail-designer",
    name: "缩略图设计师",
    description: "设计视频缩略图，并撰写绘制它的图像提示词。",
    ...EXPERT_PROMPTS["thumbnail-designer"]!,
    image: { byDefault: true, aspectRatio: 16 / 9 },
  },
  {
    key: "story-developer",
    name: "故事开发",
    description: "把设定发展成篇章、冲突和章节大纲，并找出其中的漏洞。",
    ...EXPERT_PROMPTS["story-developer"]!,
  },
  {
    key: "character-designer",
    name: "角色设计师",
    description: "设计可绘制且令人难忘的角色：外观、服装、性格与成长弧线。",
    ...EXPERT_PROMPTS["character-designer"]!,
    image: { byDefault: false, aspectRatio: 2 / 3 },
  },
  {
    key: "world-builder",
    name: "世界观构建师",
    description: "有生活质感且可绘制的设定、规则、势力与地点。",
    ...EXPERT_PROMPTS["world-builder"]!,
    image: { byDefault: false, aspectRatio: 3 / 2 },
  },
  {
    key: "hook-editor",
    name: "钩子与节奏编辑",
    description: "让读者和观众舍不得离开的开场、悬念与节奏。",
    ...EXPERT_PROMPTS["hook-editor"]!,
  },
  {
    key: "narration-writer",
    name: "旁白撰稿人",
    description: "回顾视频的配音脚本：口语化、流畅，并适合耳朵的节奏。",
    ...EXPERT_PROMPTS["narration-writer"]!,
  },
  {
    key: "beta-reader",
    name: "试读读者",
    description: "诚实的第一读者：哪些地方有效、哪里让人困惑、哪里无聊。",
    ...EXPERT_PROMPTS["beta-reader"]!,
  },
  {
    key: "channel-strategist",
    name: "频道策略师",
    description: "用于发布的简介、标签、上传计划和系列定位。",
    ...EXPERT_PROMPTS["channel-strategist"]!,
  },
];

export const findBuiltinExpert = (key: string) => BUILTIN_EXPERTS.find((e) => e.key === key) ?? null;

export const EXPERT_IMAGE_MARKER = "IMAGE PROMPT:";

export type ExpertChatInput = {
  /** The chat's system prompt: the expert, as the user may have adjusted it for this chat. */
  expertPrompt: string;
  /** A compact summary of the project being talked about, if any. */
  project: Record<string, unknown> | null;
  /** The reply should end with a prompt for an image generator. */
  wantImage: boolean;
  /** The conversation so far, oldest first. Images are attached by the caller: message k+1 is history[k]. */
  history: { role: "user" | "assistant"; content: string }[];
};

/** The part of a reply's frame that is the same for every version: the role, the image request, the project. */
function frameFor(system: string, i: ExpertChatInput, imageRule: string, roleLabel = "YOUR ROLE:") {
  const frame = [
    system,
    `${roleLabel}\n${i.expertPrompt.trim()}`,
    i.wantImage ? imageRule : "",
    i.project ? untrusted("project_data", JSON.stringify(i.project)) : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  const messages: ChatMessage[] = [{ role: "system", content: frame }];
  for (const m of i.history) messages.push({ role: m.role, content: m.content });
  return messages;
}

/**
 * One reply in a chat with an expert. The expert's own prompt comes after a short frame that is the same for every
 * expert: plain answers, the project as data, and how to ask for an image.
 */
export const expertChatV1 = defineTextTemplate<ExpertChatInput>({
  name: "expert-chat",
  version: 1,
  description: "A reply from a brainstorming expert, optionally with a prompt for an image.",
  system: [
    templateHeader("expert-chat", 1),
    "You are one of the experts a comic and manhwa creator consults while developing a series. Your role follows. Answer in plain text: short paragraphs, and lists where they help. Be concrete and useful; ask a question only when the answer depends on it.",
    "When project_data is given it is the user's project (its cast, places and chapters). Build on it, keep to it, and point out where an idea would contradict it.",
    DATA_RULE,
  ].join("\n\n"),
  build(i) {
    return frameFor(
      this.system,
      i,
      `IMAGE: this reply comes with one generated image. End your reply with a single line that starts with "${EXPERT_IMAGE_MARKER}" followed by a complete, self-contained prompt for an image generator: the subject, composition, style, lighting and mood. The image is drawn from that line alone, so repeat anything it needs. Do not ask the generator to draw text or lettering.`,
    );
  },
});

/**
 * v2 says what v1 left to chance: which language to write in, that the project data is a summary (not the chapters
 * or the art), that the project's art style binds anything visual, and that named characters are drawn from their
 * references, so the image prompt should name them exactly.
 */
export const expertChatV2 = defineTextTemplate<ExpertChatInput>({
  name: "expert-chat",
  version: 2,
  description: "A reply from a brainstorming expert, optionally with a prompt for an image.",
  system: [
    templateHeader("expert-chat", 2),
    "You are one of the experts a comic and manhwa creator consults while developing a series. Your role follows. Answer in plain text: short paragraphs, and lists where they help. Be concrete and useful; ask a question only when the answer depends on it.",
    "LANGUAGE: reply in the language the user writes in. Anything meant for the project itself (titles, narration, descriptions, dialogue, tags) is written in project_data.language unless the user asks for another.",
    "PROJECT: when project_data is given it is the user's project. Build on it, keep to it, and point out where an idea would contradict it. It is a SUMMARY: the cast (name, role, a short summary, look and personality), places, props, world notes, the art style and each chapter's title and summary. It does not contain the chapters' text, scenes, panels, dialogue or any image. When a judgment needs that material, say what you are working from and ask the user to paste or attach it rather than presenting a summary-based guess as a reading.",
    "ART STYLE: project_data.artStyle is the project's established art direction. Designs and image prompts follow it unless the user asks for something else.",
    DATA_RULE,
  ].join("\n\n"),
  build(i) {
    return frameFor(
      this.system,
      i,
      `IMAGE: this reply comes with exactly one generated image. Make the LAST line of your reply a single line that starts with "${EXPERT_IMAGE_MARKER}" followed by a complete, self-contained prompt for an image generator: the subject, composition, style, lighting and mood. Only that line is sent to the generator, so repeat anything it needs, and put everything else (notes, overlay text, placement) before it. Do not ask the generator to draw text or lettering. Name project characters and places exactly as project_data names them: those with an approved reference image are drawn from it.`,
    );
  },
});

/**
 * v3: the same frame as v2, in Simplified Chinese, so the expert's Chinese instructions and the frame agree.
 */
export const expertChatV3 = defineTextTemplate<ExpertChatInput>({
  name: "expert-chat",
  version: 3,
  description: "A reply from a brainstorming expert, optionally with a prompt for an image.",
  system: [
    templateHeader("expert-chat", 3),
    "你是漫画与韩漫创作者在开发连载时会咨询的专家之一。你的角色如下。请用纯文本回答：使用短段落，必要时可使用列表。要具体、有用；只有当答案取决于某个问题时才提问。",
    "LANGUAGE（语言）：用用户书写的语言回复。凡是为项目本身准备的内容（标题、旁白、描述、对白、标签）都使用 project_data.language 书写，除非用户要求使用其他语言。",
    "PROJECT（项目）：给出 project_data 时，它是用户的项目。基于它继续、遵守它，并指出想法中与它矛盾的地方。它是摘要：包含角色（姓名、定位、简短摘要、外观与性格）、地点、道具、世界备注、画风，以及各章节的标题和摘要。它不包含章节正文、场景、画格、对白或任何图像。当判断需要这些材料时，说明你依据的是什么，并请用户粘贴或附上材料，不要把基于摘要的猜测当作对原文的解读。",
    "ART STYLE（画风）：project_data.artStyle 是项目已确立的美术方向。除非用户要求其他风格，否则设计与图像提示词都遵循它。",
    DATA_RULE_ZH,
  ].join("\n\n"),
  build(i) {
    return frameFor(
      this.system,
      i,
      `IMAGE（图像）：本次回复会附带恰好一张生成的图像。请把回复的最后一行写成单独一行，以 "${EXPERT_IMAGE_MARKER}" 开头，后接一段完整、自包含的图像生成器提示词：主体、构图、风格、光线和氛围。只有这一行会发送给图像生成器，所以请把该行需要的一切都写全；其他内容（说明、覆盖文字、位置）都放在它之前。不要要求生成器绘制文字或字母。项目中的角色和地点请严格按 project_data 中的名称书写：拥有已批准参考图的角色会依据参考图绘制。`,
      "你的角色：",
    );
  },
});

/**
 * Splits a reply into its text and the image prompt it wrote. Only the marker's own line is the prompt (or, when the
 * marker stands alone on its line, the paragraph after it); anything after that stays part of the reply, so notes or
 * overlay text written below the prompt never reach the image generator.
 */
export function splitImagePrompt(reply: string): { text: string; imagePrompt: string | null } {
  const at = reply.lastIndexOf(EXPERT_IMAGE_MARKER);
  if (at < 0) return { text: reply.trim(), imagePrompt: null };
  // Trimmed by index rather than a `[…]+$` regex, which is quadratic on a long run of those characters.
  const clean = (s: string) => {
    const junk = (c: string | undefined) => c !== undefined && /[\s*_`"]/.test(c);
    let a = 0;
    let b = s.length;
    while (a < b && junk(s[a])) a++;
    while (b > a && junk(s[b - 1])) b--;
    return s.slice(a, b);
  };
  const after = reply.slice(at + EXPERT_IMAGE_MARKER.length);
  const nl = after.indexOf("\n");
  let prompt = clean(nl < 0 ? after : after.slice(0, nl));
  let rest = nl < 0 ? "" : after.slice(nl + 1);
  if (!prompt) {
    // "IMAGE PROMPT:" on a line of its own: the prompt is the paragraph that follows.
    const body = rest.replace(/^\s*\n/, "");
    const end = body.search(/\n\s*\n/);
    prompt = clean(end < 0 ? body : body.slice(0, end));
    rest = end < 0 ? "" : body.slice(end);
  }
  // A stray marker left at the start of a bold line ("**IMAGE PROMPT:**") takes its asterisks with it.
  const before = reply
    .slice(0, at)
    .replace(/[\s*_`#]+$/, "")
    .trim();
  const text = [before, rest.trim()].filter(Boolean).join("\n\n");
  return { text, imagePrompt: prompt || null };
}
