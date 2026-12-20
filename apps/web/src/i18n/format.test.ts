import { expect, test } from "bun:test";
import { formatDate, formatNumber, formatRelative, localeFor } from "./format.ts";

test("locale and Intl formatters follow the interface language", () => {
  expect(localeFor("zh")).toBe("zh-CN");
  expect(localeFor("en")).toBe("en-US");
  expect(formatNumber(12345, "en")).toBe("12,345");
  expect(formatDate("2026-12-19T12:00:00Z", "en", { month: "long", day: "numeric", timeZone: "UTC" })).toContain(
    "December",
  );
  expect(formatDate("2026-12-19T12:00:00Z", "zh", { month: "long", day: "numeric", timeZone: "UTC" })).toContain(
    "12月",
  );
  expect(formatRelative(Date.now() - 120_000, "en")).toContain("minute");
  expect(formatRelative(Date.now() - 120_000, "zh")).toContain("分钟");
});
