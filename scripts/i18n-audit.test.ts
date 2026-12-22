import { expect, test } from "bun:test";
import { scanContent } from "./i18n-audit.ts";

test("scanContent reports array, ternary, helper-argument and single-word JSX text", () => {
  const sample = [
    'import { t } from "./i18n";',
    'const headings = ["Text in", "Text out"];',
    'const hint = ok ? "It works" : "It failed";',
    'const node = text("name", "Name");',
    "const view = <span>{a} of {b}</span>;",
    'const done = t("already.translated");',
  ].join("\n");
  const hits = scanContent("apps/web/src/features/demo/Demo.tsx", sample);
  const joined = hits.join("\n");
  expect(joined).toContain("Text in");
  expect(joined).toContain("It works");
  expect(joined).toContain("Name");
  expect(joined).toContain("of");
  expect(joined).not.toContain("already.translated");
});
