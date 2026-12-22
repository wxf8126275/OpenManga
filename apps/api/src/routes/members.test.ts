import { expect, test } from "bun:test";
import { normalizeServerLang } from "@openmanga/domain";
import { inviteEmail } from "./members.ts";

test("inviteEmail writes English by default and Chinese for zh", () => {
  const en = inviteEmail({
    inviter: "Mina",
    project: "Night Bus",
    role: "editor",
    url: "https://example.test/invite/abc",
    lang: normalizeServerLang("en-US"),
  });
  expect(en.subject).toContain("Mina");
  expect(en.text).toContain("https://example.test/invite/abc");
  expect(en.text).toContain("an editor");

  const zh = inviteEmail({
    inviter: "Mina",
    project: "夜班巴士",
    role: "viewer",
    url: "https://example.test/invite/abc",
    lang: normalizeServerLang("zh-CN"),
  });
  expect(zh.text).toContain("夜班巴士");
  expect(zh.subject).toContain("Mina");
  expect(zh.text).toContain("https://example.test/invite/abc");
  expect(zh.text).toContain("查看者");
  expect(zh.text).not.toContain("Open this link");
});
