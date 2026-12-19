import { spokenWords } from "@openmanga/domain";

/** Narration text rows tagged by chapter, as stored in the database. */
export type ChapterTextRow = { chapterId: string; text: string };

/** Spoken-word totals per chapter for a language track (CJK: two characters per word, English: whitespace words). */
export function wordsByChapter(rows: readonly ChapterTextRow[], language: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    if (!r.text.trim()) continue;
    out.set(r.chapterId, (out.get(r.chapterId) ?? 0) + spokenWords(r.text, language));
  }
  return out;
}
