import { describe, expect, test } from "bun:test";
import { schemaFromPrompt } from "./answer-format.ts";

describe("schemaFromPrompt reads both the English and the Chinese answer-format line", () => {
  const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"] };
  test("English prompts", () => {
    const prompt = `Some rules.\n\nRespond with ONE JSON object only (no markdown, no commentary) matching the Widget JSON schema:\n${JSON.stringify(schema)}`;
    expect(schemaFromPrompt(prompt)).toEqual({ name: "Widget", schema });
  });
  test("Chinese prompts", () => {
    const prompt = `一些规则。\n\n只输出一个 JSON 对象（不要 markdown，不要注释），必须符合 Widget JSON schema：\n${JSON.stringify(schema)}`;
    expect(schemaFromPrompt(prompt)).toEqual({ name: "Widget", schema });
  });
  test("a prompt with no answer format yields null", () => {
    expect(schemaFromPrompt("just text")).toBeNull();
  });
});
