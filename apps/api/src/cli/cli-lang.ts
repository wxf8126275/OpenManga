import { normalizeServerLang, type ServerLang } from "@openmanga/domain";

/**
 * The language the interactive CLI commands speak: `OM_LANG` when set, else `LANG`, else English. Logs, scripts and
 * `bootstrap` output stay English; this is for what a person runs by hand (`admin:create`, `db:seed`).
 */
export function cliLang(env: Record<string, string | undefined> = process.env): ServerLang {
  return normalizeServerLang(env.OM_LANG ?? env.LANG ?? "en");
}

/** One line in the CLI's language: the Chinese form for zh, the English form otherwise, `{name}` interpolated. */
export function cliText(
  env: Record<string, string | undefined>,
  forms: { en: string; zh: string },
  vars: Record<string, string | number> = {},
): string {
  const text = cliLang(env) === "zh" ? forms.zh : forms.en;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : m));
}
