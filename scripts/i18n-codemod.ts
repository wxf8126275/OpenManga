/**
 * One-off codemod: wrap static English UI strings in t("<namespace>.<key>") and append new keys to en.ts.
 * Usage: bun scripts/i18n-codemod.ts [--dry] <path...>
 * Dynamic template literals and concatenations are left for manual conversion.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { en } from "../apps/web/src/i18n/en.ts";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const addedOut = args.find((a) => a.startsWith("--added-out="))?.split("=")[1];
const roots = args.filter((a) => !a.startsWith("--"));

const UI_ATTRS = new Set([
  "placeholder",
  "title",
  "aria-label",
  "alt",
  "label",
  "subtitle",
  "confirmLabel",
  "submitLabel",
  "hint",
  "description",
  "emptyText",
]);
const UI_PROPS = new Set([
  "label",
  "hint",
  "placeholder",
  "ariaLabel",
  "description",
  "title",
  "name",
  "subtitle",
  "submitLabel",
  "confirmLabel",
  "emptyText",
]);
const UI_CALLS = new Set([
  "toast",
  "toast.success",
  "toast.error",
  "toast.info",
  "toast.action",
  "setError",
  "setBlocked",
  "alert",
  "confirm",
]);

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
const files: string[] = [];
for (const r of roots) {
  if (statSync(r).isDirectory()) walk(r, files);
  else files.push(r);
}

function namespaceFor(file: string) {
  const m = file.match(/apps\/web\/src\/features\/([^/]+)\//);
  if (m) return m[1]!;
  return "common";
}
function slug(text: string) {
  const words = text
    .replace(/\{[^}]+\}/g, " ")
    .replace(/[’']/g, "")
    .match(/[A-Za-z0-9]+/g);
  if (!words?.length) return "text";
  const camel = words
    .map((w, i) => (i === 0 ? w[0]!.toLowerCase() + w.slice(1) : w[0]!.toUpperCase() + w.slice(1)))
    .join("")
    .slice(0, 48);
  return /^[a-z]/.test(camel) ? camel : `x${camel}`;
}

const enDict: Record<string, string | { one: string; other: string }> = { ...en };
const byText = new Map<string, string>();
for (const [k, v] of Object.entries(enDict)) if (typeof v === "string") byText.set(v, k);
const added = new Map<string, string>();

function keyFor(ns: string, text: string) {
  const existing = byText.get(text);
  if (existing) return existing;
  const base = `${ns}.${slug(text)}`;
  let key = base;
  let n = 2;
  while (key in enDict && enDict[key] !== text) key = `${base}${n++}`;
  if (!(key in enDict)) {
    enDict[key] = text;
    added.set(key, text);
  }
  byText.set(text, key);
  return key;
}

const SKIP_TEXT = new Set(["OpenManga", "EN", "中文", "JSON", "AI"]);
function looksUi(text: string, allowLower = false) {
  const t = text.trim();
  if (!t || SKIP_TEXT.has(t)) return false;
  if (!/[A-Za-z]{2,}/.test(t)) return false;
  if (/^(https?:|#|\/|\.\/)/.test(t)) return false;
  if (/^[A-Z("'“‘]/.test(t)) return true;
  if (!allowLower) return false;
  // Lowercase UI fragments: require a word of 3+ letters, and reject CSS-ish classes/tokens.
  if (/^[a-z0-9_:[\].%-]+(?:\s+[a-z0-9_:[\].%-]+)*$/.test(t) && /-/.test(t)) return false;
  return /[a-z]{3,}/.test(t) && !/^[a-z]+-[a-z]/.test(t);
}

type Edit = { start: number; end: number; text: string };
let changedFiles = 0;
for (const file of files.sort()) {
  if (
    file.includes("/src/i18n/") ||
    file.endsWith("api/client.ts") ||
    file.endsWith("LanguageSwitch.tsx") ||
    file.endsWith("Logo.tsx")
  )
    continue;
  const src = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(
    file,
    src,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const ns = namespaceFor(file);
  const edits: Edit[] = [];
  let hasLocalT = false;
  const findLocalT = (n: ts.Node) => {
    if (hasLocalT) return;
    if (
      (ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isBindingElement(n)) &&
      ts.isIdentifier(n.name) &&
      n.name.text === "t"
    )
      hasLocalT = true;
    ts.forEachChild(n, findLocalT);
  };
  findLocalT(sf);
  const useAlias = hasLocalT;
  const fn = useAlias ? "tr" : "t";

  const skipParentTag = (node: ts.Node) => {
    let p: ts.Node | undefined = node.parent;
    while (p && !ts.isJsxElement(p) && !ts.isJsxSelfClosingElement(p) && !ts.isSourceFile(p)) p = p.parent;
    if (p && ts.isJsxElement(p)) {
      const tag = p.openingElement.tagName.getText(sf).toLowerCase();
      return tag === "code" || tag === "pre" || tag === "kbd" || tag === "script" || tag === "style";
    }
    return false;
  };

  const addStringCall = (
    node: ts.Node,
    raw: string,
    kind: "jsx" | "expr" | "attr",
    opts: { allowLower?: boolean; vars?: Record<string, string> } = {},
  ) => {
    if (!looksUi(raw, opts.allowLower)) return;
    const text = raw.trim().replace(/\s+/g, " ");
    if (!text) return;
    if (/[{}](?![0-9]+\})/.test(text.replace(/\{v\d+\}/g, ""))) return;
    const key = keyFor(ns, text);
    const vars =
      opts.vars && Object.keys(opts.vars).length
        ? `, { ${Object.entries(opts.vars)
            .map(([k, v]) => `${k}: ${v}`)
            .join(", ")} }`
        : "";
    const call = `${fn}(${JSON.stringify(key)}${vars})`;
    if (kind === "jsx") {
      const lead = raw.startsWith(" ") ? `{" "}` : "";
      const trail = raw.endsWith(" ") ? `{" "}` : "";
      edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `${lead}{${call}}${trail}` });
    } else if (kind === "attr") {
      edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `{${call}}` });
    } else {
      edits.push({ start: node.getStart(sf), end: node.getEnd(), text: call });
    }
  };

  const templateUiContext = (node: ts.Node) => {
    let p: ts.Node | undefined = node.parent;
    while (
      p &&
      (ts.isTemplateExpression(p) ||
        ts.isConditionalExpression(p) ||
        ts.isParenthesizedExpression(p) ||
        ts.isBinaryExpression(p))
    )
      p = p.parent;
    if (!p) return false;
    if (ts.isJsxExpression(p)) {
      const gp = p.parent;
      if (gp && ts.isJsxAttribute(gp)) return UI_ATTRS.has(gp.name.getText(sf));
      return Boolean(gp && (ts.isJsxElement(gp) || ts.isJsxFragment(gp)));
    }
    if (ts.isCallExpression(p)) {
      const callee = p.expression.getText(sf);
      if (UI_CALLS.has(callee) || UI_CALLS.has(callee.split(".").pop() ?? "")) return true;
    }
    if (ts.isPropertyAssignment(p) && p.initializer === node && UI_PROPS.has(p.name.getText(sf))) return true;
    return false;
  };
  const addTemplate = (node: ts.TemplateExpression) => {
    const vars: Record<string, string> = {};
    let msg = node.head.text;
    let i = 0;
    for (const span of node.templateSpans) {
      const expr = span.expression.getText(sf);
      let name = `v${i}`;
      if (ts.isIdentifier(span.expression) && !(span.expression.text in vars)) name = span.expression.text;
      vars[name] = expr;
      msg += `{${name}}${span.literal.text}`;
      i++;
    }
    addStringCall(node, msg, "expr", { vars });
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      if (!skipParentTag(node)) addStringCall(node, node.getText(sf), "jsx");
    } else if (ts.isJsxAttribute(node) && UI_ATTRS.has(node.name.getText(sf))) {
      const init = node.initializer;
      if (init && ts.isStringLiteral(init)) addStringCall(init, init.text, "attr");
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const p = node.parent;
      // Direct branch of a JSX conditional expression
      if (
        p &&
        ts.isConditionalExpression(p) &&
        (p.whenTrue === node || p.whenFalse === node) &&
        p.parent &&
        ts.isJsxExpression(p.parent) &&
        looksUi(node.text)
      ) {
        addStringCall(node, node.text, "expr");
      }
      // Call argument of a UI feedback function
      if (p && ts.isCallExpression(p) && p.arguments.includes(node as ts.Expression)) {
        const callee = p.expression.getText(sf);
        if (UI_CALLS.has(callee) || UI_CALLS.has(callee.split(".").pop() ?? "")) addStringCall(node, node.text, "expr");
      }
      // Property label/hint/... in an object literal
      if (p && ts.isPropertyAssignment(p) && p.initializer === node && UI_PROPS.has(p.name.getText(sf))) {
        addStringCall(node, node.text, "expr");
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  if (!edits.length) continue;
  // Deduplicate overlapping edits (keep innermost/first by start)
  edits.sort((a, b) => a.start - b.start || b.end - a.end);
  const uniq: Edit[] = [];
  for (const e of edits) {
    if (uniq.length && e.start < uniq[uniq.length - 1]!.end) continue;
    uniq.push(e);
  }
  let out = src;
  for (const e of [...uniq].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  // Add import after the last top-level import (positions before imports are untouched).
  let lastImportEnd = 0;
  for (const st of sf.statements) if (ts.isImportDeclaration(st)) lastImportEnd = st.getEnd();
  if (lastImportEnd && !/\bfrom\s+["'][^"']*i18n\/index\.tsx["']/.test(out)) {
    const relPath = relative(dirname(file), "apps/web/src/i18n/index.tsx").replace(/\\/g, "/");
    const rel = relPath.startsWith(".") ? relPath : `./${relPath}`;
    const imp = `import { ${useAlias ? "t as tr" : "t"} } from "${rel}";`;
    const before = out.slice(0, lastImportEnd);
    const after = out.slice(lastImportEnd);
    out = `${before}\n${imp}${after}`;
  }
  changedFiles++;
  console.log(`${file}: ${uniq.length} replacement(s)`);
  if (!dry) writeFileSync(file, out);
}

if (added.size) {
  if (addedOut) writeFileSync(addedOut, JSON.stringify(Object.fromEntries(added), null, 2));
  console.log(`\nnew keys (${added.size}):`);
  for (const [k, v] of added) console.log(`${JSON.stringify(k)}: ${JSON.stringify(v)},`);
  if (!dry) {
    const enPath = "apps/web/src/i18n/en.ts";
    let enSrc = readFileSync(enPath, "utf8");
    const block = [...added.entries()].map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join("\n");
    enSrc = enSrc.replace(/\n\} as const;/, `\n${block}\n} as const;`);
    writeFileSync(enPath, enSrc);
  }
}
console.log(`\n${changedFiles} file(s) changed${dry ? " (dry)" : ""}`);
