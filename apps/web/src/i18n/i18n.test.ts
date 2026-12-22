import { expect, test } from "bun:test";
import { en } from "./en.ts";
import { detectLang, normalizeLang, translate } from "./index.tsx";
import { zh } from "./zh.ts";

test("en and zh have identical keys, placeholder sets and plural shapes", () => {
  expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
  const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const key of Object.keys(en) as (keyof typeof en)[]) {
    const a = en[key];
    const b = zh[key];
    expect(typeof a).toBe(typeof b);
    if (typeof a === "string") {
      expect(placeholders(a)).toEqual(placeholders(b as string));
    } else {
      expect(placeholders(a.one)).toEqual(placeholders((b as { one: string }).one));
      expect(placeholders(a.other)).toEqual(placeholders((b as { other: string }).other));
    }
  }
});

test("translate interpolates, pluralizes and keeps missing placeholders", () => {
  expect(translate("en", "common.itemsCount", { count: 1 })).toBe("1 item");
  expect(translate("en", "common.itemsCount", { count: 3 })).toBe("3 items");
  expect(translate("zh", "common.itemsCount", { count: 3 })).toBe("3 项");
  expect(translate("en", "common.deleteConfirm", { name: "Night Bus" })).toContain("Night Bus");
  expect(translate("en", "common.deleteConfirm", {})).toContain("{name}");
});

test("detectLang picks zh for any zh prefix, en otherwise", () => {
  expect(detectLang(["zh-CN", "en-US"])).toBe("zh");
  expect(detectLang(["zh-Hans"])).toBe("zh");
  expect(detectLang(["en-US"])).toBe("en");
  expect(detectLang(["ja-JP"])).toBe("en");
  expect(detectLang([])).toBe("en");
  expect(normalizeLang("zh")).toBe("zh");
  expect(normalizeLang("fr")).toBeNull();
});

test("serverText translates stored server messages for the current language", async () => {
  const { serverText, setLangForTest } = await import("./index.tsx");
  setLangForTest("zh");
  expect(serverText("Chapter no longer exists")).toBe("章节已不存在");
  expect(serverText("A message nobody translated")).toBe("A message nobody translated");
  expect(serverText(null)).toBe("");
  setLangForTest("en");
  expect(serverText("Chapter no longer exists")).toBe("Chapter no longer exists");
});
