import { expect, test } from "bun:test";
import { lintCharacter, lintText, panelDistressRisk, policyCategories, softenText } from "./content-lint.ts";
import { segmentNarration, splitSentences } from "./narration.ts";

test("lints the harm vocabulary from the production run, once per span", () => {
  const found = lintText(
    "lean and slightly underweight, hollow cheeks, sallow under the eyes, burn scar on the forearm",
  );
  expect(found.map((f) => f.term)).toEqual(["slightly underweight", "hollow cheeks", "sallow", "burn scar"]);
  expect(lintText("a scarf and a burnished helmet")).toEqual([]);
});

test("only prompt-visible character fields are linted; personality is not", () => {
  const lints = lintCharacter(
    {
      build: "gaunt",
      wardrobe: "sleeves rolled to show the scar",
      distinctiveFeatures: ["bruised knuckles"],
      personality: "hollowed out by grief",
    } as never,
    ["burn scar on the right forearm"],
    [{ name: "Work", description: "apron over a wound dressing" }],
  );
  expect(lints.map((l) => `${l.field}:${l.term}`)).toEqual([
    "build:gaunt",
    "distinctiveFeatures:bruise",
    "wardrobe:scar",
    "immutableTraits:burn scar",
    'outfit "Work":wound',
  ]);
});

test("softening rewrites unambiguous terms only", () => {
  const r = softenText("gaunt face, burn scar, wound up tight after a slow burn");
  expect(r.text).toBe("lean face, small faded mark, wound up tight after a slow burn");
  expect(r.replaced).toEqual(["gaunt", "burn scar"]);
});

test("distress grammar needs a lone figure plus underlighting and mood or angle", () => {
  const base = { lighting: "single bare bulb, deep shadow", emotion: "exhausted", cameraAngle: "eye-level" };
  expect(panelDistressRisk({ ...base, characterCount: 1 })).toEqual([
    "lone figure",
    'lighting "single bare"',
    'mood "exhausted"',
  ]);
  expect(panelDistressRisk({ ...base, characterCount: 2 })).toEqual([]);
  expect(
    panelDistressRisk({ lighting: "warm single bulb, clean shadows", emotion: "exhausted", characterCount: 1 }),
  ).toEqual([]);
  expect(
    panelDistressRisk({ lighting: "phone glow from below", emotion: "calm", cameraAngle: "dutch", characterCount: 1 }),
  ).toHaveLength(3);
});

test("narration segments use the configured pause", () => {
  expect(segmentNarration("One line.", 400, 250)).toEqual([{ text: "One line.", pauseAfterMs: 250 }]);
});

test("Chinese sentence punctuation splits sentences and keeps closing quotes", () => {
  expect(splitSentences("他推开门。屋里很暗！谁在那儿？")).toEqual(["他推开门。", "屋里很暗！", "谁在那儿？"]);
  expect(splitSentences("「谁在那儿？」他问。")).toEqual(["「谁在那儿？」", "他问。"]);
  expect(splitSentences("He ran. She stopped.")).toEqual(["He ran.", "She stopped."]);
});

test("a named safety category is a verdict; an unnamed refusal is the probabilistic filter", () => {
  expect(
    policyCategories(
      "OpenAI HTTP 400: Your request was rejected by the safety system. If you believe this is an error, contact us at help.openai.com and include the request ID req_92c4. safety_violations=[self-harm].",
    ),
  ).toEqual(["self-harm"]);
  expect(policyCategories("safety_violations=[violence, self-harm]")).toEqual(["violence", "self-harm"]);
  // Meta/Azure refuse without naming anything: worth another sample, so no categories.
  expect(
    policyCategories(
      "Meta HTTP 400: The response was filtered due to the prompt triggering our content management policy.",
    ),
  ).toEqual([]);
  expect(policyCategories(null)).toEqual([]);
});

test("sentence splitting and policy parsing stay fast on long crafted input", () => {
  const t = performance.now();
  splitSentences(`${" ".repeat(50_000)}x`);
  policyCategories("safety_violations=[".repeat(20_000));
  expect(performance.now() - t).toBeLessThan(500);
  expect(splitSentences('He ran. "Stop!" she said… Then')).toEqual(["He ran.", '"Stop!"', "she said…", "Then"]);
  expect(policyCategories("safety_violations=[ safety_violations=[violence]")).toEqual(["violence"]);
  expect(policyCategories("blocked: safety_violations = ['violence', \"sexual\"]")).toEqual(["violence", "sexual"]);
});

test("long English sentences keep numbers like 3,000 intact when split at pauses", () => {
  const long = `The fee was 3,000 coins and the total reached 10,000 coins across every market in the city. ${"word ".repeat(20)}`;
  const segs = segmentNarration(long, 60);
  for (const s of segs) expect(s.text.length).toBeLessThanOrEqual(60);
  const joined = segs.map((s) => s.text).join(" ");
  expect(joined).toContain("3,000");
  expect(joined).not.toContain("3, 000");
  expect(joined).toContain("10,000");
});
