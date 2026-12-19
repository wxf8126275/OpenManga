# 中文内容支持 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让中文故事能完整走通 OpenManga 的内容生产链路：中文对白/旁白/标题在编辑器与导出中正确渲染，中文旁白断句与字数统计正确，中文烧录字幕可用，本地 Kokoro 能说中文。

**Architecture:** 随仓库分发一份 Noto Sans SC（Web 与 Worker 镜像共用同一文件），在 domain 统一字体清单/字体栈与 CJK 文本度量/断行/分词，然后让编辑器、合成、印刷、ASS 字幕、旁白分段、旁白 QA、时长预算全部复用这些共享原语；最后补 Kokoro 中文音色。

**Tech Stack:** Bun + TypeScript（strict）、React/Konva、sharp/libvips(SVG)、ffmpeg/libass(ASS)、Kokoro(misaki)、bun:test、Biome。

**Spec:** `docs/superpowers/specs/2026-12-19-chinese-content-support-design.md`

## Global Constraints

- 仅用 Bun；不要用 npm/pnpm/yarn。测试命令：`bun test <paths>`；类型检查：`bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit`；格式：`bunx biome check .`。
- 默认字体保持 `Comic Neue` / `DejaVu Sans`，新增 `Noto Sans SC`，不改已有英文项目的默认外观。
- 纯英文输入的 `measureText` / `wrapText` / `splitSentences` / `segmentNarration` / `captionChunks` 输出必须与改动前一致（已有测试是契约）。
- 字体族名统一为 `Noto Sans SC`；字体文件来自 `notofonts/noto-cjk` 的 `Sans/SubsetOTF/SC/`（OFL 1.1，已有 `licenses/OFL-1.1.txt`）。
- `CAPTION_FONTLESS_LANGUAGES` 只移除 `zh`，保留 `ja/ko/hi/th`。
- 范围仅简体普通话（`zh`/`zh-CN`）；不做 UI i18n、不做上传字体、不改 Prompt。
- **提交：用户未明确要求 git commit 前不要提交**；下文各任务的 Commit 步骤仅在用户要求提交时执行。

## Review Focus

- 中文气泡里混有英文单词/数字/URL：整词不被拦腰折断，行宽不超框（Task 2）。
- 中文长旁白超过 `maxChars` 且没有空格/comma：不得丢字，每段 ≤ max（Task 3）。
- 中文文本用于字幕/标题时从不产生行首标点（`。，、！？」`），且 `two_line` 字幕断行后仍无多余空格（Task 2/7）。
- 项目语言是 `zh-CN` / `ZH` 等变体时，旁白词数、字幕白名单、字体选择都按 CJK 处理（Task 4/7）。
- 中文旁白 QA（重复开头、相似度、人名、复述对白）在无空格中文上能给出结果且不误报相邻无关句（Task 5）。

---

### Task 1: 字体资源、共享字体栈、镜像与许可证

**Files:**
- Create: `apps/web/public/fonts/NotoSansSC-Regular.otf`, `apps/web/public/fonts/NotoSansSC-Bold.otf`
- Modify: `packages/domain/src/lettering.ts`
- Modify: `apps/web/src/styles/app.css`
- Modify: `apps/web/src/features/pages/editor/shapes.tsx:30`
- Modify: `apps/web/src/features/pages/editor/LetteringTab.tsx:306-310`
- Modify: `apps/web/src/features/project/SettingsPage.tsx:447`
- Modify: `packages/services/src/compose.ts:64`（其余硬编码字体栈在 Task 6 处理）
- Modify: `apps/worker/src/lib/print.ts:8`
- Modify: `packages/services/src/provenance.ts:29-32`
- Modify: `deploy/docker/app.Dockerfile:32-34`
- Test: `packages/domain/src/domain.test.ts`

**Interfaces:**
- Produces（`packages/domain/src/lettering.ts`，经 `@openmanga/domain/browser` 导出）:
  - `export const CJK_FONT = "Noto Sans SC"`
  - `export const LETTERING_FONTS = ["Comic Neue", "DejaVu Sans", "Noto Sans SC"] as const`
  - `export function fontStack(font: string): string` — 首项为 `font`，按 `Comic Neue`、`DejaVu Sans`、`Noto Sans SC` 去重补全，每项用单引号，结尾 `sans-serif`。

- [ ] **Step 1: 获取字体并确认 family 名**

```bash
curl -fL -o apps/web/public/fonts/NotoSansSC-Regular.otf https://github.com/notofonts/noto-cjk/raw/main/Sans/SubsetOTF/SC/NotoSansSC-Regular.otf
curl -fL -o apps/web/public/fonts/NotoSansSC-Bold.otf https://github.com/notofonts/noto-cjk/raw/main/Sans/SubsetOTF/SC/NotoSansSC-Bold.otf
fc-scan --format "%{family}\n" apps/web/public/fonts/NotoSansSC-Regular.otf
```
Expected: 输出含 `Noto Sans SC`，两文件各约 8.3 MB。

- [ ] **Step 2: 写失败测试**

在 `packages/domain/src/domain.test.ts` 顶部导入 `fontStack, LETTERING_FONTS, CJK_FONT`（来自 `./lettering.ts`），新增：

```ts
test("lettering fonts include the bundled CJK face and build a deduped stack", () => {
  expect(CJK_FONT).toBe("Noto Sans SC");
  expect([...LETTERING_FONTS]).toEqual(["Comic Neue", "DejaVu Sans", "Noto Sans SC"]);
  expect(fontStack("Comic Neue")).toBe("'Comic Neue', 'DejaVu Sans', 'Noto Sans SC', sans-serif");
  expect(fontStack("Noto Sans SC")).toBe("'Noto Sans SC', 'Comic Neue', 'DejaVu Sans', sans-serif");
  expect(fontStack("Broken'Face")).toBe("'BrokenFace', 'Comic Neue', 'DejaVu Sans', 'Noto Sans SC', sans-serif");
});
```

- [ ] **Step 3: 运行测试确认失败**

Run: `bun test packages/domain/src/domain.test.ts -t "lettering fonts"`
Expected: FAIL（`fontStack` / `CJK_FONT` 未导出）。

- [ ] **Step 4: 实现字体常量与接入**

1. `packages/domain/src/lettering.ts`：新增 `CJK_FONT`、`LETTERING_FONTS`、`fontStack`（`font.replace(/'/g, "")`，去重，格式如上测试）。
2. `apps/web/src/styles/app.css`：加两个 `@font-face`，Family `"Noto Sans SC"`，`src: url("/app/fonts/NotoSansSC-Regular.otf") format("opentype")`（400）与 `NotoSansSC-Bold.otf`（700）。
3. `apps/web/src/features/pages/editor/shapes.tsx`：删除本地 `FONT_STACK`，改用导入的 `fontStack`。
4. `apps/web/src/features/pages/editor/LetteringTab.tsx`：下拉 `options` 由 `LETTERING_FONTS.map(...)` 渲染。
5. `apps/web/src/features/project/SettingsPage.tsx`：`const FONTS = LETTERING_FONTS;`（或直接用映射），保留原有选择器渲染。
6. `packages/services/src/compose.ts`：`const FONT_STACK = fontStack;` 或直接把 `FONT_STACK(...)` 替换为 `fontStack(...)`（导入 `fontStack`）。
7. `apps/worker/src/lib/print.ts`：`const PRINT_FONT = fontStack("DejaVu Sans");`（导入 `fontStack`）。
8. `packages/services/src/provenance.ts`：`FONT_LICENCES` 增加 `"Noto Sans SC": "SIL Open Font License 1.1"`。
9. `deploy/docker/app.Dockerfile` runtime 阶段，在现有 apt/fc-cache RUN 之后加：
   ```dockerfile
   COPY apps/web/public/fonts/NotoSansSC-Regular.otf apps/web/public/fonts/NotoSansSC-Bold.otf /usr/local/share/fonts/
   RUN fc-cache -f
   ```

- [ ] **Step 5: 运行测试、类型检查与 lint**

Run: `bun test packages/domain apps/worker apps/web && bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit && bunx biome check .`
Expected: 全绿。

- [ ] **Step 6: Commit（仅在用户要求提交时）**

```bash
git add apps/web/public/fonts apps/web/src/styles/app.css packages/domain/src/lettering.ts \
  apps/web/src/features/pages/editor/shapes.tsx apps/web/src/features/pages/editor/LetteringTab.tsx \
  apps/web/src/features/project/SettingsPage.tsx packages/services/src/compose.ts packages/services/src/provenance.ts \
  apps/worker/src/lib/print.ts deploy/docker/app.Dockerfile packages/domain/src/domain.test.ts
git commit -m "feat: bundle Noto Sans SC for Chinese lettering"
```

---

### Task 2: CJK 文本度量、断行与按字符换行原语

**Files:**
- Modify: `packages/domain/src/text.ts`
- Test: `packages/domain/src/domain.test.ts`

**Interfaces:**
- Produces（`@openmanga/domain/browser` 导出）:
  - `export function isCjkChar(ch: string): boolean`
  - `export function hasCjk(text: string): boolean`
  - `export function breakUnits(text: string): string[]` — 保持原文可无损拼接的原子序列：空白 run、单个 CJK 字符、连续非 CJK 非空白串。
  - `export function wrapByChars(text: string, perLine: number, maxLines: number): string[]` — 按「字符宽度单位」贪心换行；CJK 单位宽 1，拉丁词宽 `word.length`；行首禁则标点附着上一单元；超过 `maxLines` 时剩余并入最后一行（保持 `compose.ts` 旧 `wrapWords` 语义）；CJK 之间不插空格，拉丁词之间插一个空格。
- Consumes: 无（本任务只依赖自身）。

- [ ] **Step 1: 写失败测试**

在 `packages/domain/src/domain.test.ts` 的 `describe("text")` 内加：

```ts
test("CJK measures at full width and English measurements stay unchanged", () => {
  expect(measureText("汉字", 20)).toBe(40);
  expect(measureText("abc", 20)).toBeCloseTo(0.54 * 3 * 20, 5);
  expect(hasCjk("hello")).toBe(false);
  expect(hasCjk("hello 世界")).toBe(true);
  expect(isCjkChar("。")).toBe(true);
  expect(isCjkChar("a")).toBe(false);
});

test("the same font size is one em per Han character when fitted", () => {
  // 100px wide, 20px font: 5 Han characters per line
  expect(wrapText("今夜は星がきれいだ", 100, 20)).toEqual(["今夜は星が", "きれいだ"]);
  // closing punctuation never starts a line
  expect(wrapText("你好，世界。", 60, 20)).toEqual(["你好，", "世界。"]);
});

test("mixed text keeps Latin words intact and wraps CJK by character", () => {
  const lines = wrapText("Hello 世界你好 world", 160, 20);
  expect(lines).toEqual(["Hello 世界", "你好 world"]);
});

test("wrapByChars handles English words and Chinese characters with no extra spaces", () => {
  expect(wrapByChars("one two three four five", 10, 2)).toEqual(["one two", "three four five"]);
  expect(wrapByChars("你好世界，这是测试。", 4, 3)).toEqual(["你好世界，", "这是测试。"]);
  expect(breakUnits("a 世界").join("")).toBe("a 世界");
});
```

（`wrapText("你好，世界。", 60, 20)`：`你`、`好，`、`世`、`界。` 各 2 个 20px 单位，前两个恰好 60px 放下。）

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test packages/domain/src/domain.test.ts -t "CJK|mixed text|wrapByChars"`
Expected: FAIL（新导出不存在 / `measureText` 对汉字返回 0.54em）。

- [ ] **Step 3: 实现 `packages/domain/src/text.ts`**

- `isCjkChar` 覆盖区间：`\u2E80-\u2FFF`、`\u3000-\u303F`、`\u3040-\u30FF`、`\u3100-\u31FF`、`\u3400-\u4DBF`、`\u4E00-\u9FFF`、`\uAC00-\uD7AF`、`\uF900-\uFAFF`、`\uFF00-\uFFEF`、以及码点 `\u{20000}-\u{2FA1F}`（用 `for (const ch of s)` 或 `codePointAt` 取完整字符）。
- `hasCjk` 遍历字符调用 `isCjkChar`。
- `measureText`：CJK 字符权重 `1`；其余保持原 `WIDE/NARROW/大写/默认` 分支。
- `breakUnits`：逐字符扫描，空白连续成一段、CJK 单字一段、其余连续非空白成一段，拼接结果严格等于原文。
- `wrapText`：对每段（`\r?\n` 分段）用 `breakUnits` 得到非空白单元；把 CJK 行首禁则标点 `。，、；：！？）」』】》”’…—·` 并到前一个单元（前一无单元时独立）；贪心装行，拼接规则：两侧任一以 CJK 开头/结尾时不加空格，否则加 `" "`；单单元宽度超过 `maxWidth` 时按字符硬断（保持原逻辑，且 CJK 字符不拆半）；空白段保留原样单行。纯拉丁输入每词等宽关系不变，逐词拼接与旧实现一致。
- `wrapByChars`：同样基于 `breakUnits` 与标点附着；单元宽度 CJK=1、其它=`[...unit].length`；无像素换算；超 `maxLines` 把剩余并入最后一行；空文本返回 `[]`。

- [ ] **Step 4: 运行测试验证通过**

Run: `bun test packages/domain/src/domain.test.ts`
Expected: 全部 PASS（含既有英文 wrap 用例）。

- [ ] **Step 5: Commit（仅在用户要求提交时）**

```bash
git add packages/domain/src/text.ts packages/domain/src/domain.test.ts
git commit -m "feat: CJK-aware text metrics and line wrapping"
```

---

### Task 3: 中文断句与长旁白分段不丢字

**Files:**
- Modify: `packages/domain/src/narration.ts`
- Test: `packages/domain/src/domain.test.ts`, `packages/domain/src/content-lint.test.ts`

**Interfaces:**
- Consumes: `isCjkChar`, `breakUnits` from `./text.ts`（Task 2）。
- Produces: `splitSentences(text: string): string[]`、`segmentNarration(text, maxChars?, pauseMs?)` 行为扩展，签名不变。

- [ ] **Step 1: 写失败测试**

`packages/domain/src/content-lint.test.ts` 加：

```ts
test("Chinese sentence punctuation splits sentences and keeps closing quotes", () => {
  expect(splitSentences("他推开门。屋里很暗！谁在那儿？")).toEqual(["他推开门。", "屋里很暗！", "谁在那儿？"]);
  expect(splitSentences("「谁在那儿？」他问。")).toEqual(["「谁在那儿？」", "他问。"]);
  expect(splitSentences("He ran. She stopped.")).toEqual(["He ran.", "She stopped."]);
});
```

`packages/domain/src/domain.test.ts` 的 `describe("narration segmentation")` 加：

```ts
test("Chinese sentences join without inserted spaces and long unspaced lines are never truncated", () => {
  expect(segmentNarration("第一句。第二句。")).toEqual([{ text: "第一句。第二句。", pauseAfterMs: 350 }]);
  const long = "他在暴雨中推开了那扇生锈的铁门然后沿着走廊一直走到了尽头看见了桌上的那封信".repeat(12); // > 400 chars, no spaces
  const segs = segmentNarration(long, 100);
  expect(segs.length).toBeGreaterThan(1);
  for (const s of segs) expect([...s.text].length).toBeLessThanOrEqual(100);
  expect(segs.map((s) => s.text).join("")).toBe(long);
});
```

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test packages/domain/src/content-lint.test.ts packages/domain/src/domain.test.ts -t "Chinese"`
Expected: FAIL（中文整段当一句、长句被截断）。

- [ ] **Step 3: 实现 `packages/domain/src/narration.ts`**

- `splitSentences`：终止符集合扩展为 `[.!?…。！？｡]`（保留连续终止符如 `？！`），尾随闭合符扩展 `」』】》”’）)`；保持英文既有输出。
- `splitLong(s, max)`：先按停顿标点 `[;:,—–；：，、]` 切分（CJK 标点后无需空格）；每片若超长，用 `breakUnits` 组成 ≤ `max` 的块（空白单元不放在块首/块尾；超长单单元按码点硬切）；所有块拼接后不得丢失任何非空白字符。
- `segmentNarration`：拼句时若 `buf` 末字符或下一句首字符为 CJK（`isCjkChar`），直接拼接不加空格；否则沿用一个空格。

- [ ] **Step 4: 运行测试验证通过**

Run: `bun test packages/domain/src/content-lint.test.ts packages/domain/src/domain.test.ts`
Expected: PASS（既有英文分段/性能用例全通过）。

- [ ] **Step 5: Commit（仅在用户要求提交时）**

```bash
git add packages/domain/src/narration.ts packages/domain/src/domain.test.ts packages/domain/src/content-lint.test.ts
git commit -m "fix: Chinese sentence splitting and lossless long narration segmentation"
```

---

### Task 4: 统一「说话词数」口径（spokenWords）

**Files:**
- Modify: `packages/domain/src/text.ts`（新增 `spokenWords`）
- Modify: `packages/domain/src/timing.ts:55,123,186`
- Modify: `packages/domain/src/narration-lint.ts:249,352-370`（density 与 language 选项）
- Modify: `apps/api/src/routes/video.ts:155-158`
- Modify: `apps/api/src/routes/narration-qa.ts:276`
- Modify: `apps/worker/src/handlers/text.ts:353`
- Modify: `packages/services/src/narration-lint.ts:148-157`
- Test: `packages/domain/src/timing.test.ts`, `packages/domain/src/narration-lint.test.ts`

**Interfaces:**
- Produces:
  - `export function spokenWords(text: string, language?: string): number`（`packages/domain/src/text.ts`）— 语言匹配 `/^(ja|zh|th|lo|km|my)\b/i` 时 `Math.round(text.replace(/\s+/g, "").length / 2)`，否则空白分词计数（与 `packages/schemas/src/planning.ts` 的 `countWords` 同口径）。
  - `timingFixes(shots: TimingShot[], s: TimingSettings, targetMs: number | null, language?: string)`（默认 `"en"`）
  - `narrationDensity(c: Pick<LintChapter, "lines" | "shots" | "audio">, language?: string)`
  - `lintNarrationRules(..., o: { names; wordsPerShot; wordsPerMinute; language?: string })`

- [ ] **Step 1: 写失败测试**

`packages/domain/src/timing.test.ts` 新增：

```ts
test("Chinese lines count at two characters per spoken word in trim budgets", () => {
  const text = "这是一个没有空格的句子用来计算预算";
  expect(spokenWords(text, "zh")).toBe(Math.round([...text].length / 2));
  expect(spokenWords("一二三四", "zh-CN")).toBe(2);
  expect(spokenWords("一二三四", "ZH")).toBe(2);
  expect(spokenWords("one two three", "en")).toBe(3);
});
```

在 `narration-lint.test.ts` 加：

```ts
test("density counts Chinese by spoken words, not whitespace", () => {
  const c = chapter("a", 1, ["这是一个没有空格的句子"], 1);
  const d = narrationDensity(c, "zh");
  expect(d.totals.words).toBe(Math.round([..."这是一个没有空格的句子"].length / 2));
});
```

（按实际导入补充 `narrationDensity`。）

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test packages/domain/src/timing.test.ts packages/domain/src/narration-lint.test.ts -t "Chinese|density counts"`
Expected: FAIL。

- [ ] **Step 3: 实现**

- `text.ts` 增加 `spokenWords`。
- `timing.ts`：删掉本地 `words`，`timingFixes` 增加 `language = "en"` 参数并在 trim 计算用 `spokenWords(text, language)`；`apps/api/src/routes/video.ts` 的 `chapterTiming` 调 `timingFixes(shots, settings, targetMs, q.language || project.language)`，行内 `words` 字段也改用 `spokenWords(l.text, q.language || project.language)`。
- `narration-lint.ts`：`narrationDensity(c, language = "en")` 内计数改 `spokenWords(l.text, language)`；`densityFindings(c, o)`（内部调用）与 `lintNarrationRules` 传 `o.language ?? "en"`；`apps/api/src/routes/narration-qa.ts` 的 `narrationDensity(ch)` 传入该请求的 `language`；`packages/services/src/narration-lint.ts` 把 `language` 放进 `opts`。
- `apps/worker/src/handlers/text.ts`：`const count = (t: string) => t.split(/\s+/).filter(Boolean).length;` 改为 `spokenWords(t, r.language || p.language)`（或数组映射时传入），导入 `spokenWords`。

- [ ] **Step 4: 运行测试验证通过**

Run: `bun test packages/domain apps/api apps/worker packages/services`
Expected: PASS。

- [ ] **Step 5: Commit（仅在用户要求提交时）**

```bash
git add packages/domain/src/text.ts packages/domain/src/timing.ts packages/domain/src/narration-lint.ts \
  apps/api/src/routes/video.ts apps/api/src/routes/narration-qa.ts apps/worker/src/handlers/text.ts \
  packages/services/src/narration-lint.ts packages/domain/src/timing.test.ts packages/domain/src/narration-lint.test.ts
git commit -m "fix: count Chinese narration by spoken words across timing and budgets"
```

---

### Task 5: 旁白 QA 的中文分词、人名与复述检查

**Files:**
- Modify: `packages/domain/src/narration-lint.ts`
- Test: `packages/domain/src/narration-lint.test.ts`

**Interfaces:**
- Consumes: `hasCjk` from `./text.ts`（Task 2）。
- Produces: `words()` 改为 CJK 感知的内部函数（不导出）；`lintNarrationRules` 既有接口不变（`language?: string` 来自 Task 4）。

- [ ] **Step 1: 写失败测试**

`packages/domain/src/narration-lint.test.ts` 加：

```ts
test("Chinese repeated sentence openings and near-duplicates are detected", () => {
  const repeated = chapter("a", 1, ["他推开门。他推开窗。", "他推开灯。他抬头看。"]);
  const f = lintNarrationRules(repeated, [], opts).find((x) => x.kind === "repeated_opening");
  expect(f?.lineIds).toEqual(["a-l0", "a-l1"]);

  const dup = chapter("b", 1, [
    "那个夜晚暴风雨席卷了灯塔小镇。",
    "托马斯把日志留在窗边。",
    "那个夜晚暴风雨席卷了灯塔小镇！",
  ]);
  expect(
    lintNarrationRules(dup, [], opts)
      .filter((x) => x.kind === "near_duplicate")
      .map((x) => x.lineIds),
  ).toEqual([["b-l0", "b-l2"]]);
});

test("Chinese names and repeated dialogue are found without word boundaries", () => {
  const names = { ...opts, names: ["林晚"] };
  const c = chapter("a", 1, ["林晚跑了。林晚停下。", "林晚回头。林晚看见了门。"]);
  const f = lintNarrationRules(c, [], names).filter((x) => x.kind === "name_overuse");
  expect(f.map((x) => x.message)).toEqual(['"林晚" is named 4 times in 4 sentences.']);

  const d = chapter("b", 1, ["他说自己永远不会离开这座古老的灯塔。"], 1, {
    0: ["我永远不会离开这座古老的灯塔。"],
  });
  expect(
    lintNarrationRules(d, [], opts)
      .filter((x) => x.kind === "restates_dialogue")
      .map((x) => x.lineIds),
  ).toEqual([["b-l0"]]);
});
```

（实现后用这组断言校准分词/内容词阈值；如 `Intl.Segmenter` 切分导致 4 个内容词不足，可统一把中文内容词阈值定义为「CJK 词含 ≥2 个汉字为内容词，且 `content.length >= 3` 时 0.75 命中」。）

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test packages/domain/src/narration-lint.test.ts -t "Chinese"`
Expected: FAIL。

- [ ] **Step 3: 实现**

- `words(s)`：若 `hasCjk(s)`，用 `new Intl.Segmenter("zh", { granularity: "word" })`，保留 `isWordLike` 段的小写文本；否则保持 `s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []`。
- `nameOveruse`：`hasCjk(name)` 时用子串出现次数（非重叠 `split(name).length - 1`）；否则保持边界正则。
- `restatesDialogue`：内容词判定 `isContent(w) = hasCjk(w) ? [...w].length >= 2 : w.length > 3`；`content.length >= 4` 阈值对含中文的对话放宽为 `>= 3`，其余逻辑不变。

- [ ] **Step 4: 运行测试验证通过**

Run: `bun test packages/domain/src/narration-lint.test.ts`
Expected: PASS（英文用例不变）。

- [ ] **Step 5: Commit（仅在用户要求提交时）**

```bash
git add packages/domain/src/narration-lint.ts packages/domain/src/narration-lint.test.ts
git commit -m "feat: Chinese-aware narration QA checks"
```

---

### Task 6: 自动生成文字面（标题卡/缩略图/引用图/封面）中文排版

**Files:**
- Modify: `packages/services/src/compose.ts:740-900`
- Test: `packages/services/src/compose.test.ts`

**Interfaces:**
- Consumes: `wrapByChars`, `measureText`, `hasCjk`, `CJK_FONT`, `fontStack`（Task 1/2）。
- Produces: 导出 `export function fitCoverTitle(title: string, width: number): { lines: string[]; size: number }`（供测试与 `renderCover` 使用）。

- [ ] **Step 1: 写失败测试**

`packages/services/src/compose.test.ts` 加：

```ts
test("Chinese cover titles wrap and fit inside the art width", async () => {
  const long = "重生之后我靠签到系统成为了最强魔王";
  const { lines, size } = fitCoverTitle(long, 600);
  expect(lines.length).toBeGreaterThan(1);
  expect(lines.length).toBeLessThanOrEqual(3);
  for (const l of lines) expect(measureText(l, size) * 1.1).toBeLessThanOrEqual(600 * 0.9);
  expect(fitCoverTitle("Rain City", 600).lines).toEqual(["Rain City"]);
  const out = await renderCover(await art(1024, 1536), long, "第一章", "作者", 600);
  expect(await probeImage(out)).toMatchObject({ width: 600, height: 900 });
});
```

（按 `compose.test.ts` 顶部已有导入补充 `fitCoverTitle` 与 `measureText`。）

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test packages/services/src/compose.test.ts -t "Chinese cover"`
Expected: FAIL（`fitCoverTitle` 不存在 / 封面未换行）。

- [ ] **Step 3: 实现 `packages/services/src/compose.ts`**

- 删除 `wrapWords`，改用 `wrapByChars`（`renderThumbnail`、`renderVideoCard`、`renderQuoteImage` 的 `perLine`/`maxLines` 调用保持原数值口径；中文按字符宽度处理）。
- `fitCoverTitle`：用 `wrapByChars(title.trim(), lineLen, 3)`，`lineLen` 取使最长行在最大字号下不超 `width * 0.9` 的合理值（例如按 `Math.ceil(charsPerLine)` 与 `measureText` 反算），`size` 取 `Math.min(width / 8, (width * 0.9) / (longestEm * 1.08))` 并向下取整，最小不低于 `Math.round(width / 24)`；纯英文短标题保持单行。
- `renderCover`：用 `fitCoverTitle` 的 `lines/size` 输出多行标题（行距 `size * 1.08`），副标题与作者按原位置下移计算结果；字体族用 `fontStack(hasCjk(title) ? CJK_FONT : "DejaVu Sans")`，副标题/作者同样用该栈。
- `renderThumbnail`：文字含 CJK 时字体族用 `fontStack(CJK_FONT)`，否则 `fontStack("DejaVu Sans")`；`title.toUpperCase()` 对中文无影响。
- `renderVideoCard` / `renderQuoteImage`：`hasCjk(文本) ? fontStack(CJK_FONT) : fontStack(font)`。

- [ ] **Step 4: 运行测试验证通过**

Run: `bun test packages/services/src/compose.test.ts`
Expected: PASS（既有封面测试仍为 600×900）。

- [ ] **Step 5: Commit（仅在用户要求提交时）**

```bash
git add packages/services/src/compose.ts packages/services/src/compose.test.ts
git commit -m "feat: CJK-safe wrapping for thumbnails, cards, quotes and covers"
```

---

### Task 7: 视频烧录字幕（白名单、分块、ASS 字体）

**Files:**
- Modify: `packages/domain/src/video.ts:411-416`
- Modify: `apps/worker/src/lib/video.ts:283-380`
- Test: `apps/worker/src/lib/video.test.ts`

**Interfaces:**
- Consumes: `breakUnits`, `hasCjk`, `CJK_FONT`（Task 1/2）。
- Produces: `toAss(cues, style, frameW, frameH, overlays)` 签名不变，字体选择自动；`captionChunks` 签名不变（新增 `export` 行为：中文按字符分组无色空格）。

- [ ] **Step 1: 写失败测试**

`apps/worker/src/lib/video.test.ts` 更新/新增：

```ts
test("Chinese captions are supported now that a CJK font ships", () => {
  for (const l of ["zh", "zh-CN", "zh-TW", "ZH"]) expect(captionsSupported(l)).toBe(true);
  for (const l of ["ja", "ko", "hi", "th"]) expect(captionsSupported(l)).toBe(false);
});

test("Chinese captions split by characters with no injected spaces", () => {
  const zhText = "他推开门看见屋里一片漆黑于是点亮了桌上的油灯";
  const chunks = captionChunks([{ startMs: 0, endMs: 2000, text: zhText }], "bottom");
  expect(chunks.length).toBeGreaterThan(1);
  for (const c of chunks) {
    expect(c.text).not.toContain(" ");
    expect([...c.text].length).toBeLessThanOrEqual(16);
  }
  expect(chunks.map((c) => c.text).join("")).toBe(zhText);
  const twoLine = captionChunks([{ startMs: 0, endMs: 2000, text: zhText }], "two_line");
  expect(twoLine.every((c) => !c.text.includes(" "))).toBe(true);
  expect(twoLine.map((c) => c.text.replaceAll("\n", "")).join("")).toBe(zhText);
});

test("ASS picks the CJK font for Chinese text and keeps DejaVu for English", () => {
  const zh = toAss([{ startMs: 0, endMs: 900, text: "他推开门。" }], "bottom", 1920, 1080);
  expect(zh).toContain("Style: Default,Noto Sans SC,");
  const en = toAss([{ startMs: 0, endMs: 900, text: "Hi there" }], "bottom", 1920, 1080);
  expect(en).toContain("Style: Default,DejaVu Sans,");
  const overlay = toAss([], null, 1920, 1080, [
    { startMs: 0, endMs: 1000, text: "限时五折", position: "top", style: "headline" },
  ]);
  expect(overlay).toContain("Style: Headline,Noto Sans SC,");
});
```

并修正原 `"captions: long words..."` 用例对 CJK 的旧期望：中文/日文不再按空格拆分且每块长度 ≤ style 字符数（bottom = 16）；原英文用例保持不变。

- [ ] **Step 2: 运行测试确认失败**

Run: `bun test apps/worker/src/lib/video.test.ts -t "Chinese|CJK font"`
Expected: FAIL。

- [ ] **Step 3: 实现**

1. `packages/domain/src/video.ts`：`CAPTION_FONTLESS_LANGUAGES = ["ja", "ko", "hi", "th"]`（移除 `zh`）；注释同步。
2. `apps/worker/src/lib/video.ts` `captionChunks`：
   - 对每条 cue 用 `breakUnits(c.text.trim())` 得到非空白单元；拉丁长词按 `chars` 硬切（保持现有 `long` 正则行为）；CJK 单字即单元。
   - 分组上限：含 CJK 时按单元个数 `chars`（bottom 16 / center 10 / two_line 18），否则按词数 `max`（5/3/8）；分组大小沿用 `ceil(n / ceil(n / limit))`。
   - 拼接：相邻两单元均为 CJK（或前一个末字符/后一个首字符为 CJK）时不加空格，否则加一个空格；`two_line` 在单元对半处插 `\n`（同样使用无空格拼接）。
   - 时间按显示文本长度比例切分，保持现有边界不越界。
3. `toAss`：收集 cues 文本与 overlays 文本，`hasCjk` 为真时 `fontName = CJK_FONT`，否则 `"DejaVu Sans"`；所有 `Style:` 行的 Fontname 替换为该值。

- [ ] **Step 4: 运行测试验证通过**

Run: `bun test apps/worker/src/lib/video.test.ts packages/domain/src/video.test.ts`
Expected: PASS。

- [ ] **Step 5: Commit（仅在用户要求提交时）**

```bash
git add packages/domain/src/video.ts apps/worker/src/lib/video.ts apps/worker/src/lib/video.test.ts
git commit -m "feat: Chinese burned-in captions with CJK font"
```

---

### Task 8: 本地 Kokoro 中文音色

**Files:**
- Modify: `services/kokoro/app.py`（`VOICES` 列表）
- Modify: `services/kokoro/requirements.txt`
- Test: 无现有 kokoro 单测；验证用 `py_compile` + 列表断言脚本

**Interfaces:**
- Produces: `/voices` 返回中文音色，`language` 为 `"zh-cn"`；`voiceMatchesLanguage("zh-cn", "zh")` 为 true（已由 `split(/[-_]/)` 满足）。

- [ ] **Step 1: 写验证断言（先在 python 内联脚本）**

```bash
python3 - <<'PY'
import ast, sys
src = open("services/kokoro/app.py", encoding="utf-8").read()
tree = ast.parse(src)
voices = None
for n in tree.body:
    if isinstance(n, ast.Assign) and any(getattr(t, "id", None) == "VOICES" for t in n.targets):
        voices = ast.literal_eval(n.value)
ids = {v[0] for v in voices or []}
need = {"zf_xiaobei","zf_xiaoni","zf_xiaoxiao","zf_xiaoyi","zm_yunjian","zm_yunxi","zm_yunxia","zm_yunyang"}
missing = need - ids
print("missing:", sorted(missing))
sys.exit(1 if missing else 0)
PY
```
Expected: 当前 FAIL（`missing` 非空）。

- [ ] **Step 2: 实现**

- `services/kokoro/app.py` 的 `VOICES` 追加：
  `("zf_xiaobei","Xiaobei","zh-cn","female")`, `("zf_xiaoni","Xiaoni","zh-cn","female")`, `("zf_xiaoxiao","Xiaoxiao","zh-cn","female")`, `("zf_xiaoyi","Xiaoyi","zh-cn","female")`, `("zm_yunjian","Yunjian","zh-cn","male")`, `("zm_yunxi","Yunxi","zh-cn","male")`, `("zm_yunxia","Yunxia","zh-cn","male")`, `("zm_yunyang","Yunyang","zh-cn","male")`.
- `services/kokoro/requirements.txt` 在 `misaki[en]==0.9.4` 后加 `misaki[zh]==0.9.4`。

- [ ] **Step 3: 验证**

Run: 上面的 python 断言脚本（Expected: exit 0）+ `python3 -m py_compile services/kokoro/app.py`
若环境可用：`docker build -t openmanga-kokoro:zh-test services/kokoro` Expected: 构建成功（若因网络/大型 torch 下载不可行，记录未执行并在结果里注明）。

- [ ] **Step 4: Commit（仅在用户要求提交时）**

```bash
git add services/kokoro/app.py services/kokoro/requirements.txt
git commit -m "feat: Chinese Kokoro voices and misaki zh frontend"
```

---

### Task 9: 全量校验与文档收尾

**Files:**
- Modify: `packages/domain/src/domain.test.ts`（如需要补 `spokenWords` 与 `countWords` 一致性断言）
- Maybe modify: `README.md` / `docs/TESTING.md`（仅在需要说明新字体/中文支持时；不强制）

- [ ] **Step 1: 添加一致性断言**

在 `domain.test.ts` 加：
```ts
test("spokenWords matches planning countWords for Chinese and English", () => {
  const { countWords } = require("@openmanga/schemas");
  for (const s of ["这是一个测试", "one two three", "mixed 中文 text"]) {
    expect(spokenWords(s, "zh")).toBe(countWords(s, "zh"));
    expect(spokenWords(s, "en")).toBe(countWords(s, "en"));
  }
});
```
（若该文件是 ESM，改用顶部 `import { countWords } from "@openmanga/schemas"`。）

- [ ] **Step 2: 跑全量测试与检查**

Run: `bun test packages apps/api apps/worker apps/web && bunx tsc -p tsconfig.json --noEmit && bunx tsc -p apps/web/tsconfig.json --noEmit && bunx biome check .`
Expected: 全绿。

- [ ] **Step 3: Commit（仅在用户要求提交时）**

```bash
git add -A
git commit -m "test: verify Chinese content support end to end"
```

---

## Self-review 记录

- **Spec 覆盖**：字体与镜像（Task 1）、度量与换行（Task 2）、断句/截断（Task 3）、词数口径（Task 4）、QA（Task 5）、自动文字面（Task 6）、字幕白名单/分块/ASS（Task 7）、Kokoro（Task 8）、许可 provenance（Task 1）、全量验证（Task 9）。Web 界面 i18n、繁体/粤语专门支持、录音对齐为明确非目标。
- **类型一致性**：`fontStack`/`CJK_FONT`/`LETTERING_FONTS`（Task 1）→ Task 6/7 复用；`isCjkChar`/`hasCjk`/`breakUnits`/`wrapByChars`（Task 2）→ Task 3/5/6/7 复用；`spokenWords`（Task 4）→ Task 9 断言；`language?` 参数贯穿 Task 4/5。
- **Review Focus 测试归属**：第 1 条 → Task 2「mixed text」；第 2 条 → Task 3 长中文分段；第 3 条 → Task 2 标点用例 + Task 7 `two_line`；第 4 条 → Task 7 `zh-CN`/`ZH` 用例 + Task 4 `spokenWords`；第 5 条 → Task 5 中文 QA 用例。
