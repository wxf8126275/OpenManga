import { expect, test } from "bun:test";
import { exportChapterLabel, exportChapterTitle, exportLabel, exportPanelName } from "./export-labels.ts";

test("export labels follow the project language and keep unknown keys", () => {
  expect(exportLabel("contents", "zh")).toBe("目录");
  expect(exportLabel("contents", "en")).toBe("Contents");
  expect(exportLabel("background", "zh-CN")).toBe("背景");
  expect(exportLabel("frame", "zh")).toBe("边框");
  expect(exportLabel("effectsGroup", "en")).toBe("Effects");
  expect(exportLabel("captionsGroup", "en")).toBe("Captions");
  expect(exportLabel("guide", "zh")).toBe("构图参考");
  expect(exportLabel("guide", "en")).toBe("Layout guide");
  expect(exportLabel("panels", "ja")).toBe("Panels");
  expect(exportLabel("not-a-key" as never, "zh")).toBe("not-a-key");
});

test("panel and chapter names are Chinese for zh and unchanged for en", () => {
  expect(exportPanelName(3, "zh")).toBe("分镜 3");
  expect(exportPanelName(3, "en")).toBe("Panel 3");
  expect(exportChapterTitle(2, "The Gate", "zh")).toBe("第 2 章：The Gate");
  expect(exportChapterTitle(2, "The Gate", "en")).toBe("Chapter 2: The Gate");
  expect(exportChapterLabel(2, "zh")).toBe("第 2 章");
  expect(exportChapterLabel(2, "en")).toBe("Chapter 2");
  expect(exportLabel("untitled", "zh")).toBe("未命名");
  expect(exportLabel("untitled", "en")).toBe("Untitled");
});
