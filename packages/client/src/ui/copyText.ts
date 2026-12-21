// Copying a short text (the room code) without the Clipboard API, which exists only on https and
// localhost: friends use the plain http address. The text is selected on the page and the browser
// is asked to copy the selection; when it will not, the text stays selected for Ctrl+C.

export interface CopyEnv {
  /** Selects the element's text on the page; false when the page cannot select. */
  select(el: HTMLElement): boolean;
  /** Copies the selection; false when the browser refused. */
  copy(): boolean;
}

export function browserCopyEnv(): CopyEnv {
  return {
    select(el) {
      const selection = typeof window.getSelection === 'function' ? window.getSelection() : null;
      if (!selection || typeof document.createRange !== 'function') return false;
      const range = document.createRange();
      range.selectNodeContents(el);
      selection.removeAllRanges();
      selection.addRange(range);
      return true;
    },
    copy() {
      try {
        // Deprecated, but still the one way to copy that works over plain http.
        return document.execCommand('copy');
      } catch {
        return false;
      }
    },
  };
}

/** 'copied': on the clipboard. 'selected': selected on the page, for Ctrl+C. 'failed': neither. */
export type CopyResult = 'copied' | 'selected' | 'failed';

export function copyElementText(el: HTMLElement, env: CopyEnv = browserCopyEnv()): CopyResult {
  if (!env.select(el)) return 'failed';
  return env.copy() ? 'copied' : 'selected';
}

/** What the copy button says after a press. */
export const COPY_WORDS: Record<CopyResult, string> = {
  copied: 'Copied',
  selected: 'Selected: press Ctrl+C',
  failed: 'Select it and copy',
};
