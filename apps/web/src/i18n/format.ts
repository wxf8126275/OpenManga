import type { Lang } from "./index.tsx";

export function localeFor(lang: Lang): string {
  return lang === "zh" ? "zh-CN" : "en-US";
}

function asDate(value: string | number | Date): Date {
  return value instanceof Date ? value : new Date(value);
}

export function formatNumber(n: number, lang: Lang, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(localeFor(lang), opts).format(n);
}

export function formatDate(
  value: string | number | Date,
  lang: Lang,
  opts: Intl.DateTimeFormatOptions = { year: "numeric", month: "short", day: "numeric" },
): string {
  const d = asDate(value);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(localeFor(lang), opts).format(d);
}

export function formatDateTime(value: string | number | Date, lang: Lang): string {
  return formatDate(value, lang, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatTime(value: string | number | Date, lang: Lang): string {
  return formatDate(value, lang, { hour: "numeric", minute: "2-digit" });
}

export function formatRelative(value: string | number | Date, lang: Lang, now = Date.now()): string {
  const ms = asDate(value).getTime() - now;
  if (Number.isNaN(ms)) return "—";
  const abs = Math.abs(ms) / 1000;
  const rtf = new Intl.RelativeTimeFormat(localeFor(lang), { numeric: "auto" });
  if (abs < 60) return rtf.format(Math.round(ms / 1000), "second");
  if (abs < 3600) return rtf.format(Math.round(ms / 60_000), "minute");
  if (abs < 86_400) return rtf.format(Math.round(ms / 3_600_000), "hour");
  if (abs < 30 * 86_400) return rtf.format(Math.round(ms / 86_400_000), "day");
  if (abs < 365 * 86_400) return rtf.format(Math.round(ms / (30 * 86_400_000)), "month");
  return rtf.format(Math.round(ms / (365 * 86_400_000)), "year");
}
