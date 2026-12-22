/**
 * One-off codemod: wrap remaining static English UI strings in t(...) calls and append new keys to en.ts.
 * Works from the TypeScript AST, mirroring scripts/i18n-audit.ts selection rules.
 * Usage: bun scripts/i18n-wrap.ts [--dry] [path...]
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import ts from "typescript";
import { en } from "../apps/web/src/i18n/en.ts";

const args = process.argv.slice(2);
const dry = args.includes("--dry");
const roots = args.filter((a) => !a.startsWith("--"));
if (!roots.length) roots.push("apps/web/src");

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
  "subtitle",
  "submitLabel",
  "confirmLabel",
  "emptyText",
  "success",
  "error",
  "note",
  "message",
  "done",
]);
const NON_UI_CALLS = new Set([
  "t",
  "tr",
  "tGlobal",
  "fetch",
  "get",
  "post",
  "put",
  "patch",
  "del",
  "useQuery",
  "useMutation",
  "require",
  "import",
  "console",
  "Number",
  "String",
  "Boolean",
  "Array",
  "Object",
  "JSON",
  "RegExp",
  "Error",
  "URLSearchParams",
  "decodeURIComponent",
  "encodeURIComponent",
  "clsx",
  "cn",
  "cx",
  "alert",
  "confirm",
]);
const SKIP_TEXT = new Set(["OpenManga", "EN", "中文", "JSON", "AI", "SHA-256"]);
const SKIP_LOWER = new Set([
  "const",
  "return",
  "function",
  "import",
  "export",
  "true",
  "false",
  "null",
  "undefined",
  "async",
  "await",
  "get",
  "post",
  "put",
  "delete",
  "at",
  "by",
  "in",
  "to",
  "on",
  "or",
  "of",
  "as",
  "if",
  "is",
]);

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}
const files: string[] = [];
for (const r of roots) {
  if (statSync(r).isDirectory()) walk(r, files);
  else files.push(r);
}

function looksUi(s: string, allowLower = false) {
  if (!s || !/[A-Za-z]{2,}/.test(s)) return false;
  if (SKIP_TEXT.has(s)) return false;
  if (/^(https?:|#|\/|\.\/|[\w.-]+\.(?:ts|tsx|css|png|jpg|json)$)/.test(s)) return false;
  if (/^[A-Z][A-Z0-9_]{2,}$/.test(s)) return false;
  if (/^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(s)) return false;
  if (s.split(/\s+/).every((w) => /^[a-z0-9:[\]./%()#_-]+$/.test(w) && /[-:[\]/]/.test(w))) return false;
  if (
    /(?:^|\s)(?:bg|text|ring|border|fill|stroke|px|py|p|m|w|h|flex|grid|gap|rounded|shadow|opacity|pointer-events|inline-block|hover|dark|chip|card|absolute|relative|fixed|sticky|top|left|right|bottom)-/.test(
      s,
    )
  )
    return false;
  if (/transparent/.test(s) && /(?:px|%)/.test(s)) return false;
  if (s === "input, select, textarea") return false;
  if (allowLower) return !SKIP_LOWER.has(s);
  if (s.includes(" ")) return true;
  return /^[A-Z("'“‘]/.test(s);
}

function namespaceFor(file: string) {
  const m = file.match(/apps\/web\/src\/features\/([^/]+)\//);
  if (m) return m[1]!;
  if (file.includes("/components/")) return "common";
  if (file.includes("/api/")) return "common";
  if (file.includes("/lib/")) return "common";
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

function inTypeNode(node: ts.Node): boolean {
  let p: ts.Node | undefined = node.parent;
  while (p) {
    if (ts.isTypeNode(p) || ts.isInterfaceDeclaration(p) || ts.isTypeAliasDeclaration(p)) return true;
    if (ts.isStatement(p) || ts.isExpression(p)) return false;
    p = p.parent;
  }
  return false;
}

const usedAlias = new Map<string, string>();
let changedFiles = 0;

for (const file of files.sort()) {
  if (
    /\.test\.(ts|tsx)$/.test(file) ||
    file.includes("/src/i18n/") ||
    file.endsWith("api/types.ts") ||
    file.endsWith("LanguageSwitch.tsx") ||
    file.endsWith("Logo.tsx")
  )
    continue;
  const src = readFileSync(file, "utf8");
  const isTsx = file.endsWith(".tsx");
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, isTsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const ns = namespaceFor(file);
  type Edit = { start: number; end: number; text: string; kind: "jsx" | "expr" | "attr" };
  const edits: Edit[] = [];
  const add = (node: ts.Node, raw: string, kind: "jsx" | "expr" | "attr", allowLower = false) => {
    const text = raw.trim().replace(/\s+/g, " ");
    if (!text || !looksUi(text, allowLower) || /[=<>|&]/.test(text)) return;
    const key = keyFor(ns, text);
    const call = `t(${JSON.stringify(key)})`;
    if (kind === "attr") {
      edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `{${call}}`, kind });
    } else if (kind === "jsx") {
      const orig = node.getText(sf);
      const lead = orig.match(/^\s*/)?.[0] ?? "";
      const trail = orig.match(/\s*$/)?.[0] ?? "";
      edits.push({ start: node.getStart(sf), end: node.getEnd(), text: `${lead}{${call}}${trail}`, kind });
    } else {
      edits.push({ start: node.getStart(sf), end: node.getEnd(), text: call, kind });
    }
  };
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
  // Find existing import alias for t from i18n/index
  let existingAlias: string | null = null;
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && st.moduleSpecifier.getText(sf).includes("i18n/index")) {
      const nb = st.importClause?.namedBindings;
      if (nb && ts.isNamedImports(nb)) {
        for (const el of nb.elements) {
          const name = el.name.text;
          const prop = el.propertyName?.text ?? name;
          if (prop === "t") existingAlias = name;
        }
      }
    }
  }
  const fn = existingAlias ?? (hasLocalT ? "tr" : "t");

  const skipByAncestors = (node: ts.Node): boolean => {
    let a: ts.Node | undefined = node.parent;
    while (a && !ts.isSourceFile(a)) {
      if (ts.isJsxAttribute(a) && ["className", "style"].includes(a.name.getText(sf))) return true;
      if (ts.isCallExpression(a) && ts.isIdentifier(a.expression) && ["clsx", "cn", "cx"].includes(a.expression.text))
        return true;
      if (
        ts.isPropertyAssignment(a) &&
        /^(boxShadow|textShadow|background|filter|fontFamily|fontSize|zIndex)$/.test(a.name.getText(sf))
      )
        return true;
      a = a.parent;
    }
    return false;
  };

  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      if (!skipByAncestors(node)) {
        let p: ts.Node | undefined = node.parent;
        let code = false;
        while (p && !ts.isSourceFile(p)) {
          if (ts.isJsxElement(p)) {
            const tag = p.openingElement.tagName.getText(sf).toLowerCase();
            if (tag === "code" || tag === "pre" || tag === "kbd" || tag === "script" || tag === "style") code = true;
            break;
          }
          if (ts.isJsxSelfClosingElement(p)) {
            const tag = p.tagName.getText(sf).toLowerCase();
            if (tag === "code" || tag === "pre" || tag === "kbd") code = true;
            break;
          }
          p = p.parent;
        }
        if (!code) add(node, node.getText(sf), "jsx", /^[a-z]{2,}$/.test(node.getText(sf).trim()));
      }
    } else if (ts.isJsxAttribute(node) && UI_ATTRS.has(node.name.getText(sf))) {
      const init = node.initializer;
      if (init && ts.isStringLiteral(init)) add(init, init.text, "attr" as never);
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !skipByAncestors(node)) {
      const parent = node.parent;
      let skip = false;
      let p: ts.Node | undefined = node.parent;
      while (p && !ts.isSourceFile(p)) {
        if (
          ts.isImportDeclaration(p) ||
          ts.isExportDeclaration(p) ||
          ts.isTypeNode(p) ||
          ts.isInterfaceDeclaration(p) ||
          ts.isTypeAliasDeclaration(p) ||
          ts.isJsxAttribute(p) ||
          ts.isJsxElement(p) ||
          ts.isJsxSelfClosingElement(p)
        ) {
          skip = true;
          break;
        }
        if (ts.isStatement(p) || ts.isExpression(p)) break;
        p = p.parent;
      }
      if (!skip && !inTypeNode(node) && p) {
        if (ts.isCallExpression(parent)) {
          const callee = parent.expression;
          if (ts.isIdentifier(callee) && NON_UI_CALLS.has(callee.text)) skip = true;
          else if (ts.isPropertyAccessExpression(callee) && callee.expression.getText(sf) === "toast") skip = false;
        }
        if (ts.isPropertyAssignment(parent) && parent.name === node) skip = true;
        if (ts.isPropertyAccessExpression(parent)) skip = true;
        if (ts.isElementAccessExpression(parent)) skip = true;
        if (ts.isBinaryExpression(parent) && parent.operatorToken.kind !== ts.SyntaxKind.PlusToken) skip = true;
        if (!skip) {
          const uiContext =
            ts.isArrayLiteralExpression(parent) ||
            ts.isConditionalExpression(parent) ||
            ts.isCallExpression(parent) ||
            (ts.isPropertyAssignment(parent) && UI_PROPS.has(parent.name.getText(sf))) ||
            ts.isReturnStatement(parent) ||
            (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.PlusToken);
          if (uiContext) add(node, node.text, "expr");
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  if (!edits.length) continue;
  edits.sort((a, b) => a.start - b.start || b.end - a.end);
  const uniq: Edit[] = [];
  for (const e of edits) {
    if (uniq.length && e.start < uniq[uniq.length - 1]!.end) continue;
    uniq.push(e);
  }
  let out = src;
  for (const e of [...uniq].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
  if (!existingAlias && !/(?:from\s+["'][^"']*i18n\/index(?:\.tsx)?["'])/.test(out)) {
    let lastImportEnd = 0;
    for (const st of sf.statements) if (ts.isImportDeclaration(st)) lastImportEnd = st.getEnd();
    const rel = relative(dirname(file), "apps/web/src/i18n/index.tsx").replace(/\\/g, "/");
    const relPath = rel.startsWith(".") ? rel : `./${rel}`;
    const imp = `import { ${fn === "tr" ? "t as tr" : "t"} } from "${relPath}";`;
    if (lastImportEnd) out = `${out.slice(0, lastImportEnd)}\n${imp}${out.slice(lastImportEnd)}`;
    else out = `${imp}\n${out}`;
  }
  usedAlias.set(file, fn);
  changedFiles++;
  console.log(`${file}: ${uniq.length} replacement(s)`);
  if (!dry) writeFileSync(file, out);
}

if (added.size) {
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
