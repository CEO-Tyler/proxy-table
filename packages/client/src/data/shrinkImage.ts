// Card pictures made for printing are several megabytes and thousands of pixels wide; a screen shows
// a card a few hundred pixels wide. Showing the originals makes the browser hold every one decoded
// at full size (tens of megabytes each), which is what stalls a page of them. So a large picture is
// drawn once at screen size, by the browser's own decoder and off the page's thread, and that small
// copy is what is shown. The file on disk is never changed.

/** Wide enough to stay sharp in the zoomed view; the stock pictures shown beside these are 488 wide. */
export const SHOWN_WIDTH = 672;
/** Files below this are shown as they are: they are already about screen size. */
export const SHRINK_ABOVE_BYTES = 350 * 1024;
const AT_ONCE = 3;

export type Shrink = (file: Blob) => Promise<Blob>;

interface Drawing {
  bitmap(file: Blob, width: number): Promise<{ width: number; height: number; close?: () => void }>;
  encode(bitmap: { width: number; height: number }): Promise<Blob>;
}

/** The browser's own picture decoder and encoder; null where there is none (tests, very old browsers). */
function browserDrawing(): Drawing | null {
  if (typeof createImageBitmap !== 'function' || typeof OffscreenCanvas !== 'function') return null;
  return {
    bitmap: (file, width) => createImageBitmap(file, { resizeWidth: width, resizeQuality: 'high' }),
    async encode(bitmap) {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('no canvas');
      context.drawImage(bitmap as ImageBitmap, 0, 0);
      // WebP keeps see-through corners, which JPEG would paint black.
      return canvas.convertToBlob({ type: 'image/webp', quality: 0.88 });
    },
  };
}

/**
 * Makes the function that gives the picture to show for a file: a screen-size copy of a large one,
 * the file itself when it is small, cannot be read as a picture, or would not get smaller. A few
 * are worked on at a time, the rest wait their turn. Null when the browser cannot do it.
 */
export function createShrink(drawing: Drawing | null = browserDrawing()): Shrink | null {
  if (!drawing) return null;
  let running = 0;
  const queue: (() => void)[] = [];
  const turn = async (): Promise<void> => {
    if (running >= AT_ONCE) await new Promise<void>((go) => queue.push(go));
    running++;
  };
  const done = (): void => {
    running--;
    queue.shift()?.();
  };
  return async (file) => {
    if (file.size <= SHRINK_ABOVE_BYTES) return file;
    await turn();
    try {
      const bitmap = await drawing.bitmap(file, SHOWN_WIDTH);
      try {
        const small = await drawing.encode(bitmap);
        return small.size > 0 && small.size < file.size ? small : file;
      } finally {
        bitmap.close?.();
      }
    } catch {
      return file;
    } finally {
      done();
    }
  };
}
