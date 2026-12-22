import { ProjectConcept, ProjectPremise, StoryOutline, YoutubePackage } from "@openmanga/schemas";
import type { z } from "zod";
import {
  DATA_RULE,
  DATA_RULE_ZH,
  defineTextTemplate,
  schemaInstructions,
  schemaInstructionsZh,
  templateHeader,
  untrusted,
} from "./text-templates.ts";

/**
 * Expert output actions: one structured extraction per action, from one expert reply. Each turns what the expert
 * wrote into a validated object the user reviews before anything is applied; none of them invents beyond the reply.
 */

export type ExpertExtractInput = {
  /** The expert's reply to extract from. */
  reply: string;
  /** What the user asked, for context: the reply answers it. */
  question: string;
  /** The project the chat is about, when there is one (its summary). */
  project: Record<string, unknown> | null;
};

const SHARED = [
  "You turn one reply from a story consultant into structured data for a comic and manhwa production app. The reply is in <expert_reply>; the question it answered is in <user_question>.",
  "Work from the reply. Keep its ideas, names and wording where they fit; fill a field from the reply's own material, and only where the reply says nothing write the least you need, consistent with it. When the reply offers several options, take the one it recommends, or else the first.",
  "Write in the language of the reply, or in project_data.language when project_data is given.",
];

function extractor<I extends ExpertExtractInput>(
  name: string,
  description: string,
  task: string,
  schemaName: string,
  schema: z.ZodType,
) {
  return defineTextTemplate<I>({
    name,
    version: 1,
    description,
    system: [templateHeader(name, 1), ...SHARED, task, DATA_RULE, schemaInstructions(schemaName, schema)].join("\n\n"),
    build(i) {
      return [
        { role: "system", content: this.system },
        {
          role: "user",
          content: [
            i.project ? untrusted("project_data", JSON.stringify(i.project)) : "",
            untrusted("user_question", i.question || "(none)"),
            untrusted("expert_reply", i.reply),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ];
    },
  });
}

export const expertConceptV1 = extractor(
  "expert-concept",
  "A new project's title, premise, type, format and story idea, from a concept in an expert's reply.",
  "TASK: the user is starting a NEW project from the concept in the reply. Give it a title, a one-sentence logline, a premise paragraph (setting, main characters, central conflict and stakes, no ending), the project type and format the reply suggests (manhwa and comic when it suggests none; film when it is meant as a narrated video), and storyIdea: the concept written out as a story idea with everything the reply gives about plot, characters and world.",
  "ProjectConcept",
  ProjectConcept,
);

export const expertPremiseV1 = extractor(
  "expert-premise",
  "A replacement logline and premise for the project, from an expert's reply.",
  "TASK: the reply proposes a premise or logline for the project in project_data. Return it as a one-sentence logline and a premise paragraph (setting, main characters, central conflict and stakes, no ending). It replaces the project's description.",
  "ProjectPremise",
  ProjectPremise,
);

export const expertOutlineV1 = extractor(
  "expert-outline",
  "A chapter-by-chapter outline, from an expert's reply.",
  "TASK: the reply contains an outline (arcs, acts, episodes or chapters). Return it as chapters in story order, each with a title and a summary of what happens in it. Split acts or arcs into chapters only where the reply does; keep every event the reply lists. It is saved as a new outline revision of the project's story.",
  "StoryOutline",
  StoryOutline,
);

export const expertYoutubeV1 = extractor(
  "expert-youtube",
  "YouTube publishing text (titles, description, tags, pinned comment, thumbnail headlines), from an expert's reply.",
  "TASK: the reply proposes publishing copy for the project's video. Return its title options (strongest first), the description (no timestamps, links or hashtags: the app adds chapter timestamps), tags (specific first), the pinned comment and thumbnail headlines (two to five words each). Leave a list empty when the reply has nothing for it, except titles and description, which you write from the reply when it gives none.",
  "YoutubePackage",
  YoutubePackage,
);

const SHARED_ZH = [
  "你负责把故事顾问的一条回复转换成漫画与韩漫制作应用所需的结构化数据。回复位于 <expert_reply> 中；它回答的问题位于 <user_question> 中。",
  "以这条回复为依据。在合适的地方保留它的想法、名称和措辞；能从回复自身材料填入的字段就用回复材料，只有回复完全没有提到时才写入与回复一致的最少必要内容。当回复给出多个选项时，取它推荐的那个，否则取第一个。",
  "使用回复所用的语言书写；若提供了 project_data，则使用 project_data.language。",
];

function extractorZh<I extends ExpertExtractInput>(
  name: string,
  description: string,
  task: string,
  schemaName: string,
  schema: z.ZodType,
) {
  return defineTextTemplate<I>({
    name,
    version: 2,
    description,
    system: [templateHeader(name, 2), ...SHARED_ZH, task, DATA_RULE_ZH, schemaInstructionsZh(schemaName, schema)].join(
      "\n\n",
    ),
    build(i) {
      return [
        { role: "system", content: this.system },
        {
          role: "user",
          content: [
            i.project ? untrusted("project_data", JSON.stringify(i.project)) : "",
            untrusted("user_question", i.question || "（无）"),
            untrusted("expert_reply", i.reply),
          ]
            .filter(Boolean)
            .join("\n\n"),
        },
      ];
    },
  });
}

export const expertConceptV2 = extractorZh(
  "expert-concept",
  "A new project's title, premise, type, format and story idea, from a concept in an expert's reply.",
  "TASK（任务）：用户正准备根据回复中的概念启动一个新项目。请给出：标题、一句话梗概（logline）、一段故事前提（premise paragraph：背景设定、主要角色、核心冲突与风险，不写结局）、回复暗示的项目类型与格式（未暗示时用 manhwa 和 comic；若面向旁白视频则用 film），以及 storyIdea：把该概念写成一个完整的故事创意，包含回复中关于情节、角色与世界观的全部内容。",
  "ProjectConcept",
  ProjectConcept,
);

export const expertPremiseV2 = extractorZh(
  "expert-premise",
  "A replacement logline and premise for the project, from an expert's reply.",
  "TASK（任务）：回复为 project_data 中的项目提出了一个前提或一句话梗概。请将其作为一句话梗概和一段故事前提返回（背景设定、主要角色、核心冲突与风险，不写结局）。它将替换项目的描述。",
  "ProjectPremise",
  ProjectPremise,
);

export const expertOutlineV2 = extractorZh(
  "expert-outline",
  "A chapter-by-chapter outline, from an expert's reply.",
  "TASK（任务）：回复中包含一份大纲（篇章、幕、剧集或章节）。请按故事顺序返回各章节，每章包含标题和本章剧情摘要。只有回复本身把幕或篇章拆成章节时才拆分；保留回复列出的每个事件。它会保存为项目故事的新大纲修订。",
  "StoryOutline",
  StoryOutline,
);

export const expertYoutubeV2 = extractorZh(
  "expert-youtube",
  "YouTube publishing text (titles, description, tags, pinned comment, thumbnail headlines), from an expert's reply.",
  "TASK（任务）：回复为项目的视频提出了发布文案。请返回其标题选项（最强的在前）、描述（不要时间戳、链接或话题标签：应用会添加章节时间戳）、标签（具体的在前）、置顶评论和缩略图标题字（每条 2–5 个词）。如果回复中没有某类内容，对应列表留空；但标题和描述必须填写——如果回复没给，也要根据回复撰写。",
  "YoutubePackage",
  YoutubePackage,
);

/** The actions offered on an expert's reply: what each extracts, and whether the chat must be about a project. */
export const EXPERT_ACTIONS = {
  concept: { template: expertConceptV2, schema: ProjectConcept, schemaName: "ProjectConcept", needsProject: false },
  premise: { template: expertPremiseV2, schema: ProjectPremise, schemaName: "ProjectPremise", needsProject: true },
  outline: { template: expertOutlineV2, schema: StoryOutline, schemaName: "StoryOutline", needsProject: true },
  youtube: { template: expertYoutubeV2, schema: YoutubePackage, schemaName: "YoutubePackage", needsProject: true },
} as const;
export type ExpertAction = keyof typeof EXPERT_ACTIONS;
export const EXPERT_ACTION_KINDS = Object.keys(EXPERT_ACTIONS) as [ExpertAction, ...ExpertAction[]];
