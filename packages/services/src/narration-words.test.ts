import { expect, test } from "bun:test";
import { voicedWords } from "./narration-lint.ts";
import { wordsByChapter } from "./narration-words.ts";

test("wordsByChapter counts Chinese at spoken words and English by whitespace", () => {
  const rows = [
    { chapterId: "c1", text: "这是一个没有空格的句子" },
    { chapterId: "c1", text: "第二章" },
    { chapterId: "c2", text: "one two three" },
    { chapterId: "c2", text: "" },
  ];
  const zh = wordsByChapter(rows, "zh");
  expect(zh.get("c1")).toBe(
    Math.round([..."这是一个没有空格的句子"].length / 2) + Math.round([..."第二章"].length / 2),
  );
  const en = wordsByChapter(rows, "en");
  expect(en.get("c2")).toBe(3);
});

test("voicedWords counts Chinese by spoken words", () => {
  expect(voicedWords([{ text: "这是一个没有空格的句子" }], "zh")).toBe(
    Math.round([..."这是一个没有空格的句子"].length / 2),
  );
  expect(voicedWords([{ text: "one two three" }], "en")).toBe(3);
});
