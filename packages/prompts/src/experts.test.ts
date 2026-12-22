import { expect, test } from "bun:test";
import { BUILTIN_EXPERTS, expertChatV3, findBuiltinExpert, splitImagePrompt } from "./experts.ts";

test("only the image prompt's own line goes to the image generator", () => {
  // Overlay text written after the prompt stays in the reply instead of being drawn.
  expect(
    splitImagePrompt("Concept A.\n\nIMAGE PROMPT: a keeper on the rocks at night\n\nTEXT OVERLAY: LUCK -99"),
  ).toEqual({
    text: "Concept A.\n\nTEXT OVERLAY: LUCK -99",
    imagePrompt: "a keeper on the rocks at night",
  });
  // A bold marker on its own line: the prompt is the paragraph after it.
  expect(
    splitImagePrompt("Pick B.\n\n**IMAGE PROMPT:**\nclose-up of a hero lit by a burning letter\n\nNotes after."),
  ).toEqual({
    text: "Pick B.\n\nNotes after.",
    imagePrompt: "close-up of a hero lit by a burning letter",
  });
  expect(splitImagePrompt("No image here.")).toEqual({ text: "No image here.", imagePrompt: null });
});

test("the v3 frame is Chinese: sets the language, says the project is a summary, and binds the art style", () => {
  const [system] = expertChatV3.build({
    expertPrompt: "你是一名测试专家。",
    project: { title: "Vell", language: "ko" },
    wantImage: true,
    history: [{ role: "user", content: "hi" }],
  });
  const text = system!.content;
  expect(text.startsWith("[template:expert-chat-v3]")).toBe(true);
  expect(text).toContain("project_data.language");
  expect(text).toContain("它是摘要");
  expect(text).toContain("project_data.artStyle");
  expect(text).toContain("最后一行写成单独一行");
  expect(text).toContain("你的角色：\n你是一名测试专家。");
  expect(text).toContain("IMAGE PROMPT:");
});

test("the built-in experts carry the audit's fixes in Chinese", () => {
  const prompt = (key: string) => findBuiltinExpert(key)!.systemPrompt;
  expect(prompt("thumbnail-designer")).toContain("为你的 PRIMARY PICK 撰写它的图像提示词");
  expect(prompt("thumbnail-designer")).toContain("必须是回复的最后一行");
  expect(prompt("character-designer")).toContain("APP FORMAT");
  expect(prompt("character-designer")).toContain("绘制一个清晰的视角");
  expect(prompt("world-builder")).toContain("APP FORMAT");
  expect(prompt("beta-reader")).toContain("读摘要不等于读章节");
  expect(prompt("channel-strategist")).toContain("你无法浏览");
  expect(prompt("channel-strategist")).not.toContain("Verify current platform information");
  expect(BUILTIN_EXPERTS).toHaveLength(10);
});

test("splitImagePrompt stays fast on a long run of trimmed characters", () => {
  const t = performance.now();
  const r = splitImagePrompt(`IMAGE PROMPT: ${"\t".repeat(50_000)}a city${"*".repeat(50_000)}`);
  expect(performance.now() - t).toBeLessThan(500);
  expect(r.imagePrompt).toBe("a city");
});
