// Regenerates docs/ANSWER_FORMATS.md from the answer schemas and their field docs.
import { answerReferenceMarkdown, answerReferenceMarkdownZh } from "../packages/schemas/src/answer-reference.ts";

await Bun.write(new URL("../docs/ANSWER_FORMATS.md", import.meta.url), answerReferenceMarkdown());
await Bun.write(new URL("../docs/zh-CN/ANSWER_FORMATS.md", import.meta.url), answerReferenceMarkdownZh());
console.log("wrote docs/ANSWER_FORMATS.md and docs/zh-CN/ANSWER_FORMATS.md");
