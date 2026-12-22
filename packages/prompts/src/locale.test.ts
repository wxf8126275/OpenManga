import { expect, test } from "bun:test";
import type { TemplateLocale } from "./locale.ts";
import { isChineseLanguage, pickLocale, pickTemplate } from "./locale.ts";

const en: { name: string; version: number; system: string; locale: TemplateLocale } = {
  name: "x",
  version: 1,
  system: "English",
  locale: "en",
};
const zh: { name: string; version: number; system: string; locale: TemplateLocale } = {
  name: "x",
  version: 2,
  system: "中文",
  locale: "zh",
};

test("isChineseLanguage accepts zh and its region/script forms only", () => {
  expect(isChineseLanguage("zh")).toBe(true);
  expect(isChineseLanguage("zh-CN")).toBe(true);
  expect(isChineseLanguage("zh_CN")).toBe(true);
  expect(isChineseLanguage("zh-Hant")).toBe(true);
  expect(isChineseLanguage("en")).toBe(false);
  expect(isChineseLanguage("ja")).toBe(false);
  expect(isChineseLanguage(null)).toBe(false);
  expect(isChineseLanguage(undefined)).toBe(false);
});

test("pickLocale maps a project language to the template locale to use", () => {
  expect(pickLocale("zh-CN")).toBe("zh");
  expect(pickLocale("en-US")).toBe("en");
  expect(pickLocale(null)).toBe("en");
});

test("pickTemplate chooses the matching locale and falls back to English", () => {
  expect(pickTemplate(en, zh, "zh-CN")).toBe(zh);
  expect(pickTemplate(en, zh, "en")).toBe(en);
  expect(pickTemplate(en, null, "zh")).toBe(en);
  expect(pickTemplate(en, zh, undefined)).toBe(en);
});

test("templatesFor returns the Chinese set for zh and the English set otherwise", async () => {
  const { templatesFor } = await import("./locale-templates.ts");
  const zh = templatesFor("zh-CN");
  const en = templatesFor("en-US");
  expect(zh.storyAnalysis.version).toBe(4);
  expect(en.storyAnalysis.version).toBe(3);
  expect(zh.narration.version).toBe(7);
  expect(en.narration.version).toBe(6);
  expect(zh.chapterPlanning.version).toBe(8);
  expect(en.chapterPlanning.version).toBe(7);
  expect(zh.panelPrompts.version).toBe(6);
  expect(en.panelPrompts.version).toBe(5);
  expect(zh.panelCheck.version).toBe(4);
  expect(en.panelCheck.version).toBe(3);
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    expect(en[key].name).toBe(zh[key].name);
  }
});

test("imageTemplatesFor returns the Chinese set for zh and the English set otherwise", async () => {
  const { imageTemplatesFor } = await import("./locale-templates.ts");
  const zh = imageTemplatesFor("zh-CN");
  const en = imageTemplatesFor("en-US");
  expect(zh.panelGeneration.version).toBe(16);
  expect(en.panelGeneration.version).toBe(15);
  expect(zh.characterReference.version).toBe(6);
  expect(en.characterReference.version).toBe(5);
  expect(zh.cover.version).toBe(5);
  expect(en.cover.version).toBe(4);
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    expect(en[key].name).toBe(zh[key].name);
  }
});
