import { expect, test } from "bun:test";
import { BUILTIN_STYLE_PRESETS, EXPORT_TARGETS, PRODUCTION_PRESETS } from "@openmanga/domain/browser";
import { IMAGE_ASPECTS } from "@openmanga/schemas";
import {
  describeShotRunLocalized,
  exportTargetCopy,
  imageAspectLabel,
  localizedLanguageName,
  productionPresetCopy,
  stylePresetName,
} from "./labels.ts";

test("built-in shared labels and notes are translated in Chinese and keep English values", () => {
  for (const t of EXPORT_TARGETS) {
    expect(exportTargetCopy(t, "en").label).toBe(t.label);
    expect(exportTargetCopy(t, "zh").label).not.toBe("");
    expect(exportTargetCopy(t, "zh").notes).toHaveLength(t.notes.length);
  }
  for (const a of IMAGE_ASPECTS) expect(imageAspectLabel(a.key, "zh")).not.toBe("");
  for (const p of PRODUCTION_PRESETS) {
    expect(productionPresetCopy(p, "en").name).toBe(p.name);
    expect(productionPresetCopy(p, "zh").description).not.toBe("");
  }
  for (const p of BUILTIN_STYLE_PRESETS) expect(stylePresetName(p, "zh")).not.toBe("");
});

test("custom names fall back to the source value; language names localize", () => {
  expect(stylePresetName({ key: "custom-1", name: "我的风格" }, "en")).toBe("我的风格");
  expect(productionPresetCopy({ key: "custom", name: "Custom", description: "Mine" } as never, "zh")).toEqual({
    name: "Custom",
    description: "Mine",
  });
  expect(localizedLanguageName("en", "zh")).not.toBe("en");
  expect(localizedLanguageName("zh", "en")).toContain("Chinese");
  expect(
    describeShotRunLocalized(
      { kind: "size", shotType: "medium", cameraAngle: null, panelIds: ["a", "b", "c", "d"] },
      "zh",
    ),
  ).not.toContain("shots in a row");
});
