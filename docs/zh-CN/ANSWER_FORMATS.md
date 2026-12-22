# 答案格式

<!-- 由 `bun scripts/answer-formats.ts` 从 packages/schemas 生成，请勿手改。 -->

粘贴式运行（无服务商密钥）可能要求的每一种答案。每个提示词末尾都附带校验答案所用的精确 JSON Schema；本页是同一内容可读版——每个字段、填什么、能否省略，以及一个示例值。任务页会就当前问题展示同样的接口。整个流程见 [WITHOUT_API_KEYS](WITHOUT_API_KEYS.md)。英文原文见 [../ANSWER_FORMATS.md](../ANSWER_FORMATS.md)。

示例围绕一个小故事——*The Lamp at Vell*：灯塔工程师 Ines、老看守 Tomas、灯塔本身，以及 Ines 的天气笔记本。下方每个完整示例都是有效答案，并经过测试校验。

- [StoryAnalysis](#storyanalysis)
- [StoryRewrite](#storyrewrite)
- [AdScript](#adscript)
- [ChapterOutline](#chapteroutline)
- [ScenePages](#scenepages)
- [PanelPromptDraft](#panelpromptdraft)
- [NarrationDraft](#narrationdraft)
- [NarrationLintReport](#narrationlintreport)
- [NarrationFix](#narrationfix)
- [StoryCoverageMap](#storycoveragemap)
- [NarrationRetime](#narrationretime)
- [SocialCopy](#socialcopy)
- [ImageDescription](#imagedescription)
- [PanelCheck](#panelcheck)
- [YoutubePackage](#youtubepackage)
- [ProjectConcept](#projectconcept)
- [ProjectPremise](#projectpremise)
- [StoryOutline](#storyoutline)
- [BibleExtraction](#bibleextraction)
- [TimelineExtraction](#timelineextraction)
- [LetteringTranslation](#letteringtranslation)
- [VideoEditPlan](#videoeditplan)
- [ContinuityReport](#continuityreport)
- [AgentPlan](#agentplan)
- [AgentStep](#agentstep)

## StoryAnalysis

由以下操作提出：**分析故事**——阅读故事并提出角色、地点、道具和章节。

```ts
/** 从源文本提取的故事圣经：角色、地点、道具、世界观与章节划分。 */
interface StoryAnalysis {
  /**
   * 故事的标题。
   * 可选——省略时默认 ""。
   * @example "The Lamp at Vell"
   */
  title?: string;
  /**
   * 整个故事的简短摘要。会随分析一起展示以供审阅。
   * @example "A lighthouse engineer sent to shut down the old light at Vell finds its keeper will not leave, and a storm forces them to keep the lamp burning together."
   */
  summary: string;
  /**
   * 主要类型。会随分析一起展示以供审阅。
   * 可选——省略时默认 ""。
   * @example "drama"
   */
  genre?: string;
  /**
   * 其下更细分的类型。会随分析一起展示以供审阅。
   * 可选——省略时默认 ""。
   * @example "maritime slice of life"
   */
  subgenre?: string;
  /**
   * 故事的整体基调。会随分析一起展示以供审阅。
   * 可选——省略时默认 ""。
   * @example "quiet, bittersweet, hopeful"
   */
  tone?: string;
  /**
   * 情节之下故事真正讲述的内容，每项一条。
   * 可选——省略时默认 []。
   * @example ["duty","letting go","old and new ways"]
   */
  themes?: string[];
  /**
   * 故事发生的地点。若项目尚无世界观笔记，会写入其中，供规划阶段使用。
   * 可选——省略时默认 ""。
   * @example "a remote lighthouse on a rocky northern coast"
   */
  setting?: string;
  /**
   * 故事发生的时间；追加在设定之后写入世界观笔记。
   * 可选——省略时默认 ""。
   * @example "late 1950s"
   */
  period?: string;
  /**
   * 故事的推进速度。会随分析一起展示以供审阅。
   * 可选——省略时默认 ""。
   * @example "slow build to a storm-night climax"
   */
  pacing?: string;
  /**
   * 在故事中反复出现的意象，每项一条。会加入项目的世界观笔记。
   * 可选——省略时默认 []。
   * @example ["the turning beam","rain on glass","the open notebook"]
   */
  visualMotifs?: string[];
  /**
   * 主角的 key。必须等于某个 `characters[].key`。
   * 可选——省略时默认 ""。
   * @example "ines"
   */
  protagonistKey?: string;
  /**
   * 故事中出现或有所行动的每个人，各列一次。除非已存在相同 key 或姓名的角色，否则每人都成为项目角色表中的一个角色。
   * 可选——省略时默认 []。
   */
  characters?: {
    /**
     * 该角色的简短小写标识符。其他字段通过此 key 引用该角色。
     * At least 1 characters.
     * @example "ines"
     */
    key: string;
    /**
     * 角色在角色表中显示的名字。
     * At least 1 characters.
     * @example "Ines Varga"
     */
    name: string;
    /**
     * 文本中用于指同一人的其他名字、称号或描述，以免被重复计数。
     * Optional — defaults to [] when left out.
     * @example ["the engineer","Miss Varga"]
     */
    aliases?: string[];
    /**
     * 角色在故事中的身份或作用。
     * Optional — defaults to "supporting" when left out.
     * @example "protagonist"
     */
    role: "protagonist" | "antagonist" | "supporting" | "minor";
    /**
     * 角色的外貌与行为方式，精确到足以在每个分镜中一致地绘制。它会成为该角色的第一版设计。
     */
    bible: {
      /**
       * 角色的性别呈现方式，即绘制时应呈现的样子。
       * Optional — defaults to "" when left out.
       * @example "woman"
       */
      genderPresentation?: string;
      /**
       * 表面年龄，最好以数字区间表示。
       * Optional — defaults to "" when left out.
       * @example "early 30s"
       */
      ageRange?: string;
      /**
       * 身高，最好相对于其他角色给出。
       * Optional — defaults to "" when left out.
       * @example "tall, a head above Tomas"
       */
      height?: string;
      /**
       * 体型与骨架。
       * Optional — defaults to "" when left out.
       * @example "lean, long-limbed"
       */
      build?: string;
      /**
       * 脸型。
       * Optional — defaults to "" when left out.
       * @example "narrow oval with a pointed chin"
       */
      faceShape?: string;
      /**
       * 肤色。图像提示词会在其后附加 "skin" 一词。
       * Optional — defaults to "" when left out.
       * @example "light olive"
       */
      skinTone?: string;
      /**
       * 眼睛形状与颜色。
       * Optional — defaults to "" when left out.
       * @example "hooded grey eyes"
       */
      eyes?: string;
      /**
       * 眉毛形状与颜色。
       * Optional — defaults to "" when left out.
       * @example "straight dark brows"
       */
      eyebrows?: string;
      /**
       * 鼻子形状。
       * Optional — defaults to "" when left out.
       * @example "long straight nose"
       */
      nose?: string;
      /**
       * 嘴与嘴唇。
       * Optional — defaults to "" when left out.
       * @example "thin lips, often pressed together"
       */
      mouth?: string;
      /**
       * 发色的准确颜色、长度与样式。
       * Optional — defaults to "" when left out.
       * @example "shoulder-length black hair tied back, a silver streak at the left temple"
       */
      hair?: string;
      /**
       * 胡须；没有则留空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      facialHair?: string;
      /**
       * 有助于区分角色的可见标记，每项一条。
       * Optional — defaults to [] when left out.
       * @example ["small faded mark on the right cheekbone","ink stains on the fingertips"]
       */
      distinctiveFeatures?: string[];
      /**
       * 带颜色与材质的默认服装。它成为角色的 "Default" 装扮，当分镜未指定其他装扮时绘制此套。
       * Optional — defaults to "" when left out.
       * @example "navy oilskin coat over a grey wool jumper, dark canvas trousers, black rubber boots"
       */
      wardrobe?: string;
      /**
       * 角色除衣物外佩戴的物品，每项一条。
       * Optional — defaults to [] when left out.
       * @example ["round wire glasses","brass pocket watch"]
       */
      accessories?: string[];
      /**
       * 角色携带的武器，每项一条；没有则为空。
       * Optional — defaults to [] when left out.
       * @example []
       */
      weapons?: string[];
      /**
       * 角色通常随身携带的物品，每项一条。
       * Optional — defaults to [] when left out.
       * @example ["weather notebook","pencil stub"]
       */
      props?: string[];
      /**
       * 用寥寥数语描述性格。与外貌分开保存，以免作为外观进入绘图中。
       * Optional — defaults to "" when left out.
       * @example "precise, stubborn, quietly kind"
       */
      personality?: string;
      /**
       * 性格如何体现在姿态与手势上；图像提示词用它生成角色的参考设定图。
       * Optional — defaults to "" when left out.
       * @example "taps her pencil against the notebook when thinking"
       */
      visualMannerisms?: string;
      /**
       * 分镜未另行说明时角色呈现的表情。
       * Optional — defaults to "" when left out.
       * @example "focused, slight frown"
       */
      defaultExpression?: string;
      /**
       * 3-6 个简短、可见的身份标识，在每个分镜中都必须保持不变。图像提示词会将其列为 "never change"。切勿在此填写性格或剧情事实。
       * Optional — defaults to [] when left out.
       * @example ["silver streak in black hair","round wire glasses","navy oilskin coat"]
       */
      immutableTraits?: string[];
      /**
       * 角色在故事中穿着的其他装扮。每套带描述的装扮都会成为该角色的额外装扮，与默认服装并列。
       * Optional — defaults to [] when left out.
       */
      outfitVariants?: {
        /**
         * 该装扮的简短名称。
         * @example "Storm gear"
         */
        name: string;
        /**
         * 装扮的外观，包含颜色与材质。没有描述的装扮不会被创建。
         * Optional — defaults to "" when left out.
         * @example "yellow sou'wester hat and full-length yellow oilskins over the jumper"
         */
        description?: string;
      }[];
      /**
       * 对整体造型的一两句话描述。
       * Optional — defaults to "" when left out.
       * @example "A tall woman in her early 30s with tied-back black hair, a silver streak and wire glasses, in a navy oilskin coat."
       */
      summary?: string;
    };
  }[];
  /**
   * 角色之间的关系，每对、每个方向各一条。
   * 可选——省略时默认 []。
   */
  relationships?: {
    /**
     * 观察该关系的角色 key。必须匹配某个角色 key。
     * @example "ines"
     */
    from: string;
    /**
     * 另一角色的 key。必须匹配某个角色 key。
     * @example "tomas"
     */
    to: string;
    /**
     * 关系是什么，一两个词。
     * @example "reluctant respect"
     */
    kind: string;
    /**
     * 关于该关系的其他补充。
     * Optional — defaults to "" when left out.
     * @example "She was sent to retire him; by the end she wants his advice."
     */
    notes?: string;
  }[];
  /**
   * 故事中使用的地点。除非已存在相同 key 或名称的地点，否则每个都会成为项目中的一个地点。
   * 可选——省略时默认 []。
   */
  locations?: {
    /**
     * 该地点的简短小写标识符。其他字段通过此 key 引用它。
     * At least 1 characters.
     * @example "vell"
     */
    key: string;
    /**
     * 地点在项目中显示的名称。
     * At least 1 characters.
     * @example "Vell Light"
     */
    name: string;
    /**
     * 地点的外观。它会成为该地点的第一版描述。
     */
    description: {
      /**
       * 地点属于哪种类型：房间、建筑、街道、车厢内部、风景等。
       * Optional — defaults to "" when left out.
       * @example "building"
       */
      kind?: string;
      /**
       * 建筑风格、结构与材料。
       * Optional — defaults to "" when left out.
       * @example "whitewashed stone tower with an iron lantern room"
       */
      architecture?: string;
      /**
       * 空间布局，以便从任意角度都能一致绘制。
       * Optional — defaults to "" when left out.
       * @example "spiral stair up the tower; keeper's cottage attached at the base, facing the harbour"
       */
      layout?: string;
      /**
       * 构成该地点的色彩。
       * Optional — defaults to "" when left out.
       * @example "white stone, rust red ironwork, slate grey sea"
       */
      palette?: string;
      /**
       * 地点的典型光线。当分镜的提示词草稿和规格都未指明光线时，会回退使用它。
       * Optional — defaults to "" when left out.
       * @example "cold overcast daylight; warm lamp glow from the lantern room at night"
       */
      lighting?: string;
      /**
       * 地点给人的感觉。
       * Optional — defaults to "" when left out.
       * @example "windswept and isolated, but cared for"
       */
      atmosphere?: string;
      /**
       * 3-6 个使地点易于辨认的特征；分镜图像会被要求呈现它们。
       * Optional — defaults to [] when left out.
       * @example ["red iron lantern gallery","brass lens behind the glass","seaweed-covered rocks at the base"]
       */
      keyFeatures?: string[];
      /**
       * 地点在图像之间绝不能改变的特征，每项一条。
       * Optional — defaults to [] when left out.
       * @example ["tower is white with a red lantern room","cottage door faces the harbour"]
       */
      immutableTraits?: string[];
      /**
       * 对地点的一两句话描述。分镜图像提示词用它来描述该地点。
       * Optional — defaults to "" when left out.
       * @example "A whitewashed stone lighthouse with a red iron lantern room on a rocky point, a small cottage at its foot."
       */
      summary?: string;
    };
  }[];
  /**
   * 故事中的重要物品。
   * 可选——省略时默认 []。
   */
  props?: {
    /**
     * 该物品的简短小写标识符。其他字段通过此 key 引用它。
     * At least 1 characters.
     * @example "notebook"
     */
    key: string;
    /**
     * 物品在项目中显示的名称。
     * At least 1 characters.
     * @example "Ines's weather notebook"
     */
    name: string;
    /**
     * 该物品是否在多个场景中具有视觉重要性。只有反复出现的道具才会加入项目。
     * Optional — defaults to false when left out.
     * @example true
     */
    recurring?: boolean;
    /**
     * 物品的外观。它会成为该道具的第一版描述。
     */
    description: {
      /**
       * 它属于哪种物品。
       * Optional — defaults to "" when left out.
       * @example "pocket notebook"
       */
      kind?: string;
      /**
       * 它的材质。
       * Optional — defaults to "" when left out.
       * @example "oilcloth cover, lined paper"
       */
      material?: string;
      /**
       * 它的大小。
       * Optional — defaults to "" when left out.
       * @example "palm-sized"
       */
      size?: string;
      /**
       * 它的颜色。
       * Optional — defaults to "" when left out.
       * @example "dark green cover, cream pages, red elastic band"
       */
      colors?: string;
      /**
       * 使物品易于辨认的细节，每项一条。
       * Optional — defaults to [] when left out.
       * @example ["red elastic band","dog-eared corners"]
       */
      keyFeatures?: string[];
      /**
       * 物品在图像之间绝不能改变的特征。分镜提示词会在道具旁列出它们。
       * Optional — defaults to [] when left out.
       * @example ["dark green cover","red elastic band"]
       */
      immutableTraits?: string[];
      /**
       * 对物品的一两句话描述。分镜图像提示词用它来描述该道具。
       * Optional — defaults to "" when left out.
       * @example "A palm-sized notebook with a dark green oilcloth cover held shut by a red elastic band."
       */
      summary?: string;
    };
  }[];
  /**
   * 故事世界观中普遍成立的事实。
   * 可选——省略时默认 {"worldRules":[],"factions":[],"uniforms":[],"technology":"","magicSystem":"","recurringScenery":[],"vehicles":[],"notes":""}。
   */
  world?: {
    /**
     * 世界观的规则，每项一条。会加入项目的世界观笔记。
     * Optional — defaults to [] when left out.
     * @example ["the lamp must be lit from sunset to sunrise","the supply boat comes once a fortnight"]
     */
    worldRules?: string[];
    /**
     * 故事中的团体、组织或阵营。会加入项目的世界观笔记。
     * Optional — defaults to [] when left out.
     */
    factions?: {
      /**
       * 团体的名称。
       * @example "Coastal Lights Board"
       */
      name: string;
      /**
       * 他们是谁以及他们想要什么。
       * Optional — defaults to "" when left out.
       * @example "The authority replacing keepers with automatic lamps."
       */
      description?: string;
    }[];
    /**
     * 故事中出现的制服，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["Lights Board navy coat with brass buttons"]
     */
    uniforms?: string[];
    /**
     * 科技的水平与类型。会加入项目的世界观笔记。
     * Optional — defaults to "" when left out.
     * @example "paraffin lamps, clockwork lens drive, radio telephone"
     */
    technology?: string;
    /**
     * 魔法如何运作（如果有）；会加入世界观笔记。没有魔法时，留空或说明没有。
     * Optional — defaults to "" when left out.
     * @example "none; the lamp turning by itself is never explained"
     */
    magicSystem?: string;
    /**
     * 经常反复出现的背景，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["the harbour wall","the spiral stair"]
     */
    recurringScenery?: string[];
    /**
     * 故事中的载具，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["the fortnightly supply boat"]
     */
    vehicles?: string[];
    /**
     * 关于世界观的其他内容。
     * Optional — defaults to "" when left out.
     * @example "The village of Vell is across the bay and never shown up close."
     */
    notes?: string;
  };
  /**
   * 故事的重大事件，按顺序排列。会随分析一起展示以供审阅。
   * 可选——省略时默认 []。
   */
  plotBeats?: {
    /**
     * 该事件在故事中的位置，从 1 开始计数。
     * Between -9007199254740991 and 9007199254740991.
     * @example 1
     */
    order: number;
    /**
     * 此事件中发生了什么。
     * @example "Ines arrives at Vell with orders to shut down the light."
     */
    summary: string;
    /**
     * 此事件中角色的 key。每个都必须匹配某个角色 key。
     * Optional — defaults to [] when left out.
     * @example ["ines","tomas"]
     */
    characters?: string[];
    /**
     * 此事件发生地点的 key。必须匹配某个地点 key。
     * Optional — defaults to "" when left out.
     * @example "vell"
     */
    locationKey?: string;
  }[];
  /**
   * 按自然分段将故事划分成的章节；至少一章。每章都会成为项目中的一个章节，并附上其对应的源文本部分。
   * 至少 1 项。
   */
  chapters: {
    /**
     * 章节的位置，从 1 开始计数。
     * Between -9007199254740991 and 9007199254740991.
     * @example 1
     */
    order: number;
    /**
     * 章节的标题。若早先分析已存在同名章节，则该章节会被跳过。
     * @example "The Last Keeper"
     */
    title: string;
    /**
     * 本章发生了什么，以及到章末时改变了什么。
     * Optional — defaults to "" when left out.
     * @example "Ines reaches Vell and meets Tomas, who refuses to leave; she agrees to stay until the storm passes."
     */
    summary?: string;
    /**
     * 章节开头的约 12 个词，须从源文本原样复制。应用会搜索这些词来切分源文本；若找不到，则改为平均切分。
     * Optional — defaults to "" when left out.
     * @example "The supply boat left Ines on the jetty at Vell just as the wind"
     */
    sourceStart?: string;
    /**
     * 章节的主要事件，按顺序排列，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["Ines lands at Vell","Tomas refuses to leave","the storm comes in"]
     */
    beats?: string[];
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "title": "The Lamp at Vell",
  "summary": "A lighthouse engineer sent to shut down the old light at Vell finds its keeper will not leave, and a storm forces them to keep the lamp burning together.",
  "genre": "drama",
  "subgenre": "maritime slice of life",
  "tone": "quiet, bittersweet, hopeful",
  "themes": [
    "duty",
    "letting go",
    "old and new ways"
  ],
  "setting": "a remote lighthouse on a rocky northern coast",
  "period": "late 1950s",
  "pacing": "slow build to a storm-night climax",
  "visualMotifs": [
    "the turning beam",
    "rain on glass",
    "the open notebook"
  ],
  "protagonistKey": "ines",
  "characters": [
    {
      "key": "ines",
      "name": "Ines Varga",
      "aliases": [
        "the engineer",
        "Miss Varga"
      ],
      "role": "protagonist",
      "bible": {
        "genderPresentation": "woman",
        "ageRange": "early 30s",
        "height": "tall, a head above Tomas",
        "build": "lean, long-limbed",
        "faceShape": "narrow oval with a pointed chin",
        "skinTone": "light olive",
        "eyes": "hooded grey eyes",
        "eyebrows": "straight dark brows",
        "nose": "long straight nose",
        "mouth": "thin lips, often pressed together",
        "hair": "shoulder-length black hair tied back, a silver streak at the left temple",
        "facialHair": "",
        "distinctiveFeatures": [
          "small faded mark on the right cheekbone",
          "ink stains on the fingertips"
        ],
        "wardrobe": "navy oilskin coat over a grey wool jumper, dark canvas trousers, black rubber boots",
        "accessories": [
          "round wire glasses",
          "brass pocket watch"
        ],
        "weapons": [],
        "props": [
          "weather notebook",
          "pencil stub"
        ],
        "personality": "precise, stubborn, quietly kind",
        "visualMannerisms": "taps her pencil against the notebook when thinking",
        "defaultExpression": "focused, slight frown",
        "immutableTraits": [
          "silver streak in black hair",
          "round wire glasses",
          "navy oilskin coat"
        ],
        "outfitVariants": [
          {
            "name": "Storm gear",
            "description": "yellow sou'wester hat and full-length yellow oilskins over the jumper"
          }
        ],
        "summary": "A tall woman in her early 30s with tied-back black hair, a silver streak and wire glasses, in a navy oilskin coat."
      }
    }
  ],
  "relationships": [
    {
      "from": "ines",
      "to": "tomas",
      "kind": "reluctant respect",
      "notes": "She was sent to retire him; by the end she wants his advice."
    }
  ],
  "locations": [
    {
      "key": "vell",
      "name": "Vell Light",
      "description": {
        "kind": "building",
        "architecture": "whitewashed stone tower with an iron lantern room",
        "layout": "spiral stair up the tower; keeper's cottage attached at the base, facing the harbour",
        "palette": "white stone, rust red ironwork, slate grey sea",
        "lighting": "cold overcast daylight; warm lamp glow from the lantern room at night",
        "atmosphere": "windswept and isolated, but cared for",
        "keyFeatures": [
          "red iron lantern gallery",
          "brass lens behind the glass",
          "seaweed-covered rocks at the base"
        ],
        "immutableTraits": [
          "tower is white with a red lantern room",
          "cottage door faces the harbour"
        ],
        "summary": "A whitewashed stone lighthouse with a red iron lantern room on a rocky point, a small cottage at its foot."
      }
    }
  ],
  "props": [
    {
      "key": "notebook",
      "name": "Ines's weather notebook",
      "recurring": true,
      "description": {
        "kind": "pocket notebook",
        "material": "oilcloth cover, lined paper",
        "size": "palm-sized",
        "colors": "dark green cover, cream pages, red elastic band",
        "keyFeatures": [
          "red elastic band",
          "dog-eared corners"
        ],
        "immutableTraits": [
          "dark green cover",
          "red elastic band"
        ],
        "summary": "A palm-sized notebook with a dark green oilcloth cover held shut by a red elastic band."
      }
    }
  ],
  "world": {
    "worldRules": [
      "the lamp must be lit from sunset to sunrise",
      "the supply boat comes once a fortnight"
    ],
    "factions": [
      {
        "name": "Coastal Lights Board",
        "description": "The authority replacing keepers with automatic lamps."
      }
    ],
    "uniforms": [
      "Lights Board navy coat with brass buttons"
    ],
    "technology": "paraffin lamps, clockwork lens drive, radio telephone",
    "magicSystem": "none; the lamp turning by itself is never explained",
    "recurringScenery": [
      "the harbour wall",
      "the spiral stair"
    ],
    "vehicles": [
      "the fortnightly supply boat"
    ],
    "notes": "The village of Vell is across the bay and never shown up close."
  },
  "plotBeats": [
    {
      "order": 1,
      "summary": "Ines arrives at Vell with orders to shut down the light.",
      "characters": [
        "ines",
        "tomas"
      ],
      "locationKey": "vell"
    }
  ],
  "chapters": [
    {
      "order": 1,
      "title": "The Last Keeper",
      "summary": "Ines reaches Vell and meets Tomas, who refuses to leave; she agrees to stay until the storm passes.",
      "sourceStart": "The supply boat left Ines on the jetty at Vell just as the wind",
      "beats": [
        "Ines lands at Vell",
        "Tomas refuses to leave",
        "the storm comes in"
      ]
    }
  ]
}
```

</details>

## StoryRewrite

由以下操作提出：**改写故事**——按你的指示返回改写后的故事。

```ts
/** 按编辑指令重写的故事版本。 */
interface StoryRewrite {
  /**
   * 重写后的完整故事文本。它会保存为故事的新修订版本。
   * 至少 1 个字符。
   * @example "The supply boat left Ines on the jetty at Vell just as the wind turned. Up on the point, the lamp was already lit."
   */
  content: string;
  /**
   * 关于改动内容的简短说明。随结果一起返回，不属于故事内容。
   * 可选——省略时默认 ""。
   * @example "Tightened the opening and moved the storm warning earlier."
   */
  notes?: string;
}
```

<details><summary>完整示例</summary>

```json
{
  "content": "The supply boat left Ines on the jetty at Vell just as the wind turned. Up on the point, the lamp was already lit.",
  "notes": "Tightened the opening and moved the storm warning earlier."
}
```

</details>

## AdScript

由以下操作提出：**撰写广告脚本**——根据简报写出广告脚本，保存为项目的故事。

```ts
/** 根据广告简报撰写的广告脚本，保存为项目的故事。 */
interface AdScript {
  /**
   * 广告的简短工作标题。
   * 介于 1 与 200 之间 个字符。
   * @example "The Lamp That Never Sleeps"
   */
  title: string;
  /**
   * 逐场展开的脚本：观众看到什么、旁白说什么以及屏幕上的文字，按简报时长配时（每秒约 2.5 个口语词）。它会保存为故事的新修订版本。
   * 至少 1 个字符。
   * @example "SCENE 1 (0-5 s)\nVISUAL: A storm hits a dark coast; one lighthouse beam cuts through.\nVOICEOVER: Some lights never go out.\nON SCREEN: VELL LAMPWORKS"
   */
  content: string;
  /**
   * 给用户的简短说明：需要核实的主张、所做的选择。不属于脚本内容。
   * 可选——省略时默认 ""。
   * @example "Check the 10-year warranty claim."
   */
  notes?: string;
}
```

<details><summary>完整示例</summary>

```json
{
  "title": "The Lamp That Never Sleeps",
  "content": "SCENE 1 (0-5 s)\nVISUAL: A storm hits a dark coast; one lighthouse beam cuts through.\nVOICEOVER: Some lights never go out.\nON SCREEN: VELL LAMPWORKS",
  "notes": "Check the 10-year warranty claim."
}
```

</details>

## ChapterOutline

由以下操作提出：**规划章节**，第一个问题——章节的场景，在页面之前。

```ts
/** 把一个章节拆分为多个场景，暂不含分页；每个场景的页面将在后续步骤中规划。 */
interface ChapterOutline {
  /**
   * 本章发生的事情。非空时会替换章节的摘要。
   * 可选——省略时默认 ""。
   * @example "Ines reaches Vell and meets Tomas, who refuses to leave; she agrees to stay until the storm passes."
   */
  chapterSummary?: string;
  /**
   * 章节开始时的状况。
   * 可选——省略时默认 ""。
   * @example "Ines is on her way to close the light; Tomas is alone at Vell."
   */
  openingState?: string;
  /**
   * 章节结束时的状况。下一章的规划会收到它。
   * 可选——省略时默认 ""。
   * @example "Ines and Tomas are shut in the tower together as the storm starts."
   */
  closingState?: string;
  /**
   * 到本章结束时角色发生的变化，每个角色一项。下一章的规划会收到它们。
   * 可选——省略时默认 []。
   * @example ["Ines: coat soaked through","Tomas: has read the closure order"]
   */
  characterStateChanges?: string[];
  /**
   * 到本章结束时地点发生的变化，每个地点一项。
   * 可选——省略时默认 []。
   * @example ["Vell Light: storm shutters closed"]
   */
  locationStateChanges?: string[];
  /**
   * 读者在本章了解到的事实，每条一项。下一章的规划会收到它们。
   * 可选——省略时默认 []。
   * @example ["Tomas has kept the light for forty years"]
   */
  revealedFacts?: string[];
  /**
   * 本章的场景，按故事顺序排列；至少一个。每个都会成为本章的一个场景。
   * 至少 1 项。
   */
  scenes: {
    /**
     * 场景的简短标题。分页规划步骤会用这个标题来指代要规划的场景。
     * @example "Arrival at Vell"
     */
    title: string;
    /**
     * 场景中发生的事情。
     * Optional — defaults to "" when left out.
     * @example "Ines climbs from the jetty to the lighthouse and meets Tomas at the door."
     */
    summary?: string;
    /**
     * 场景发生地点的 key。必须与提示中项目数据里的某个地点 key 匹配。
     * Optional — defaults to "" when left out.
     * @example "vell"
     */
    locationKey?: string;
    /**
     * 一天中的时间。
     * Optional — defaults to "" when left out.
     * @example "late afternoon"
     */
    time?: string;
    /**
     * 场景中的天气。
     * Optional — defaults to "" when left out.
     * @example "rising wind, low grey cloud"
     */
    weather?: string;
    /**
     * 出场角色的 key。每个都必须与提示中项目数据里的某个角色 key 匹配。
     * Optional — defaults to [] when left out.
     * @example ["ines","tomas"]
     */
    characterKeys?: string[];
    /**
     * 该场景对故事的作用。
     * Optional — defaults to "" when left out.
     * @example "set up the conflict between Ines and Tomas"
     */
    purpose?: string;
    /**
     * 场景如何开场。
     * Optional — defaults to "" when left out.
     * @example "Ines alone on the jetty as the boat leaves"
     */
    opening?: string;
    /**
     * 场景如何发展。
     * Optional — defaults to "" when left out.
     * @example "she climbs to the tower; Tomas opens the door but blocks it"
     */
    progression?: string;
    /**
     * 场景的高潮。
     * Optional — defaults to "" when left out.
     * @example "Tomas tears up the closure order"
     */
    climax?: string;
    /**
     * 场景如何结束。
     * Optional — defaults to "" when left out.
     * @example "he steps aside to let her in out of the rain"
     */
    ending?: string;
    /**
     * 贯穿该场景必须保持一致的事项，每条一项。
     * Optional — defaults to [] when left out.
     * @example ["Ines carries her notebook in her coat pocket"]
     */
    continuityNotes?: string[];
    /**
     * 场景开始时的连续性事实，按其涉及的人或物作为 key。
     * Optional — defaults to {} when left out.
     * @example {"ines":"dry, coat buttoned","tomas":"in shirtsleeves"}
     */
    initialState?: Record<string, string>;
    /**
     * 场景结束时的连续性事实，按其涉及的人或物作为 key。
     * Optional — defaults to {} when left out.
     * @example {"ines":"soaked through","tomas":"holding the torn order"}
     */
    finalState?: Record<string, string>;
    /**
     * 场景期间发生的变化，每条一项，格式为 "谁：发生了什么变化"。
     * Optional — defaults to [] when left out.
     * @example ["Ines: coat soaked through"]
     */
    continuityDeltas?: string[];
    /**
     * 场景的节拍，按顺序排列，每条一项。每个都会保存为该场景的一个故事节拍。
     * Optional — defaults to [] when left out.
     * @example ["the boat leaves","Tomas blocks the door","the order is torn up"]
     */
    beats?: string[];
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "chapterSummary": "Ines reaches Vell and meets Tomas, who refuses to leave; she agrees to stay until the storm passes.",
  "openingState": "Ines is on her way to close the light; Tomas is alone at Vell.",
  "closingState": "Ines and Tomas are shut in the tower together as the storm starts.",
  "characterStateChanges": [
    "Ines: coat soaked through",
    "Tomas: has read the closure order"
  ],
  "locationStateChanges": [
    "Vell Light: storm shutters closed"
  ],
  "revealedFacts": [
    "Tomas has kept the light for forty years"
  ],
  "scenes": [
    {
      "title": "Arrival at Vell",
      "summary": "Ines climbs from the jetty to the lighthouse and meets Tomas at the door.",
      "locationKey": "vell",
      "time": "late afternoon",
      "weather": "rising wind, low grey cloud",
      "characterKeys": [
        "ines",
        "tomas"
      ],
      "purpose": "set up the conflict between Ines and Tomas",
      "opening": "Ines alone on the jetty as the boat leaves",
      "progression": "she climbs to the tower; Tomas opens the door but blocks it",
      "climax": "Tomas tears up the closure order",
      "ending": "he steps aside to let her in out of the rain",
      "continuityNotes": [
        "Ines carries her notebook in her coat pocket"
      ],
      "initialState": {
        "ines": "dry, coat buttoned",
        "tomas": "in shirtsleeves"
      },
      "finalState": {
        "ines": "soaked through",
        "tomas": "holding the torn order"
      },
      "continuityDeltas": [
        "Ines: coat soaked through"
      ],
      "beats": [
        "the boat leaves",
        "Tomas blocks the door",
        "the order is torn up"
      ]
    }
  ]
}
```

</details>

## ScenePages

由以下操作提出：**规划章节**，每个场景一个问题——该场景的页面与分镜。影片项目中它们是镜头，竖向条漫中每页一个分镜并带高度与接缝。

```ts
/** 一个场景的页面，每页包含分格、分格规格和文字。 */
interface ScenePages {
  /**
   * 场景的页面，按阅读顺序排列；至少一页。
   * 至少 1 项。
   */
  pages: {
    /**
     * 该页对故事的作用。
     * Optional — defaults to "" when left out.
     * @example "introduce Vell Light and Ines's arrival"
     */
    purpose?: string;
    /**
     * 该页的阅读节奏。
     * Optional — defaults to "" when left out.
     * @example "slow, lingering"
     */
    pacing?: string;
    /**
     * 该页应引导读者注视的内容。
     * Optional — defaults to "" when left out.
     * @example "the lighthouse against the sky"
     */
    visualEmphasis?: string;
    /**
     * 吸引读者翻到下一页的钩子。
     * Optional — defaults to "" when left out.
     * @example "a figure watching from the lantern room"
     */
    pageTurnHook?: string;
    /**
     * 提示中列出的某个版式模板 key，其分格数量需与本页相同。如果不适用，则使用该分格数量的默认版式。影视和竖屏项目始终使用 "full-page"。
     * Optional — defaults to "" when left out.
     * @example "full-page"
     */
    layoutTemplate?: string;
    /**
     * 该页的分格，按阅读顺序排列，1 到 5 个。
     * Between 1 and 5 items.
     */
    panels: {
      /**
       * 分格展示的内容。它会保存为分格的 spec，并驱动其图像提示。
       */
      spec: {
        /**
         * 分格展示的单一瞬间，表现为一个可见动作。存储为分格的故事节拍。
         * @example "Ines looks up at the lighthouse from the end of the jetty."
         */
        beat: string;
        /**
         * 画面涵盖场景的范围，从极大远景到细节特写。
         * Optional — defaults to "medium" when left out.
         * @example "wide"
         */
        shotType: "extreme-wide" | "wide" | "full" | "medium" | "medium-close" | "close" | "extreme-close" | "insert";
        /**
         * 摄影机观察的角度。
         * Optional — defaults to "eye-level" when left out.
         * @example "low"
         */
        cameraAngle: "eye-level" | "low" | "high" | "birds-eye" | "worms-eye" | "over-shoulder" | "dutch" | "pov";
        /**
         * 分格中可见的角色，需精确列出。无法与角色阵容匹配的角色会被丢弃。
         * Optional — defaults to [] when left out.
         */
        characters?: {
          /**
           * 角色在提示中项目数据里的 key（或 id）。
           * @example "ines"
           */
          characterId: string;
          /**
           * 角色的面部表情。
           * Optional — defaults to "" when left out.
           * @example "wary, squinting into the wind"
           */
          expression?: string;
          /**
           * 角色的姿势。
           * Optional — defaults to "" when left out.
           * @example "standing, one hand holding her hat"
           */
          pose?: string;
          /**
           * 角色正在做什么。
           * Optional — defaults to "" when left out.
           * @example "looking up at the tower"
           */
          action?: string;
          /**
           * 服装，仅在发生变化时填写。填写角色已有的某个服装名称（项目数据在 outfits 下列出）会让该角色从本分格起换上这套服装，包括参考图，直到填写另一套为止；其他内容则只描述本分格的着装。
           * Optional — defaults to "" when left out.
           * @example "Storm gear, hood up"
           */
          outfit?: string;
          /**
           * 在 outfit 中指定的服装要穿多久。"onward"（默认）：从本分格起直到指定另一套为止。"panel"：仅限本分格，之后角色会恢复之前的穿着（如洗澡后的浴巾、只在一个场景节拍里借来的外套）。
           * Optional — may be left out.
           * @example "panel"
           */
          outfitScope?: "onward" | "panel";
          /**
           * 角色在画面中的位置。也用于让对话气泡的尾巴指向说话者。
           * Optional — defaults to "" when left out.
           * @example "left foreground"
           */
          position?: string;
        }[];
        /**
         * 分格地点在提示中项目数据里的 key（或 id）。省略则使用场景的地点。
         * Optional — may be left out.
         * @example "vell"
         */
        locationId?: string;
        /**
         * 画面的焦点主体及其在画面中的位置。
         * Optional — defaults to "" when left out.
         * @example "Ines small in the lower left, the tower filling the right two thirds"
         */
        composition?: string;
        /**
         * 前景中的内容；最好取自地点的关键特征。
         * Optional — may be left out.
         * @example "wet planks of the jetty"
         */
        foreground?: string;
        /**
         * 中景中的内容。
         * Optional — may be left out.
         * @example "seaweed-covered rocks at the base"
         */
        midground?: string;
        /**
         * 背景中的内容。
         * Optional — may be left out.
         * @example "the white tower and red lantern room against low cloud"
         */
        background?: string;
        /**
         * 光源、方向和色温。必须符合项目的艺术方向。
         * Optional — may be left out.
         * @example "cold overcast daylight from the left"
         */
        lighting?: string;
        /**
         * 分格的情绪；图像提示会将其作为氛围加入。必须符合项目的艺术方向。
         * Optional — may be left out.
         * @example "quiet unease"
         */
        emotion?: string;
        /**
         * 分格的主要动作。当分格没有提示草稿中的动作时使用。
         * Optional — may be left out.
         * @example "Ines stops and looks up at the tower"
         */
        action?: string;
        /**
         * 必须从前面分格明显延续的事实，每条一项。会加入图像提示。
         * Optional — defaults to [] when left out.
         * @example ["notebook in her coat pocket"]
         */
        continuityRequirements?: string[];
        /**
         * 让画面保持留白以便后续添加文字的位置。每个有对话或旁白的分格都要规划；影视项目请省略。
         * Optional — may be left out.
         */
        negativeSpace?: {
          /**
           * 画面中需要留空的区域。
           * @example "upper left sky"
           */
          area: string;
          /**
           * 该区域将放置的内容。
           * @example "dialogue"
           */
          purpose: "dialogue" | "narration" | "sfx";
        };
        /**
         * 分格中出现的道具在提示中项目数据里的 key（或 id）。未知的 key 会被丢弃。
         * Optional — defaults to [] when left out.
         * @example ["notebook"]
         */
        propIds?: string[];
        /**
         * 留空。应用会用根据 `dialogue` 创建的对话气泡的 id 填充。
         * Optional — defaults to [] when left out.
         * @example []
         */
        dialogueIds?: string[];
        /**
         * 留空。应用会用根据 `narration` 创建的字幕的 id 填充。
         * Optional — defaults to [] when left out.
         * @example []
         */
        narrationIds?: string[];
        /**
         * 留空。应用会用根据 `sfx` 创建的音效的 id 填充。
         * Optional — defaults to [] when left out.
         * @example []
         */
        sfxIds?: string[];
        /**
         * 仅用于竖屏条漫：读者在该分格上停留的时间，决定其在条漫中的高度。"short" 阅读较快，"tall" 和 "very-tall" 会稍作停顿。其他格式会忽略此项。
         * Optional — may be left out.
         * @example "tall"
         */
        height?: "short" | "normal" | "tall" | "very-tall";
        /**
         * 仅用于竖屏条漫：本分格与上方分格的衔接方式。章节的第一个分格不需要。其他格式会忽略此项。
         * Optional — may be left out.
         */
        seam?: {
          /**
           * "gap" 在分格之间露出背景（节拍转换）；"butt" 无缝相接（动作延续）；"bleed" 以硬边重叠；"dissolve" 以混合方式重叠；"fade" 让两侧边缘渐隐到某种颜色（场景、地点或时间变化）。
           * Optional — defaults to "gap" when left out.
           * @example "fade"
           */
          kind?: "gap" | "butt" | "bleed" | "dissolve" | "fade";
          /**
           * 以条漫宽度计的像素值：间隙大小、重叠深度或渐变带宽度。省略则根据所连接的分格自动确定。
           * Between 0 and 2000.
           * Optional — may be left out.
           * @example 120
           */
          size?: number;
          /**
           * 渐变经过的颜色，使用十六进制色值；仅 "fade" 使用。默认使用条漫背景色。
           * Must match /^#[0-9a-fA-F]{6}$/.
           * Optional — may be left out.
           * @example "#0b0f1a"
           */
          color?: string;
        };
      };
      /**
       * 分格中的对话气泡，按阅读顺序排列；每个最多约 20 个词。影视项目请留空。
       * Optional — defaults to [] when left out.
       */
      dialogue?: {
        /**
         * 说话者的角色 key；说话者不在画面中时留空。气泡的尾巴会指向该角色。
         * Optional — defaults to "" when left out.
         * @example "tomas"
         */
        speaker?: string;
        /**
         * 气泡中的文字。
         * @example "You're the one they sent to put out my light."
         */
        text: string;
        /**
         * 气泡样式：spoken（说出）、thought（内心）、shouted（喊出）或 whispered（低语）。
         * Optional — defaults to "normal" when left out.
         * @example "shout"
         */
        kind: "normal" | "thought" | "shout" | "whisper";
        /**
         * 如果空间允许，气泡应放在分格中的哪个位置。省略则由应用选择。
         * Optional — may be left out.
         * @example "top-right"
         */
        preferredQuadrant?: "top-left" | "top-right" | "bottom-left" | "bottom-right" | "top" | "bottom";
      }[];
      /**
       * 分格的字幕文本，每条一项。可选。
       * Optional — defaults to [] when left out.
       * @example ["The light at Vell had not gone dark in forty years."]
       */
      narration?: string[];
      /**
       * 分格中绘制的音效，每条一项。影视项目请留空。
       * Optional — defaults to [] when left out.
       * @example ["WHOOSH"]
       */
      sfx?: string[];
    }[];
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "pages": [
    {
      "purpose": "introduce Vell Light and Ines's arrival",
      "pacing": "slow, lingering",
      "visualEmphasis": "the lighthouse against the sky",
      "pageTurnHook": "a figure watching from the lantern room",
      "layoutTemplate": "full-page",
      "panels": [
        {
          "spec": {
            "beat": "Ines looks up at the lighthouse from the end of the jetty.",
            "shotType": "wide",
            "cameraAngle": "low",
            "characters": [
              {
                "characterId": "ines",
                "expression": "wary, squinting into the wind",
                "pose": "standing, one hand holding her hat",
                "action": "looking up at the tower",
                "outfit": "Storm gear, hood up",
                "outfitScope": "panel",
                "position": "left foreground"
              }
            ],
            "locationId": "vell",
            "composition": "Ines small in the lower left, the tower filling the right two thirds",
            "foreground": "wet planks of the jetty",
            "midground": "seaweed-covered rocks at the base",
            "background": "the white tower and red lantern room against low cloud",
            "lighting": "cold overcast daylight from the left",
            "emotion": "quiet unease",
            "action": "Ines stops and looks up at the tower",
            "continuityRequirements": [
              "notebook in her coat pocket"
            ],
            "negativeSpace": {
              "area": "upper left sky",
              "purpose": "dialogue"
            },
            "propIds": [
              "notebook"
            ],
            "dialogueIds": [],
            "narrationIds": [],
            "sfxIds": [],
            "height": "tall",
            "seam": {
              "kind": "fade",
              "size": 120,
              "color": "#0b0f1a"
            }
          },
          "dialogue": [
            {
              "speaker": "tomas",
              "text": "You're the one they sent to put out my light.",
              "kind": "shout",
              "preferredQuadrant": "top-right"
            }
          ],
          "narration": [
            "The light at Vell had not gone dark in forty years."
          ],
          "sfx": [
            "WHOOSH"
          ]
        }
      ]
    }
  ]
}
```

</details>

## PanelPromptDraft

由以下操作提出：**准备页面提示词**——为图像模型准备的逐分镜提示词文本。

```ts
/** 依据分镜的规划数据，为页面每个分镜编写的图像提示词分节。 */
interface PanelPromptDraft {
  /**
   * 页面每个分镜对应一条。
   */
  panels: {
    /**
     * 本条对应的分镜 id，从提示词中的 panels 复制。未知 id 的条目会被忽略。
     * @example "3f2b8c1e-7a4d-4e0b-9c6a-1d5e8f2a7b90"
     */
    panelId: string;
    /**
     * 用一句话概括的故事瞬间。在图像提示词中作为该分镜的 intent 使用，替代 beat。
     * Optional — defaults to "" when left out.
     * @example "Ines arrives and sees the lighthouse she has come to shut down."
     */
    intent?: string;
    /**
     * 每个角色一个可见的肢体动作，取其最清晰的瞬间。替代规格中的 action。
     * Optional — defaults to "" when left out.
     * @example "Ines stands at the end of the jetty, head tipped back, one hand holding her hat on."
     */
    action?: string;
    /**
     * 表现情绪的面部与肢体语言。
     * Optional — defaults to "" when left out.
     * @example "narrowed eyes, mouth set, shoulders hunched against the wind"
     */
    expression?: string;
    /**
     * 主体焦点、它在画面中的位置、景深以及视觉引导线。替代规格中的 composition。
     * Optional — defaults to "" when left out.
     * @example "Ines small in the lower left; the jetty leads the eye to the tower on the right"
     */
    composition?: string;
    /**
     * 光源、方向和色温。替代规格中的 lighting。
     * Optional — defaults to "" when left out.
     * @example "cold overcast daylight from the left, soft shadows"
     */
    lighting?: string;
    /**
     * 只列必须明显延续的事实，每项一条。会加入图像提示词的 continuity 列表。
     * Optional — defaults to [] when left out.
     * @example ["coat buttoned and dry","notebook in her coat pocket"]
     */
    continuity?: string[];
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "panels": [
    {
      "panelId": "3f2b8c1e-7a4d-4e0b-9c6a-1d5e8f2a7b90",
      "intent": "Ines arrives and sees the lighthouse she has come to shut down.",
      "action": "Ines stands at the end of the jetty, head tipped back, one hand holding her hat on.",
      "expression": "narrowed eyes, mouth set, shoulders hunched against the wind",
      "composition": "Ines small in the lower left; the jetty leads the eye to the tower on the right",
      "lighting": "cold overcast daylight from the left, soft shadows",
      "continuity": [
        "coat buttoned and dry",
        "notebook in her coat pocket"
      ]
    }
  ]
}
```

</details>

## NarrationDraft

由以下操作提出：**生成旁白**——旁白台词，绑定到分镜。

```ts
/** 章节的画外音旁白，每行对应它所配读的分镜。 */
interface NarrationDraft {
  /**
   * 按阅读顺序排列的旁白行。章节中至少 90% 的分镜必须有一行以其 panelId 对应，且总字数至少达到（分镜数 × 提示词要求的每分镜字数）的 70%；否则回答会被退回修复。
   */
  lines: {
    /**
     * 朗读的台词：1-3 句，使用目标语言，不含标签或标记。
     * At least 1 characters.
     * @example "The boat was already turning for home when Ines looked up and saw the light at Vell, burning in broad daylight."
     */
    text: string;
    /**
     * 该行所配读的分镜 id。必须是提示词中列出的分镜 id 之一。
     * At least 1 characters.
     * @example "panel-1"
     */
    panelId: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "lines": [
    {
      "text": "The boat was already turning for home when Ines looked up and saw the light at Vell, burning in broad daylight.",
      "panelId": "panel-1"
    }
  ]
}
```

</details>

## NarrationLintReport

由以下操作提出：**旁白 QA → AI 检查**——重复含义、重复解释的事实，以及只描述画面的台词。

```ts
/** 听众会在某一章旁白中注意到的问题。findings 列表为空是好的回答。 */
interface NarrationLintReport {
  /**
   * 发现的每个问题，最严重的在前。只报告真正的问题，不要报告风格偏好或有意的重复。
   * 最多 60 项。
   */
  findings: {
    /**
     * repeated_meaning：本章中换个说法表达同一意思的台词；cross_chapter_repeat：重述了早前章节旁白已讲过内容的台词；fact_overexplained：听众已听过两次之后又被再次解释的事实；describes_frame：仅仅描述画面本身已呈现内容的台词。
     * @example "repeated_meaning"
     */
    type: "repeated_meaning" | "cross_chapter_repeat" | "fact_overexplained" | "describes_frame";
    /**
     * 涉及台词的 key（按提示词所列的 L1、L2……），即应当最先修改的台词。
     * Between 1 and 12 items.
     * @example ["L7","L3"]
     */
    lines: string[];
    /**
     * 对于 cross_chapter_repeat 和 fact_overexplained：已经讲过该内容的早前章节编号。
     * At most 10 items.
     * Optional — defaults to [] when left out.
     * @example []
     */
    relatedChapters?: number[];
    /**
     * 听众会注意到的程度：low、medium 或 high。
     * Optional — defaults to "medium" when left out.
     * @example "medium"
     */
    severity?: "low" | "medium" | "high";
    /**
     * 一两句可供编剧据以修改的说明：什么在重复，或画面已展示了什么。
     * Between 1 and 600 characters.
     * @example "L7 tells again that Tomas never left the light, which L3 already said in nearly the same way."
     */
    explanation: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "findings": [
    {
      "type": "repeated_meaning",
      "lines": [
        "L7",
        "L3"
      ],
      "relatedChapters": [],
      "severity": "medium",
      "explanation": "L7 tells again that Tomas never left the light, which L3 already said in nearly the same way."
    }
  ]
}
```

</details>

## NarrationFix

由以下操作提出：**旁白 QA → 修复标记项**——只改写被标记的台词，应用前以差异展示。

```ts
/** 仅对被标记旁白台词的改写。未包含的每行保持原样。 */
interface NarrationFix {
  /**
   * 为每一条你改写的被标记台词提供一个条目。未被任何问题指出的台词会被拒绝。
   * 最多 200 项。
   */
  lines: {
    /**
     * 被标记台词的 key（L1、L2……），按提示词所列。
     * At least 1 characters.
     * @example "L7"
     */
    line: string;
    /**
     * 新的台词：意思、事实、名称、时态相同，长度大致相当，且不再有该问题。
     * Between 1 and 4000 characters.
     * @example "By the time the storm reached Vell, the lamp was the only light left on the coast."
     */
    text: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "lines": [
    {
      "line": "L7",
      "text": "By the time the storm reached Vell, the lamp was the only light left on the coast."
    }
  ]
}
```

</details>

## StoryCoverageMap

由以下操作提出：**故事 → 覆盖检查**，原文每个部分一个问题——哪些场景讲述每个段落，及其权重。

```ts
/** 改编方案如何逐一对应地覆盖源故事的某一部分，按段落说明。 */
interface StoryCoverageMap {
  /**
   * 为该部分的每一个段落按其 key 各提供一个条目；缺少任何一条的回答都会被退回。
   */
  paragraphs: {
    /**
     * 段落的 key，按提示词的编号（P1、P2……）。
     * At least 1 characters.
     * @example "P12"
     */
    paragraph: string;
    /**
     * 该段落对故事的重要程度：1（可以删减的细节）到 5（不可或缺的转折点）。
     * Between 1 and 5.
     * @example 4
     */
    weight: number;
    /**
     * 讲述了该段落内容的场景 key（C2.S1）；当某章节讲述了它但未列出其场景时，则为章 key（C2）。若方案中没有任何内容讲述它则为空；仅当方案确实讲述了两遍时才填多个。
     * At most 12 items.
     * Optional — defaults to [] when left out.
     * @example ["C2.S1"]
     */
    coveredBy?: string[];
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "paragraphs": [
    {
      "paragraph": "P12",
      "weight": 4,
      "coveredBy": [
        "C2.S1"
      ]
    }
  ]
}
```

</details>

## NarrationRetime

由以下操作提出：**时序：压缩或扩展旁白**——你在章节时序视图中选中的台词，按各自词数预算改写。

```ts
/** 给你收到的旁白句按各自的字数预算重写。只有这些句子会发生变化。 */
interface NarrationRetime {
  /**
   * 每个给定句子一项，顺序保持一致。
   * 介于 1 与 200 之间 项。
   */
  lines: {
    /**
     * 句子的 id，与给定值完全一致。
     * At least 1 characters.
     * @example "line-1"
     */
    lineId: string;
    /**
     * 重写后的句子：含义、语气和事实保持不变，长度接近字数预算（误差约 15% 以内）。
     * Between 1 and 4000 characters.
     * @example "The lamp turned at three in the morning, and Ines wrote the hour down."
     */
    text: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "lines": [
    {
      "lineId": "line-1",
      "text": "The lamp turned at three in the morning, and Ines wrote the hour down."
    }
  ]
}
```

</details>

## SocialCopy

由以下操作提出：**再创作 → 撰写标题与文案**——为计划中的每个 Short、预告、先导、轮播和引用图写社交标题与文案。

```ts
/** 为你收到的每条再创作计划内容生成一条社交媒体标题和文案，按 id 对应，并为每个视频生成一句口播钩子。 */
interface SocialCopy {
  /**
   * 每个给定条目一项。
   * 介于 1 与 40 之间 项。
   */
  items: {
    /**
     * 条目的 id，与给定值完全一致。
     * Between 1 and 40 characters.
     * @example "short-1"
     */
    id: string;
    /**
     * 帖子的简短、引人好奇的标题（100 个字符以内）。
     * Between 1 and 150 characters.
     * @example "She came to switch off the last lamp"
     */
    title: string;
    /**
     * 帖子文案：一句钩子，一两句描述这一刻但不剧透结局，再加几个话题标签。
     * Between 1 and 2200 characters.
     * @example "The keeper at Vell says the lamp turns by itself. Ines stays up to see. #lighthouse #mystery #comics"
     */
    caption: string;
    /**
     * 仅用于短片、预告片和先导片：旁白在第一个镜头前说的一句话（最多十五个词），取自该条目旁白中的一个问题或有力论断，不要话题标签或表情符号。轮播图和引语图请省略此项。
     * At most 200 characters.
     * Optional — may be left out.
     * @example "Why does the lamp still turn when nobody has climbed the stairs in years?"
     */
    hook?: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "items": [
    {
      "id": "short-1",
      "title": "She came to switch off the last lamp",
      "caption": "The keeper at Vell says the lamp turns by itself. Ines stays up to see. #lighthouse #mystery #comics",
      "hook": "Why does the lamp still turn when nobody has climbed the stairs in years?"
    }
  ]
}
```

</details>

## ImageDescription

由以下操作提出：**描述图像**——参考图展示了什么，按你要求的方面。请附上图像。

```ts
/** 对参考图像的描述，只涵盖被要求的那些方面。 */
interface ImageDescription {
  /**
   * 用一两句话概述整张图像。始终填写。
   * 可选——省略时默认 ""。
   * @example "A woman in a navy oilskin coat stands on a wet jetty, looking up at a white lighthouse under low cloud."
   */
  overview?: string;
  /**
   * 图像如何绘制，而不是画了什么。可作为项目的画风；其各字段随后会进入每张图像提示词的艺术指导。
   * 可选——可以省略。
   */
  style?: {
    /**
     * 用一两句话描述画风。
     * Optional — defaults to "" when left out.
     * @example "Clean ink linework with flat muted colour and soft cel shading."
     */
    summary?: string;
    /**
     * 线条粗细与质感。
     * Optional — defaults to "" when left out.
     * @example "fine, even ink lines, heavier on outer contours"
     */
    lineTreatment?: string;
    /**
     * 色彩的使用方式。
     * Optional — defaults to "" when left out.
     * @example "full colour, muted blues and greys with red accents"
     */
    colorPolicy?: string;
    /**
     * 阴影的处理方式。
     * Optional — defaults to "" when left out.
     * @example "two-tone cel shading"
     */
    shading?: string;
    /**
     * 细节的多少。
     * Optional — defaults to "" when left out.
     * @example "detailed backgrounds, simpler figures"
     */
    detailLevel?: string;
    /**
     * 面部的绘制方式。
     * Optional — defaults to "" when left out.
     * @example "realistic proportions, small eyes, minimal nose line"
     */
    faceRendering?: string;
    /**
     * 背景的绘制方式。
     * Optional — defaults to "" when left out.
     * @example "painted skies, inked architecture"
     */
    backgroundRendering?: string;
    /**
     * 动态的表现方式。
     * Optional — defaults to "" when left out.
     * @example "none; still, posed frames"
     */
    motionEffects?: string;
    /**
     * 对比度水平。
     * Optional — defaults to "" when left out.
     * @example "medium, soft"
     */
    contrast?: string;
    /**
     * 网点，如有。彩色项目会将其从提示词中去除。
     * Optional — defaults to "" when left out.
     * @example "none"
     */
    screenTones?: string;
    /**
     * 该画风的光照方式。
     * Optional — defaults to "" when left out.
     * @example "diffuse natural light, few hard shadows"
     */
    lighting?: string;
    /**
     * 该画风明显避免的元素，每项一条。图像提示词会在 "Avoid" 下列出它们。
     * Optional — defaults to [] when left out.
     * @example ["photoreal rendering","heavy speed lines"]
     */
    exclusions?: string[];
    /**
     * 当图像是照片或照片级渲染，而非绘制或绘画作品时为 true。图像提示词随后会要求实拍摄影。
     * Optional — may be left out.
     * @example false
     */
    photoreal?: boolean;
  };
  /**
   * 最显著的人物，作为角色设定集。可用于创建角色。若图像未展示某字段，请留空，而不要臆测。
   * 可选——可以省略。
   */
  character?: {
    /**
     * 角色的性别呈现方式，即绘制时应有的样子。
     * Optional — defaults to "" when left out.
     * @example "woman"
     */
    genderPresentation?: string;
    /**
     * 表面年龄，最好用数值范围表示。
     * Optional — defaults to "" when left out.
     * @example "early 30s"
     */
    ageRange?: string;
    /**
     * 身高，最好相对于其他角色。
     * Optional — defaults to "" when left out.
     * @example "tall, a head above Tomas"
     */
    height?: string;
    /**
     * 体型与骨架。
     * Optional — defaults to "" when left out.
     * @example "lean, long-limbed"
     */
    build?: string;
    /**
     * 脸型。
     * Optional — defaults to "" when left out.
     * @example "narrow oval with a pointed chin"
     */
    faceShape?: string;
    /**
     * 肤色。图像提示词会在其后加上 "skin" 一词。
     * Optional — defaults to "" when left out.
     * @example "light olive"
     */
    skinTone?: string;
    /**
     * 眼睛形状与颜色。
     * Optional — defaults to "" when left out.
     * @example "hooded grey eyes"
     */
    eyes?: string;
    /**
     * 眉毛形状与颜色。
     * Optional — defaults to "" when left out.
     * @example "straight dark brows"
     */
    eyebrows?: string;
    /**
     * 鼻子形状。
     * Optional — defaults to "" when left out.
     * @example "long straight nose"
     */
    nose?: string;
    /**
     * 嘴与嘴唇。
     * Optional — defaults to "" when left out.
     * @example "thin lips, often pressed together"
     */
    mouth?: string;
    /**
     * 准确的发色、长度和样式。
     * Optional — defaults to "" when left out.
     * @example "shoulder-length black hair tied back, a silver streak at the left temple"
     */
    hair?: string;
    /**
     * 胡须；没有时留空。
     * Optional — defaults to "" when left out.
     * @example ""
     */
    facialHair?: string;
    /**
     * 有助于区分该角色的可见特征，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["small faded mark on the right cheekbone","ink stains on the fingertips"]
     */
    distinctiveFeatures?: string[];
    /**
     * 默认服装，含颜色与材质。它会成为角色的 "Default" 服装，在分镜未指定其他服装时绘制。
     * Optional — defaults to "" when left out.
     * @example "navy oilskin coat over a grey wool jumper, dark canvas trousers, black rubber boots"
     */
    wardrobe?: string;
    /**
     * 角色除衣物外佩戴的物品，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["round wire glasses","brass pocket watch"]
     */
    accessories?: string[];
    /**
     * 角色携带的武器，每项一条；没有时为空。
     * Optional — defaults to [] when left out.
     * @example []
     */
    weapons?: string[];
    /**
     * 角色通常携带的物件，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["weather notebook","pencil stub"]
     */
    props?: string[];
    /**
     * 用几个词概括性格。与外貌分开保存，以免作为外观进入绘制。
     * Optional — defaults to "" when left out.
     * @example "precise, stubborn, quietly kind"
     */
    personality?: string;
    /**
     * 性格如何体现在姿态与手势中；图像提示词会用它生成角色的参考表。
     * Optional — defaults to "" when left out.
     * @example "taps her pencil against the notebook when thinking"
     */
    visualMannerisms?: string;
    /**
     * 分镜未另行说明时角色的表情。
     * Optional — defaults to "" when left out.
     * @example "focused, slight frown"
     */
    defaultExpression?: string;
    /**
     * 3-6 个简短、可见的身份标记，在每个分镜中都必须保持不变。图像提示词将它们列为 "never change"。切勿在此填入性格或剧情事实。
     * Optional — defaults to [] when left out.
     * @example ["silver streak in black hair","round wire glasses","navy oilskin coat"]
     */
    immutableTraits?: string[];
    /**
     * 角色在故事中穿着的其他服装。每套带有描述的服装都会成为角色的额外服装，与默认服装并列。
     * Optional — defaults to [] when left out.
     */
    outfitVariants?: {
      /**
       * 该套服装的简短名称。
       * @example "Storm gear"
       */
      name: string;
      /**
       * 该套服装的样子，含颜色与材质。无描述的服装不会被创建。
       * Optional — defaults to "" when left out.
       * @example "yellow sou'wester hat and full-length yellow oilskins over the jumper"
       */
      description?: string;
    }[];
    /**
     * 用一两句话描述整体造型。
     * Optional — defaults to "" when left out.
     * @example "A tall woman in her early 30s with tied-back black hair, a silver streak and wire glasses, in a navy oilskin coat."
     */
    summary?: string;
  };
  /**
   * 服装本身，细节足以将其重绘到另一个人物身上。
   * 可选——可以省略。
   */
  outfit?: {
    /**
     * 用一两句话描述服装。
     * Optional — defaults to "" when left out.
     * @example "A long navy oilskin coat over a grey jumper, with dark trousers and black boots."
     */
    summary?: string;
    /**
     * 关于服装的具体要点，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["coat buttoned to the collar","wool jumper with a ribbed neck","boots wet to the ankle"]
     */
    details?: string[];
  };
  /**
   * 主体背后与周围的场景。可用于创建地点。
   * 可选——可以省略。
   */
  location?: {
    /**
     * 这是何种场所：房间、建筑、街道、车内、风景等。
     * Optional — defaults to "" when left out.
     * @example "building"
     */
    kind?: string;
    /**
     * 建筑风格、构造与材料。
     * Optional — defaults to "" when left out.
     * @example "whitewashed stone tower with an iron lantern room"
     */
    architecture?: string;
    /**
     * 空间如何布局，以便从任意角度都能画得一致。
     * Optional — defaults to "" when left out.
     * @example "spiral stair up the tower; keeper's cottage attached at the base, facing the harbour"
     */
    layout?: string;
    /**
     * 该场所构成的色彩。
     * Optional — defaults to "" when left out.
     * @example "white stone, rust red ironwork, slate grey sea"
     */
    palette?: string;
    /**
     * 该场所典型的光线。当分镜的提示词草稿和规格都未指定光照时，回退使用它。
     * Optional — defaults to "" when left out.
     * @example "cold overcast daylight; warm lamp glow from the lantern room at night"
     */
    lighting?: string;
    /**
     * 该场所给人的感觉。
     * Optional — defaults to "" when left out.
     * @example "windswept and isolated, but cared for"
     */
    atmosphere?: string;
    /**
     * 3-6 个让该场所易于辨认的特征；分镜图像会被要求展示它们。
     * Optional — defaults to [] when left out.
     * @example ["red iron lantern gallery","brass lens behind the glass","seaweed-covered rocks at the base"]
     */
    keyFeatures?: string[];
    /**
     * 该场所在各图像之间绝不能改变的地方，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["tower is white with a red lantern room","cottage door faces the harbour"]
     */
    immutableTraits?: string[];
    /**
     * 用一两句话描述该场所。分镜图像提示词用它来描述地点。
     * Optional — defaults to "" when left out.
     * @example "A whitewashed stone lighthouse with a red iron lantern room on a rocky point, a small cottage at its foot."
     */
    summary?: string;
  };
  /**
   * 主光、阴影、时段以及图像所依据的色彩。
   * 可选——可以省略。
   */
  lighting?: {
    /**
     * 用一两句话描述光照。
     * Optional — defaults to "" when left out.
     * @example "Flat overcast daylight from the left, cool and low in contrast."
     */
    summary?: string;
    /**
     * 关于光照的具体要点，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["no hard shadows","dominant slate grey, accent red"]
     */
    details?: string[];
  };
  /**
   * 镜头类型、机位角度、画面如何分割以及视线走向。
   * 可选——可以省略。
   */
  composition?: {
    /**
     * 用一两句话描述构图。
     * Optional — defaults to "" when left out.
     * @example "Low-angle wide shot; the figure small in the lower left, the tower filling the right."
     */
    summary?: string;
    /**
     * 关于构图的具体要点，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["jetty leads the eye to the tower","horizon in the lower third"]
     */
    details?: string[];
  };
  /**
   * 图像承载的情感以及营造它的选择。
   * 可选——可以省略。
   */
  mood?: {
    /**
     * 用一两句话描述氛围。
     * Optional — defaults to "" when left out.
     * @example "Lonely and uneasy, softened by the warm lamp."
     */
    summary?: string;
    /**
     * 关于氛围的具体要点，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["small figure against a large tower","cold palette with one warm light"]
     */
    details?: string[];
  };
  /**
   * 显著的物件、武器、家具和场景陈设。
   * 可选——可以省略。
   */
  props?: {
    /**
     * 用一两句话描述道具。
     * Optional — defaults to "" when left out.
     * @example "A small green notebook sticks out of the coat pocket."
     */
    summary?: string;
    /**
     * 关于道具的具体要点，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["notebook with a red elastic band","coil of rope on the jetty"]
     */
    details?: string[];
  };
  /**
   * 图像所暗示的时代与文化背景，以及标示其时代的线索。
   * 可选——可以省略。
   */
  era?: {
    /**
     * 用一两句话描述时代。
     * Optional — defaults to "" when left out.
     * @example "Mid-20th-century northern European coast."
     */
    summary?: string;
    /**
     * 关于时代的具体要点，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["oilskin workwear","paraffin lamp in the lantern room"]
     */
    details?: string[];
  };
  /**
   * 草图或姿势图的布局：每个人物的姿势与画面位置，以及取景。
   * 可选——可以省略。
   */
  pose?: {
    /**
     * 一句平实的描述，漫画分镜的构图可直接照用：人物、位置、朝向、姿势、镜头与角度。
     * Optional — defaults to "" when left out.
     * @example "one figure standing centred, full body, facing the viewer, hands on hips, feet shoulder-width apart, eye-level medium-wide shot"
     */
    summary?: string;
    /**
     * 每个人物一条，从左到右。
     * Optional — defaults to [] when left out.
     * @example ["standing centred, facing the viewer, hands on hips"]
     */
    figures?: string[];
    /**
     * 镜头类型、机位角度以及每个人物在画面中的可见程度。
     * Optional — defaults to "" when left out.
     * @example "eye-level medium-wide shot, whole figure in frame"
     */
    framing?: string;
  };
  /**
   * 表面上的媒介与制作工艺。
   * 可选——可以省略。
   */
  technique?: {
    /**
     * 用一两句话描述技法。
     * Optional — defaults to "" when left out.
     * @example "Digital ink with flat colour and a light paper grain."
     */
    summary?: string;
    /**
     * 关于技法的具体要点，每项一条。
     * Optional — defaults to [] when left out.
     * @example ["visible paper texture","no halftone"]
     */
    details?: string[];
  };
  /**
   * 对调用者自己问题的回答，提示词包含该问题时提供；否则为空。
   * 可选——省略时默认 ""。
   * @example ""
   */
  custom?: string;
  /**
   * 无法从图像中判断的内容，每项一条。这比自信的猜测更好。
   * 可选——省略时默认 []。
   * @example ["eye colour (face in shadow)"]
   */
  uncertain?: string[];
}
```

<details><summary>完整示例</summary>

```json
{
  "overview": "A woman in a navy oilskin coat stands on a wet jetty, looking up at a white lighthouse under low cloud.",
  "style": {
    "summary": "Clean ink linework with flat muted colour and soft cel shading.",
    "lineTreatment": "fine, even ink lines, heavier on outer contours",
    "colorPolicy": "full colour, muted blues and greys with red accents",
    "shading": "two-tone cel shading",
    "detailLevel": "detailed backgrounds, simpler figures",
    "faceRendering": "realistic proportions, small eyes, minimal nose line",
    "backgroundRendering": "painted skies, inked architecture",
    "motionEffects": "none; still, posed frames",
    "contrast": "medium, soft",
    "screenTones": "none",
    "lighting": "diffuse natural light, few hard shadows",
    "exclusions": [
      "photoreal rendering",
      "heavy speed lines"
    ],
    "photoreal": false
  },
  "character": {
    "genderPresentation": "woman",
    "ageRange": "early 30s",
    "height": "tall, a head above Tomas",
    "build": "lean, long-limbed",
    "faceShape": "narrow oval with a pointed chin",
    "skinTone": "light olive",
    "eyes": "hooded grey eyes",
    "eyebrows": "straight dark brows",
    "nose": "long straight nose",
    "mouth": "thin lips, often pressed together",
    "hair": "shoulder-length black hair tied back, a silver streak at the left temple",
    "facialHair": "",
    "distinctiveFeatures": [
      "small faded mark on the right cheekbone",
      "ink stains on the fingertips"
    ],
    "wardrobe": "navy oilskin coat over a grey wool jumper, dark canvas trousers, black rubber boots",
    "accessories": [
      "round wire glasses",
      "brass pocket watch"
    ],
    "weapons": [],
    "props": [
      "weather notebook",
      "pencil stub"
    ],
    "personality": "precise, stubborn, quietly kind",
    "visualMannerisms": "taps her pencil against the notebook when thinking",
    "defaultExpression": "focused, slight frown",
    "immutableTraits": [
      "silver streak in black hair",
      "round wire glasses",
      "navy oilskin coat"
    ],
    "outfitVariants": [
      {
        "name": "Storm gear",
        "description": "yellow sou'wester hat and full-length yellow oilskins over the jumper"
      }
    ],
    "summary": "A tall woman in her early 30s with tied-back black hair, a silver streak and wire glasses, in a navy oilskin coat."
  },
  "outfit": {
    "summary": "A long navy oilskin coat over a grey jumper, with dark trousers and black boots.",
    "details": [
      "coat buttoned to the collar",
      "wool jumper with a ribbed neck",
      "boots wet to the ankle"
    ]
  },
  "location": {
    "kind": "building",
    "architecture": "whitewashed stone tower with an iron lantern room",
    "layout": "spiral stair up the tower; keeper's cottage attached at the base, facing the harbour",
    "palette": "white stone, rust red ironwork, slate grey sea",
    "lighting": "cold overcast daylight; warm lamp glow from the lantern room at night",
    "atmosphere": "windswept and isolated, but cared for",
    "keyFeatures": [
      "red iron lantern gallery",
      "brass lens behind the glass",
      "seaweed-covered rocks at the base"
    ],
    "immutableTraits": [
      "tower is white with a red lantern room",
      "cottage door faces the harbour"
    ],
    "summary": "A whitewashed stone lighthouse with a red iron lantern room on a rocky point, a small cottage at its foot."
  },
  "lighting": {
    "summary": "Flat overcast daylight from the left, cool and low in contrast.",
    "details": [
      "no hard shadows",
      "dominant slate grey, accent red"
    ]
  },
  "composition": {
    "summary": "Low-angle wide shot; the figure small in the lower left, the tower filling the right.",
    "details": [
      "jetty leads the eye to the tower",
      "horizon in the lower third"
    ]
  },
  "mood": {
    "summary": "Lonely and uneasy, softened by the warm lamp.",
    "details": [
      "small figure against a large tower",
      "cold palette with one warm light"
    ]
  },
  "props": {
    "summary": "A small green notebook sticks out of the coat pocket.",
    "details": [
      "notebook with a red elastic band",
      "coil of rope on the jetty"
    ]
  },
  "era": {
    "summary": "Mid-20th-century northern European coast.",
    "details": [
      "oilskin workwear",
      "paraffin lamp in the lantern room"
    ]
  },
  "pose": {
    "summary": "one figure standing centred, full body, facing the viewer, hands on hips, feet shoulder-width apart, eye-level medium-wide shot",
    "figures": [
      "standing centred, facing the viewer, hands on hips"
    ],
    "framing": "eye-level medium-wide shot, whole figure in frame"
  },
  "technique": {
    "summary": "Digital ink with flat colour and a light paper grain.",
    "details": [
      "visible paper texture",
      "no halftone"
    ]
  },
  "custom": "",
  "uncertain": [
    "eye colour (face in shadow)"
  ]
}
```

</details>

## PanelCheck

由以下操作提出：**检查分镜**——对照角色检查已完成画面的一致性。请附上图像。

```ts
/** 将一张生成的分镜图像与其应展示的角色进行核对。 */
interface PanelCheck {
  /**
   * 可见的独立人物或类人形象数量，包括背景人物和部分露出的人物。数量与预期角色数不同即判定该分镜不匹配。
   * 介于 0 与 100 之间。
   * @example 2
   */
  peopleCount: number;
  /**
   * 图像中清晰可见的预期角色名称（按提示词中列出的）。
   * 可选——省略时默认 []。
   * @example ["Ines","Tomas"]
   */
  expectedCharactersPresent?: string[];
  /**
   * 图像中不存在的预期角色名称。只要有一条即判定该分镜不匹配。
   * 可选——省略时默认 []。
   * @example []
   */
  missingCharacters?: string[];
  /**
   * 不属于预期角色的可见人物数量。大于零即判定该分镜不匹配。
   * 介于 0 与 100 之间。
   * 可选——省略时默认 0。
   * @example 0
   */
  unexpectedPeople?: number;
  /**
   * 仅当图像包含清晰可读的字母或词语（标牌、对话气泡、字幕、屏幕）时为 true。随核对结果一同保存。
   * 可选——省略时默认 false。
   * @example false
   */
  readableText?: boolean;
  /**
   * 每一张清晰可见的脸，以占图像比例（0 到 1，从左上角起算）的方框表示。对话气泡会移出这些方框，其尾部指向说话者的脸。
   * 最多 30 项。
   * 可选——省略时默认 []。
   */
  faces?: {
    /**
     * 这张脸所属的预期角色，按提示词中列出的名称，或 unknown。
     * Optional — defaults to "unknown" when left out.
     * @example "Ines"
     */
    name?: string;
    /**
     * 脸部方框的左边缘，占图像宽度的比例。
     * Between 0 and 1.
     * @example 0.18
     */
    x: number;
    /**
     * 脸部方框的上边缘，占图像高度的比例。
     * Between 0 and 1.
     * @example 0.12
     */
    y: number;
    /**
     * 脸部方框的宽度，占图像宽度的比例。
     * Between 0 and 1.
     * @example 0.16
     */
    width: number;
    /**
     * 脸部方框的高度，占图像高度的比例。
     * Between 0 and 1.
     * @example 0.2
     */
    height: number;
  }[];
  /**
   * 对提示词在 "Judge these aspects" 下列出的每个方面给出一项判定；未列出的方面请全部略去。未通过的方面会在分镜上标记，或在项目设置要求时重绘。
   * 可选——省略时默认 {}。
   */
  aspects?: {
    /**
     * 面部、头发、眼睛和体型与每个预期角色的外貌说明相符。
     * Optional — may be left out.
     */
    identity?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 每个预期角色都穿着其外貌说明中的服装。
     * Optional — may be left out.
     */
    outfit?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 列出的道具可见且与描述相符。
     * Optional — may be left out.
     */
    props?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 场景与所描述的地点相符。
     * Optional — may be left out.
     */
    location?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 面部呈现要求的神情，以及该分镜的情绪。
     * Optional — may be left out.
     */
    expression?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 人物摆出严格姿势指南中的姿势。
     * Optional — may be left out.
     */
    pose?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 镜头类型和机位角度为所要求的那种。
     * Optional — may be left out.
     */
    framing?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 没有多余、缺失、融合或断裂的肢体、手或手指，也没有扭曲变形的脸。
     * Optional — may be left out.
     */
    anatomy?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 绘制遵循所描述的画风。
     * Optional — may be left out.
     */
    style?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
    /**
     * 色彩遵循色彩指令（例如黑白或全彩）。
     * Optional — may be left out.
     */
    palette?: {
      /**
       * 仅在存在明确、可见的不符时为 false；相符或无法判断时为 true。
       * @example true
       */
      ok: boolean;
      /**
       * 哪里不对，用几个词说明；ok 时为空。
       * Optional — defaults to "" when left out.
       * @example ""
       */
      note?: string;
    };
  };
  /**
   * 其他值得记录的内容。随核对结果一同保存。
   * 可选——省略时默认 ""。
   * @example "Tomas is partly hidden behind the door."
   */
  notes?: string;
}
```

<details><summary>完整示例</summary>

```json
{
  "peopleCount": 2,
  "expectedCharactersPresent": [
    "Ines",
    "Tomas"
  ],
  "missingCharacters": [],
  "unexpectedPeople": 0,
  "readableText": false,
  "faces": [
    {
      "name": "Ines",
      "x": 0.18,
      "y": 0.12,
      "width": 0.16,
      "height": 0.2
    }
  ],
  "aspects": {
    "identity": {
      "ok": true,
      "note": ""
    },
    "outfit": {
      "ok": true,
      "note": ""
    },
    "props": {
      "ok": true,
      "note": ""
    },
    "location": {
      "ok": true,
      "note": ""
    },
    "expression": {
      "ok": true,
      "note": ""
    },
    "pose": {
      "ok": true,
      "note": ""
    },
    "framing": {
      "ok": true,
      "note": ""
    },
    "anatomy": {
      "ok": true,
      "note": ""
    },
    "style": {
      "ok": true,
      "note": ""
    },
    "palette": {
      "ok": true,
      "note": ""
    }
  },
  "notes": "Tomas is partly hidden behind the door."
}
```

</details>

## YoutubePackage

由以下操作提出：**撰写 YouTube 包**——标题、描述、标签、置顶评论与缩略图标题。

```ts
/** 用于在 YouTube 发布旁白视频的文案。保存在项目中，之后可编辑。 */
interface YoutubePackage {
  /**
   * 标题选项，最强的在前，每个不超过 100 个字符。
   * 介于 1 与 8 之间 项。
   * @example ["The Keeper Who Never Left the Light","She Came to Fix the Lamp. The Lamp Had Other Plans."]
   */
  titles: string[];
  /**
   * 视频描述：一个引子、不剧透结局的故事简介，以及一句邀请观众继续观看的话。章节时间戳由应用添加，请勿包含。
   * 介于 1 与 4500 之间 个字符。
   * @example "An engineer sent to shut down the last lighthouse at Vell finds its old keeper still on duty…"
   */
  description: string;
  /**
   * 搜索标签，最具体的在前。
   * 最多 30 项。
   * 可选——省略时默认 []。
   * @example ["lighthouse story","narrated comic","mystery"]
   */
  tags?: string[];
  /**
   * 一条要置顶在视频下方的评论，通常是能引发回复的提问。没有则留空。
   * 可选——省略时默认 ""。
   * @example "Would you have stayed with Tomas, or taken the last boat?"
   */
  pinnedComment?: string;
  /**
   * 可供选择的简短缩略图标题（两到五个词）。
   * 最多 8 项。
   * 可选——省略时默认 []。
   * @example ["HE NEVER LEFT","THE LAST KEEPER"]
   */
  thumbnailHeadlines?: string[];
}
```

<details><summary>完整示例</summary>

```json
{
  "titles": [
    "The Keeper Who Never Left the Light",
    "She Came to Fix the Lamp. The Lamp Had Other Plans."
  ],
  "description": "An engineer sent to shut down the last lighthouse at Vell finds its old keeper still on duty…",
  "tags": [
    "lighthouse story",
    "narrated comic",
    "mystery"
  ],
  "pinnedComment": "Would you have stayed with Tomas, or taken the last boat?",
  "thumbnailHeadlines": [
    "HE NEVER LEFT",
    "THE LAST KEEPER"
  ]
}
```

</details>

## ProjectConcept

由以下操作提出：**从专家回复新建项目**——提炼为标题、前提与故事创意。

```ts
/** 根据专家回复中的构想生成的新项目。项目创建前由你审核。 */
interface ProjectConcept {
  /**
   * 项目标题。
   * 介于 1 与 200 之间 个字符。
   * @example "The Lamp at Vell"
   */
  title: string;
  /**
   * 一句话：谁想要什么，以及阻碍是什么。作为项目描述的第一行。
   * 介于 1 与 300 之间 个字符。
   * @example "An engineer sent to close the last lighthouse finds its keeper will not leave."
   */
  logline: string;
  /**
   * 一段故事梗概：背景、主要角色、核心冲突及其利害关系，不含结局。
   * 介于 1 与 4000 之间 个字符。
   * @example "Ines repairs lighthouses nobody visits. At Vell, the old keeper Tomas says the lamp turns by itself, and she has a week to shut it down before the storm season."
   */
  premise: string;
  /**
   * 项目属于何种类型的漫画。
   * 可选——省略时默认 "manhwa"。
   * @example "manhwa"
   */
  projectType?: "manga" | "manhwa" | "webtoon" | "comic" | "illustrated_story";
  /**
   * 制作方式："comic"（带分镜的页面）、"film"（用于旁白视频的 16:9 镜头）或 "vertical"（滚动条漫）。
   * 可选——省略时默认 "comic"。
   * @example "comic"
   */
  format?: "comic" | "film" | "vertical";
  /**
   * 将构想写成故事创意，尽可能保留回复中的内容。保存为项目的首个故事修订版，供进一步分析或开发。
   * 介于 1 与 20000 之间 个字符。
   * @example "Ines arrives at Vell to close the light. Tomas refuses to leave. On the third night she stays awake and sees the lamp turn on its own."
   */
  storyIdea: string;
}
```

<details><summary>完整示例</summary>

```json
{
  "title": "The Lamp at Vell",
  "logline": "An engineer sent to close the last lighthouse finds its keeper will not leave.",
  "premise": "Ines repairs lighthouses nobody visits. At Vell, the old keeper Tomas says the lamp turns by itself, and she has a week to shut it down before the storm season.",
  "projectType": "manhwa",
  "format": "comic",
  "storyIdea": "Ines arrives at Vell to close the light. Tomas refuses to leave. On the third night she stays awake and sees the lamp turn on its own."
}
```

</details>

## ProjectPremise

由以下操作提出：**用作项目前提**——为项目描述提炼一句简介和前提。

```ts
/** 来自专家回复的项目前提替换内容，会成为项目描述。 */
interface ProjectPremise {
  /**
   * 一句话概括：谁想要什么，以及阻碍是什么。
   * 介于 1 与 300 之间 个字符。
   * @example "An engineer sent to close the last lighthouse finds its keeper will not leave."
   */
  logline: string;
  /**
   * 一段关于故事的描述：背景设定、主要角色、核心冲突及其利害关系，不包含结局。
   * 介于 1 与 4000 之间 个字符。
   * @example "Ines has a week to shut down Vell Light before the storm season, and Tomas has kept it for forty years."
   */
  premise: string;
}
```

<details><summary>完整示例</summary>

```json
{
  "logline": "An engineer sent to close the last lighthouse finds its keeper will not leave.",
  "premise": "Ines has a week to shut down Vell Light before the storm season, and Tomas has kept it for forty years."
}
```

</details>

## StoryOutline

由以下操作提出：**保存为大纲**——把回复中的章节保存为大纲故事修订。

```ts
/** 来自专家回复的逐章大纲。会保存为 kind 为 outline 的新故事版本。 */
interface StoryOutline {
  /**
   * 大纲版本的标题。留空表示无标题。
   * 最多 200 个字符。
   * 可选——省略时默认 ""。
   * @example "Three-act outline"
   */
  title?: string;
  /**
   * 按故事顺序排列的章节，至少一个。
   * 介于 1 与 100 之间 项。
   */
  chapters: {
    /**
     * 章节标题。
     * Between 1 and 200 characters.
     * @example "Arrival at Vell"
     */
    title: string;
    /**
     * 本章发生的内容。
     * Between 1 and 4000 characters.
     * @example "Ines reaches Vell and meets Tomas, who refuses to leave; she agrees to stay until the storm passes."
     */
    summary: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "title": "Three-act outline",
  "chapters": [
    {
      "title": "Arrival at Vell",
      "summary": "Ines reaches Vell and meets Tomas, who refuses to leave; she agrees to stay until the storm passes."
    }
  ]
}
```

</details>

## BibleExtraction

由以下操作提出：**从故事提取圣经**——从章节中提出故事圣经事实和角色状态，供审阅。

```ts
/** 拟议的故事圣经：供用户审阅的事实与角色状态。应用之前不会保存任何内容。 */
interface BibleExtraction {
  /**
   * 设定事实陈述，每项一条。没有可添加的内容时为空。
   * 最多 300 项。
   * 可选——省略时默认 []。
   */
  facts?: {
    /**
     * 该事实的主题：character、relationship、power、organisation、place、object、term 或 rule。
     * @example "character"
     */
    kind: "character" | "relationship" | "power" | "organisation" | "place" | "object" | "term" | "rule";
    /**
     * 所涉及的对象，使用项目中相同的名称；若为适用于整个故事的规则则留空。
     * At most 200 characters.
     * Optional — defaults to "" when left out.
     * @example "Tomas"
     */
    subject?: string;
    /**
     * 事实内容，简短而具体。
     * Between 1 and 1000 characters.
     * @example "Has kept the light for forty years and never left the island."
     */
    text: string;
    /**
     * 开始生效的章节（数字）；从一开始就生效则填 null 或省略。
     * Optional — may be left out.
     * @example 1
     */
    fromChapter?: number | null;
    /**
     * 最后生效的章节；持续到结尾则填 null 或省略。
     * Optional — may be left out.
     * @example null
     */
    untilChapter?: number | null;
    /**
     * 仅对后续步骤绝不能违反的硬性规则填 true。
     * Optional — defaults to false when left out.
     * @example true
     */
    fixed?: boolean;
    /**
     * 当它能在画面中看到、因而也会进入图像提示词时填 true。
     * Optional — defaults to false when left out.
     * @example false
     */
    visual?: boolean;
  }[];
  /**
   * 每位角色从故事某一时点起的状态，每次变化一项。
   * 最多 300 项。
   * 可选——省略时默认 []。
   */
  states?: {
    /**
     * 角色名称，必须与项目中完全一致。
     * Between 1 and 200 characters.
     * @example "Ines"
     */
    character: string;
    /**
     * injury、look、outfit、item、location、rank、knowledge 或 other。后出现的 look、outfit、location 或 rank 会取代先前的；其他类型会保持到 untilChapter。
     * @example "item"
     */
    kind: "injury" | "look" | "outfit" | "item" | "location" | "rank" | "knowledge" | "other";
    /**
     * 状态内容。
     * Between 1 and 1000 characters.
     * @example "Carries her weather notebook everywhere."
     */
    text: string;
    /**
     * 开始生效的章节编号；从一开始就生效则填 null 或省略。
     * Optional — may be left out.
     * @example 1
     */
    fromChapter?: number | null;
    /**
     * 若在该章中途开始，则为章内场景编号（从 1 起）；否则填 null 或省略。
     * Optional — may be left out.
     * @example null
     */
    fromScene?: number | null;
    /**
     * 最后生效的章节；持续到结尾则填 null 或省略。
     * Optional — may be left out.
     * @example null
     */
    untilChapter?: number | null;
    /**
     * 当 kind 为 outfit 时：匹配的该角色服装名称。否则填 null 或省略。
     * Optional — may be left out.
     * @example null
     */
    outfit?: string | null;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "facts": [
    {
      "kind": "character",
      "subject": "Tomas",
      "text": "Has kept the light for forty years and never left the island.",
      "fromChapter": 1,
      "untilChapter": null,
      "fixed": true,
      "visual": false
    }
  ],
  "states": [
    {
      "character": "Ines",
      "kind": "item",
      "text": "Carries her weather notebook everywhere.",
      "fromChapter": 1,
      "fromScene": null,
      "untilChapter": null,
      "outfit": null
    }
  ]
}
```

</details>

## TimelineExtraction

由以下操作提出：**从故事提取时间线**——按故事时间顺序提出事件，含日期与出生，供审阅。

```ts
/** 供用户审阅的拟议故事时间线，按故事内时间顺序排列。应用之前不会保存任何内容。 */
interface TimelineExtraction {
  /**
   * 按故事世界内发生顺序排列的事件（闪回按其实际发生的时点放置），每项一条。
   * 最多 300 项。
   * 可选——省略时默认 []。
   */
  events?: {
    /**
     * event，或 birth（用于可推算角色年龄的事件）。
     * Optional — defaults to "event" when left out.
     * @example "event"
     */
    kind: "event" | "birth";
    /**
     * 事件内容，简短。
     * Between 1 and 200 characters.
     * @example "Ines arrives at Vell"
     */
    title: string;
    /**
     * 更详细的内容，可选。
     * At most 1000 characters.
     * Optional — defaults to "" when left out.
     * @example "The supply boat leaves her on the jetty in the storm."
     */
    description?: string;
    /**
     * 故事中对该时刻的称法，沿用原文用词；若未给出则留空。
     * At most 120 characters.
     * Optional — defaults to "" when left out.
     * @example "Autumn, year 3"
     */
    when?: string;
    /**
     * 全篇统一刻度的故事日序号（越晚数值越大；可用小数表示小时），若文本无法推断则为 null。
     * Optional — may be left out.
     * @example 0
     */
    day?: number | null;
    /**
     * 讲述该事件的章节编号；仅被提及的事件填 null。
     * Optional — may be left out.
     * @example 1
     */
    chapter?: number | null;
    /**
     * 该章内的场景编号（从 1 起），仅当明确划分为场景时填写；否则为 null。
     * Optional — may be left out.
     * @example null
     */
    scene?: number | null;
    /**
     * 参与者的名称，必须与项目中完全一致。
     * At most 30 items.
     * Optional — defaults to [] when left out.
     * @example ["Ines","Tomas"]
     */
    characters?: string[];
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "events": [
    {
      "kind": "event",
      "title": "Ines arrives at Vell",
      "description": "The supply boat leaves her on the jetty in the storm.",
      "when": "Autumn, year 3",
      "day": 0,
      "chapter": 1,
      "scene": null,
      "characters": [
        "Ines",
        "Tomas"
      ]
    }
  ]
}
```

</details>

## LetteringTranslation

由以下操作提出：**翻译文字**——一章的对话气泡和字幕在另一种语言中的版本，用于翻译版。

```ts
/** 同一画面的译文版中，某章节另一种语言的对白文字。 */
interface LetteringTranslation {
  /**
   * 收到的每一行都要翻译，且各自的 ref 保持不变。
   * 介于 1 与 1000 之间 项。
   */
  lines: {
    /**
     * 该行对应的 ref（如 d1、c2…）。
     * Between 1 and 20 characters.
     * @example "d1"
     */
    ref: string;
    /**
     * 译文，长度与原文大致相当，且不超过其 maxChars。
     * Between 1 and 1000 characters.
     * @example "¡Ya basta, Tomás!"
     */
    text: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "lines": [
    {
      "ref": "d1",
      "text": "¡Ya basta, Tomás!"
    }
  ]
}
```

</details>

## VideoEditPlan

由以下操作提出：**时序 → 用文字编辑**——把你的视频指示变成时间线编辑，列出供勾选、修改或拒绝。

```ts
/** 针对编辑者对视频的指令生成的时间线剪辑操作，应用前先展示供审阅。 */
interface VideoEditPlan {
  /**
   * 用一两句话说明这些剪辑的作用，或说明该指令为何无法执行。
   * 最多 500 个字符。
   * 可选——省略时默认 ""。
   * @example "Chapter 4 runs faster: its pauses are capped at 600 ms."
   */
  summary?: string;
  /**
   * 能实现该指令要求的最小剪辑集合。无法执行时为空。
   * 最多 60 项。
   */
  ops: {
    /**
     * pauses、holds、shot、card 或 scene_fades。
     * @example "pauses"
     */
    op: "pauses" | "holds" | "shot" | "card" | "scene_fades";
    /**
     * pauses、holds 或章节卡片：章节编号。null 表示整个视频。
     * Optional — defaults to null when left out.
     * @example 4
     */
    chapter?: number | null;
    /**
     * pauses：停顿的最长时长，单位为 ms。
     * Optional — defaults to null when left out.
     * @example 600
     */
    maxPauseMs?: number | null;
    /**
     * pauses：将所有停顿乘以该系数（0.7 表示缩短 30%）。
     * Optional — defaults to null when left out.
     * @example null
     */
    pauseScale?: number | null;
    /**
     * holds：每个镜头自身的最短停留时间，单位为 ms；null 表示恢复为导出设置。
     * Optional — defaults to null when left out.
     * @example null
     */
    holdMs?: number | null;
    /**
     * shot：画格的 ref，必须与数据中完全一致。
     * Optional — defaults to null when left out.
     * @example null
     */
    panel?: string | null;
    /**
     * shot：true 表示该画格不出现在视频中，false 表示正常播放。
     * Optional — defaults to null when left out.
     * @example null
     */
    disabled?: boolean | null;
    /**
     * shot：镜头运动（auto、static、pan-left、pan-right、pan-up、pan-down、push-in、pull-out）。
     * Optional — defaults to null when left out.
     * @example null
     */
    motion?: "auto" | "static" | "pan-left" | "pan-right" | "pan-up" | "pan-down" | "push-in" | "pull-out" | null;
    /**
     * shot：auto、on 或 off。
     * Optional — defaults to null when left out.
     * @example null
     */
    fade?: "auto" | "on" | "off" | null;
    /**
     * card：intro、outro 或 chapter。
     * Optional — defaults to null when left out.
     * @example null
     */
    card?: "intro" | "outro" | "chapter" | null;
    /**
     * card：卡片标题；null 表示移除该卡片。
     * Optional — defaults to null when left out.
     * @example null
     */
    title?: string | null;
    /**
     * card：标题下方的一行文字。
     * Optional — defaults to null when left out.
     * @example null
     */
    subtitle?: string | null;
    /**
     * card：停留时长，1 到 15。
     * Optional — defaults to null when left out.
     * @example null
     */
    seconds?: number | null;
    /**
     * scene_fades：true 表示在场景切换处淡出到黑场。
     * Optional — defaults to null when left out.
     * @example null
     */
    on?: boolean | null;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "summary": "Chapter 4 runs faster: its pauses are capped at 600 ms.",
  "ops": [
    {
      "op": "pauses",
      "chapter": 4,
      "maxPauseMs": 600,
      "pauseScale": null,
      "holdMs": null,
      "panel": null,
      "disabled": null,
      "motion": null,
      "fade": null,
      "card": null,
      "title": null,
      "subtitle": null,
      "seconds": null,
      "on": null
    }
  ]
}
```

</details>

## ContinuityReport

由以下操作提出：**检查连续性**——一章与故事圣经及相邻章节的矛盾，以及每条固定规则的判定。

```ts
/** 在某一章节中发现的矛盾，以及对故事圣经每条固定规则的判定。 */
interface ContinuityReport {
  /**
   * 与圣经或相邻章节的每一处矛盾。没有矛盾时为空。
   * 最多 200 项。
   * 可选——省略时默认 []。
   */
  findings?: {
    /**
     * high（违反固定规则或明显错误）、medium（很可能错误）或 low（存疑或轻微）。
     * @example "high"
     */
    severity: "high" | "medium" | "low";
    /**
     * 用一句话指出涉及谁以及错在哪里。
     * Between 1 and 1000 characters.
     * @example "Tomas lights the lamp with a match, but the bible says the lamp is electric."
     */
    message: string;
    /**
     * 来自提示词的画格（p<page>.<panel>）或旁白行（n<number>）ref，或 'scene N'、'chapter'。
     * At most 40 characters.
     * Optional — defaults to "chapter" when left out.
     * @example "p2.3"
     */
    where?: string;
    /**
     * 有问题的节拍、台词或对白，简短且逐字引用。
     * At most 1000 characters.
     * Optional — defaults to "" when left out.
     * @example "Tomas strikes a match."
     */
    quote?: string;
    /**
     * 所矛盾的圣经 ref（R1、F2、S4）；若矛盾来自相邻章节则为 null。
     * Optional — defaults to null when left out.
     * @example "R1"
     */
    against?: string | null;
    /**
     * 该圣经条目的文本，或相邻章节的相关表述。
     * At most 1000 characters.
     * Optional — defaults to "" when left out.
     * @example "(rule) The lamp is electric."
     */
    evidence?: string;
  }[];
  /**
   * 对提示词中每条固定规则（R<n>）各给出一个判定。
   * 最多 200 项。
   * 可选——省略时默认 []。
   */
  rules?: {
    /**
     * 该固定规则的 ref。
     * Between 1 and 40 characters.
     * @example "R1"
     */
    rule: string;
    /**
     * fail（此处已违反）、warn（可能违反）或 pass（成立或未涉及）。
     * @example "fail"
     */
    verdict: "pass" | "warn" | "fail";
    /**
     * 针对 warn 和 fail 给出简短的判定理由。
     * At most 1000 characters.
     * Optional — defaults to "" when left out.
     * @example "Panel p2.3 shows a match."
     */
    note?: string;
  }[];
}
```

<details><summary>完整示例</summary>

```json
{
  "findings": [
    {
      "severity": "high",
      "message": "Tomas lights the lamp with a match, but the bible says the lamp is electric.",
      "where": "p2.3",
      "quote": "Tomas strikes a match.",
      "against": "R1",
      "evidence": "(rule) The lamp is electric."
    }
  ],
  "rules": [
    {
      "rule": "R1",
      "verdict": "fail",
      "note": "Panel p2.3 shows a match."
    }
  ]
}
```

</details>

## AgentPlan

由以下操作提出：**代理 → 开始**——项目代理针对你的目标的计划，执行前展示供批准。

```ts
/** 你为所给目标制定的计划，会展示给用户，在任何执行开始前获得批准。 */
interface AgentPlan {
  /**
   * 你将要做什么、以及不会碰什么，用两三句话说明。
   * 介于 1 与 2000 之间 个字符。
   * @example "Read the project's health and narration findings, then rewrite the repeated narration lines. The art is left as it is."
   */
  summary: string;
  /**
   * 按顺序排列的步骤，最多 20 个。
   * 介于 1 与 20 之间 项。
   */
  steps: {
    /**
     * 一个步骤，以用户应读到的方式表述。
     * Between 1 and 300 characters.
     * @example "Find the repeated narration lines"
     */
    title: string;
    /**
     * 该步骤会调用的工具，使用目录中的名称。
     * At most 10 items.
     * Optional — defaults to [] when left out.
     * @example ["get_narration_qa","propose_narration_fix"]
     */
    tools?: string[];
  }[];
  /**
   * 该计划在提供商额度上的花费；不花费任何额度时为 null。
   * 可选——省略时默认 null。
   * @example 0.4
   */
  estimatedCostUsd?: number | null;
  /**
   * 可能出错或需要用户注意的事项；没有则为空。
   * 最多 1000 个字符。
   * 可选——省略时默认 ""。
   * @example ""
   */
  risks?: string;
}
```

<details><summary>完整示例</summary>

```json
{
  "summary": "Read the project's health and narration findings, then rewrite the repeated narration lines. The art is left as it is.",
  "steps": [
    {
      "title": "Find the repeated narration lines",
      "tools": [
        "get_narration_qa",
        "propose_narration_fix"
      ]
    }
  ],
  "estimatedCostUsd": 0.4,
  "risks": ""
}
```

</details>

## AgentStep

由以下操作提出：**代理**，已批准计划的每一步——下一次工具调用，或带总结的完成。

```ts
/** 你朝目标迈出的下一步：一次工具调用，或 done。 */
interface AgentStep {
  /**
   * 为什么这是下一步，用一两句话说明。用户会看到它。
   * 最多 2000 个字符。
   * 可选——省略时默认 ""。
   * @example "The plan starts from the health report."
   */
  thought?: string;
  /**
   * 现在要调用的那一个工具；已完成时为 null。
   * 可选——省略时默认 null。
   */
  action?: {
    /**
     * 目录中的工具名称，或 describe_tools。
     * Between 1 and 80 characters.
     * @example "get_project_health"
     */
    tool: string;
    /**
     * 该工具的参数，需符合其输入 schema。
     * Optional — defaults to {} when left out.
     * @example {"projectId":"1b2c3d4e-0000-4000-8000-000000000000"}
     */
    arguments?: Record<string, unknown>;
  } | null;
  /**
   * 当目标已达成或无法继续时为 true；此时 action 留为 null。
   * 可选——省略时默认 false。
   * @example false
   */
  done?: boolean;
  /**
   * 完成时：做了什么，以及还剩什么留给用户。否则为空。
   * 最多 4000 个字符。
   * 可选——省略时默认 ""。
   * @example ""
   */
  summary?: string;
}
```

<details><summary>完整示例</summary>

```json
{
  "thought": "The plan starts from the health report.",
  "action": {
    "tool": "get_project_health",
    "arguments": {
      "projectId": "1b2c3d4e-0000-4000-8000-000000000000"
    }
  },
  "done": false,
  "summary": ""
}
```

</details>
