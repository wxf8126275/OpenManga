import { expect, test } from "bun:test";
import { localizeIssue, localizeServerMessage, normalizeServerLang } from "./server-messages.ts";

test("normalizeServerLang recognizes zh prefixes and defaults to en", () => {
  expect(normalizeServerLang("zh-CN")).toBe("zh");
  expect(normalizeServerLang("zh")).toBe("zh");
  expect(normalizeServerLang("en-US")).toBe("en");
  expect(normalizeServerLang("fr-FR")).toBe("en");
  expect(normalizeServerLang(null)).toBe("en");
});

test("localizeServerMessage translates exact and dynamic messages and falls back to English", () => {
  expect(localizeServerMessage("Chapter not found", "zh")).toBe("未找到章节");
  expect(localizeServerMessage("Please sign in", "zh")).toBe("请先登录");
  expect(localizeServerMessage("You do not have permission to do that", "zh")).toBe("你没有权限执行此操作");
  expect(localizeServerMessage("Something went wrong. Please try again.", "zh")).toBe("出了点问题，请重试。");
  expect(localizeServerMessage("Chapter no longer exists", "zh")).not.toBe("Chapter no longer exists");
  expect(localizeServerMessage("Panel no longer exists", "zh")).not.toBe("Panel no longer exists");
  expect(localizeServerMessage("Completely unknown message", "zh")).toBe("Completely unknown message");
  expect(localizeServerMessage("Please sign in", "en")).toBe("Please sign in");
});

test("localizeIssue translates common validation messages", () => {
  expect(localizeIssue("Invalid input", "zh")).toBe("输入无效");
  expect(localizeIssue("Required", "zh")).toBe("必填");
  expect(localizeIssue("Expected string, received number", "zh")).toBe("应为 string，实际为 number");
  expect(localizeIssue("Unknown issue", "zh")).toBe("Unknown issue");
});

test("unknown nouns are left in English rather than half-translated", () => {
  expect(localizeServerMessage("Widget not found", "zh")).toBe("Widget not found");
  expect(localizeServerMessage("Invalid gadget", "zh")).toBe("Invalid gadget");
  expect(localizeServerMessage("Invalid username/email or password", "zh")).toBe("用户名/邮箱或密码不正确");
  expect(localizeServerMessage("Job not found", "zh")).toBe("未找到任务");
});
