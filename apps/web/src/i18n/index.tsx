import { localizeServerMessage } from "@openmanga/domain/browser";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { en, type Message, type MessageKey } from "./en.ts";
import { zh } from "./zh.ts";

export type { Message, MessageKey };
export type Lang = "en" | "zh";
export type Vars = Record<string, string | number>;

const STORAGE_KEY = "om-lang";

export function normalizeLang(value: unknown): Lang | null {
  if (typeof value !== "string") return null;
  const v = value.trim().toLowerCase();
  if (v === "zh" || v.startsWith("zh-") || v.startsWith("zh_")) return "zh";
  if (v === "en" || v.startsWith("en-") || v.startsWith("en_")) return "en";
  return null;
}

export function detectLang(langs: readonly string[]): Lang {
  for (const l of langs) {
    const n = normalizeLang(l);
    if (n) return n;
  }
  return "en";
}

export function initialLang(): Lang {
  try {
    if (typeof localStorage !== "undefined") {
      const saved = normalizeLang(localStorage.getItem(STORAGE_KEY));
      if (saved) return saved;
    }
  } catch {}
  if (typeof navigator !== "undefined") {
    const list = navigator.languages?.length ? navigator.languages : navigator.language ? [navigator.language] : [];
    return detectLang(list);
  }
  return "en";
}

export function translate(lang: Lang, key: MessageKey, vars: Vars = {}): string {
  const messages = lang === "zh" ? zh : en;
  const message: Message = messages[key] ?? en[key] ?? key;
  const raw = typeof message === "string" ? message : vars.count === 1 ? message.one : message.other;
  return raw.replace(/\{(\w+)\}/g, (match, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : match));
}

let current: Lang = typeof window !== "undefined" ? initialLang() : "en";

export function currentLang(): Lang {
  return current;
}

export function applyDocumentLang(lang: Lang) {
  if (typeof document !== "undefined") document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
}

function setCurrent(lang: Lang) {
  current = lang;
  applyDocumentLang(lang);
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(STORAGE_KEY, lang);
  } catch {}
}

/** Global translator for module-level label tables and non-React code; reads the current language. */
export function t(key: MessageKey, vars?: Vars): string {
  return translate(current, key, vars);
}

export function tGlobal(key: MessageKey, vars?: Vars): string {
  return t(key, vars);
}

/**
 * Text the server stored or sent (a job's failure reason, an agent run's error) in the current language. The stored
 * form stays English so logs and older rows agree; this is where it becomes what a person reads. Unknown text is
 * shown unchanged, and null/undefined becomes "".
 */
export function serverText(message: string | null | undefined): string {
  if (!message) return "";
  return localizeServerMessage(message, current);
}

/** Test seam: pin the module's current language without a provider. */
export function setLangForTest(lang: Lang) {
  current = lang;
}

type I18nContextValue = { lang: Lang; setLang: (lang: Lang) => void };
const I18nContext = createContext<I18nContextValue>({ lang: "en", setLang: () => {} });

export function I18nProvider({ children, initial }: { children: ReactNode; initial?: Lang }) {
  const [lang, setLangState] = useState<Lang>(() => initial ?? initialLang());
  useEffect(() => {
    setCurrent(lang);
  }, [lang]);
  const setLang = useCallback((next: Lang) => {
    setCurrent(next);
    setLangState(next);
  }, []);
  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): (key: MessageKey, vars?: Vars) => string {
  const { lang } = useContext(I18nContext);
  return useCallback((key: MessageKey, vars?: Vars) => translate(lang, key, vars), [lang]);
}

export function useLang(): I18nContextValue {
  return useContext(I18nContext);
}
