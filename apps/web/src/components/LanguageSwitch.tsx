import { useLang, useT } from "../i18n/index.tsx";

/** Switches the interface between Simplified Chinese and English; reload so module-level label tables refresh too. */
export function LanguageSwitch({ className = "" }: { className?: string }) {
  const t = useT();
  const { lang, setLang } = useLang();
  const choose = (next: "en" | "zh") => {
    if (next === lang) return;
    setLang(next);
    if (typeof window !== "undefined") window.location.reload();
  };
  return (
    <fieldset
      className={`m-0 inline-flex items-center rounded-md border border-[var(--border)] p-0.5 ${className}`}
      aria-label={t("common.language")}
    >
      <button
        type="button"
        className={`rounded px-1.5 py-0.5 text-[11px] ${lang === "zh" ? "bg-[var(--panel-2)] font-medium" : "muted"}`}
        aria-pressed={lang === "zh"}
        onClick={() => choose("zh")}
      >
        中文
      </button>
      <button
        type="button"
        className={`rounded px-1.5 py-0.5 text-[11px] ${lang === "en" ? "bg-[var(--panel-2)] font-medium" : "muted"}`}
        aria-pressed={lang === "en"}
        onClick={() => choose("en")}
      >
        EN
      </button>
    </fieldset>
  );
}
