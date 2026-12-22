import { expect, test } from "bun:test";
import { cliLang, cliText } from "./cli-lang.ts";

test("cliLang reads OM_LANG first, then LANG, defaulting to en", () => {
  expect(cliLang({ OM_LANG: "zh" })).toBe("zh");
  expect(cliLang({ LANG: "zh_CN.UTF-8" })).toBe("zh");
  expect(cliLang({ LANG: "en_US.UTF-8" })).toBe("en");
  expect(cliLang({ OM_LANG: "en", LANG: "zh_CN.UTF-8" })).toBe("en");
  expect(cliLang({})).toBe("en");
});

test("cliText picks the Chinese line for zh and keeps the English otherwise", () => {
  expect(cliText({ OM_LANG: "zh" }, { en: "Admin created: {name}", zh: "已创建管理员：{name}" }, { name: "amy" })).toBe(
    "已创建管理员：amy",
  );
  expect(cliText({}, { en: "Admin created: {name}", zh: "已创建管理员：{name}" }, { name: "amy" })).toBe(
    "Admin created: amy",
  );
});
