/** Which language a prompt template is written in, and which one a project's jobs should use. */
export type TemplateLocale = "en" | "zh";

/** Any BCP-47-like language tag that denotes Chinese (zh, zh-CN, zh_Hant, …). */
export function isChineseLanguage(language: string | null | undefined): boolean {
  if (typeof language !== "string") return false;
  return /^zh(?:$|[-_])/i.test(language.trim());
}

/** The template locale a project's language asks for: Chinese for zh, English otherwise. */
export function pickLocale(language: string | null | undefined): TemplateLocale {
  return isChineseLanguage(language) ? "zh" : "en";
}

/**
 * The template to run: the Chinese one for a Chinese project, else the English one. A Chinese project whose prompt has
 * no Chinese version yet runs the English one, so no job ever has no prompt to send.
 */
export function pickTemplate<T extends { locale?: TemplateLocale }, U extends T>(
  en: T,
  zh: U | null | undefined,
  language: string | null | undefined,
): T | U {
  return pickLocale(language) === "zh" && zh ? zh : en;
}
