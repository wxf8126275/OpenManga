import { expect, test } from "bun:test";
import { whenFontReady } from "./font-ready.ts";

test("whenFontReady calls back after the web font loads and can be cancelled", async () => {
  let resolve!: () => void;
  const calls: string[] = [];
  const original = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    fonts: {
      load: (spec: string) => {
        calls.push(spec);
        return new Promise<void>((r) => {
          resolve = r;
        });
      },
    },
  };
  try {
    let ready = 0;
    const off = whenFontReady("Noto Sans SC", () => ready++);
    expect(calls).toEqual(['16px "Noto Sans SC"']);
    expect(ready).toBe(0);
    resolve();
    await Promise.resolve();
    expect(ready).toBe(1);

    let cancelled = 0;
    const stop = whenFontReady("Noto Sans SC", () => cancelled++);
    stop();
    resolve();
    await Promise.resolve();
    expect(cancelled).toBe(0);
    off();
  } finally {
    (globalThis as { document?: unknown }).document = original;
  }
});

test("whenFontReady calls back immediately when the FontFaceSet is unavailable", () => {
  const original = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = undefined;
  try {
    let ready = 0;
    whenFontReady("Noto Sans SC", () => ready++);
    expect(ready).toBe(1);
  } finally {
    (globalThis as { document?: unknown }).document = original;
  }
});
