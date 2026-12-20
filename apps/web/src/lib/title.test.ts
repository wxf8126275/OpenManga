import { expect, test } from "bun:test";
import { documentTitle } from "./title.ts";

test("page, project and app name, in that order", () => {
  expect(documentTitle("Cast", { title: "Night Bus", film: false })).toBe("Cast · Night Bus · OpenManga");
});

test("outside a project only the page is named", () => {
  expect(documentTitle("Projects")).toBe("Projects · OpenManga");
  expect(documentTitle(undefined)).toBe("OpenManga");
});

test("film projects keep the caller's already-localized label", () => {
  const film = { title: "Night Bus", film: true };
  expect(documentTitle("Shots", film)).toBe("Shots · Night Bus · OpenManga");
  expect(documentTitle("Cast", film)).toBe("Cast · Night Bus · OpenManga");
});
