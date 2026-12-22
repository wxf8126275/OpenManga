/**
 * Candidate scanner for untranslated English UI copy in apps/web/src.
 * Usage: bun scripts/i18n-audit.ts [--report] [path...]
 * Prints `path:line: snippet` per candidate; exits 1 when candidates remain unless --report is given.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

type AllowRule = { glob: string; re: RegExp };

function loadAllow(): AllowRule[] {
  const allowPath = "scripts/i18n-allowlist.txt";
  return existsSync(allowPath)
    ? readFileSync(allowPath, "utf8")
        .split("\n")
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith("#"))
        .map((l) => {
          const hit = l.match(/^([^|]+)\|(.*)$/);
          return hit ? { glob: hit[1]!.trim(), re: new RegExp(hit[2]!.trim()) } : null;
        })
        .filter((x): x is AllowRule => x !== null)
    : [];
}

function globToRe(glob: string) {
  const escaped = glob.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `^${escaped
      .replace(/\*\*/g, "__DOUBLESTAR__")
      .replace(/\*/g, "[^/]*")
      .replace(/__DOUBLESTAR__/g, ".*")}$`,
  );
}

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

const skipFile = (file: string) =>
  /\.test\.(ts|tsx)$/.test(file) || file.includes("/src/i18n/") || file.endsWith("api/types.ts");

import ts from "typescript";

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
const SKIP_CALLS = new Set(["t", "tr", "tGlobal", "require", "import"]);
const LOOKS_UI = (s: string, allowLower = false) =>
  /[A-Za-z]{2,}/.test(s) &&
  (allowLower || s.includes(" ") || /^[A-Z("'“‘]/.test(s)) &&
  !/^(https?:|#|\/|\.\/|[\w.-]+\.(?:ts|tsx|css|png|jpg|json)$)/.test(s) &&
  !/^[A-Z][A-Z0-9_]{2,}$/.test(s) &&
  !/^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(s) &&
  !s.split(/\s+/).every((w) => /^[a-z0-9:[\]./%()#_-]+$/.test(w) && /[-:[\]/]/.test(w)) &&
  !/(?:^|\s)!?(?:bg|text|ring|border|fill|stroke|px|py|p|m|w|h|flex|grid|gap|rounded|shadow|opacity|pointer-events|inline-block|hover|dark|chip|card|absolute|relative|fixed|sticky|top|left|right|bottom)-/.test(
    s,
  ) &&
  !(/transparent/.test(s) && /(?:px|%)/.test(s)) &&
  s !== "input, select, textarea";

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
]);

function inTypeNode(node: ts.Node): boolean {
  let p: ts.Node | undefined = node.parent;
  while (p) {
    if (ts.isTypeNode(p) || ts.isInterfaceDeclaration(p) || ts.isTypeAliasDeclaration(p)) return true;
    if (ts.isStatement(p) || ts.isExpression(p)) return false;
    p = p.parent;
  }
  return false;
}

export function scanContent(file: string, content: string, allow: AllowRule[] = loadAllow()): string[] {
  const rel = file.startsWith("/") ? relative(process.cwd(), file) : file;
  const isTsx = file.endsWith(".tsx");
  const fileAllow = allow.filter((a) => globToRe(a.glob).test(rel) || globToRe(a.glob).test(file));
  const allowed = (text: string) => fileAllow.some((a) => a.re.test(text));
  const sf = ts.createSourceFile(
    file,
    content,
    ts.ScriptTarget.Latest,
    true,
    isTsx ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const findings: string[] = [];
  const seen = new Set<string>();
  const report = (node: ts.Node, raw: string, allowLower = false) => {
    const text = raw.trim().replace(/\s+/g, " ");
    if (!text || !LOOKS_UI(text, allowLower) || /[=<>|&]/.test(text) || allowed(text)) return;
    let a: ts.Node | undefined = node.parent;
    while (a && !ts.isSourceFile(a)) {
      if (ts.isJsxAttribute(a) && ["className", "style"].includes(a.name.getText(sf))) return;
      if (ts.isCallExpression(a) && ts.isIdentifier(a.expression) && ["clsx", "cn", "cx"].includes(a.expression.text))
        return;
      if (
        ts.isPropertyAssignment(a) &&
        /^(boxShadow|textShadow|background|filter|fontFamily|fontSize|zIndex)$/.test(a.name.getText(sf))
      )
        return;
      a = a.parent;
    }
    const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    const key = `${line}:${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push(`${rel}:${line + 1}: ${text}`);
  };
  const visit = (node: ts.Node) => {
    if (ts.isJsxText(node)) {
      const raw = node.getText(sf);
      const text = raw.replace(/\s+/g, " ").trim();
      if (/^[a-z]{2,}$/.test(text) && SKIP_LOWER.has(text)) {
        /* skip keyword-like fragments */
      } else {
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
        if (!code) report(node, text, /^[a-z]{2,}$/.test(text));
      }
    } else if (ts.isJsxAttribute(node) && UI_ATTRS.has(node.name.getText(sf))) {
      const init = node.initializer;
      if (init && ts.isStringLiteral(init)) report(init, init.text);
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      let p: ts.Node | undefined = node.parent;
      let skip = false;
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
        const parent = node.parent;
        if (ts.isCallExpression(parent) && ts.isIdentifier(parent.expression) && SKIP_CALLS.has(parent.expression.text))
          skip = true;
        if (ts.isPropertyAssignment(parent) && parent.name === node) skip = true;
        if (ts.isPropertyAccessExpression(parent)) skip = true;
        if (ts.isElementAccessExpression(parent)) skip = true;
        if (!skip) {
          const uiContext =
            ts.isArrayLiteralExpression(parent) ||
            ts.isConditionalExpression(parent) ||
            ts.isCallExpression(parent) ||
            ts.isPropertyAssignment(parent) ||
            ts.isReturnStatement(parent) ||
            (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.PlusToken);
          if (uiContext) report(node, node.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return findings;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const report = args.includes("--report");
  const paths = args.filter((a) => !a.startsWith("--"));
  const roots = paths.length ? paths : ["apps/web/src"];
  const allow = loadAllow();
  const findings: string[] = [];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    const files = statSync(root).isDirectory() ? walk(root) : [root];
    for (const file of files) {
      if (skipFile(file)) continue;
      findings.push(...scanContent(file, readFileSync(file, "utf8"), allow));
    }
  }
  for (const f of findings) console.log(f);
  console.log(`${findings.length} candidate(s)`);
  if (findings.length && !report) process.exit(1);
}
