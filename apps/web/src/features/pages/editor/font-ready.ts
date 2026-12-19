/**
 * Runs `onReady` once a web font family has loaded in the browser (cancelling on dispose). Falls back to calling
 * immediately where FontFaceSet is unavailable (tests, non-browser renders).
 */
export function whenFontReady(family: string, onReady: () => void): () => void {
  const fonts = typeof document !== "undefined" ? document.fonts : undefined;
  if (!fonts?.load) {
    onReady();
    return () => {};
  }
  let alive = true;
  void fonts
    .load(`16px "${family.replace(/"/g, "")}"`)
    .then(() => {
      if (alive) onReady();
    })
    .catch(() => {});
  return () => {
    alive = false;
  };
}
