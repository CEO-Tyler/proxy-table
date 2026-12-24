import { describe, expect, it } from 'vitest';
import { createShrink, SHOWN_WIDTH, SHRINK_ABOVE_BYTES } from './shrinkImage.js';

const blob = (bytes: number): Blob => new Blob([new Uint8Array(bytes)]);

function drawing(options: { encoded?: number; fail?: boolean } = {}) {
  const log = { widths: [] as number[], closed: 0, most: 0, now: 0 };
  return {
    log,
    async bitmap(_file: Blob, width: number) {
      log.widths.push(width);
      log.most = Math.max(log.most, ++log.now);
      await new Promise((r) => setTimeout(r, 0));
      log.now--;
      if (options.fail) throw new Error('not a picture');
      return { width, height: 936, close: () => void log.closed++ };
    },
    encode: async () => blob(options.encoded ?? 60_000),
  };
}

describe('the picture shown for a card file', () => {
  it('is a screen-size copy of a large file, and the bitmap is let go', async () => {
    const d = drawing();
    const shown = await createShrink(d)!(blob(SHRINK_ABOVE_BYTES + 1));
    expect(shown.size).toBe(60_000);
    expect(d.log.widths).toEqual([SHOWN_WIDTH]);
    expect(d.log.closed).toBe(1);
  });

  it('is the file itself when it is small, is not a picture, or would not get smaller', async () => {
    const small = blob(SHRINK_ABOVE_BYTES);
    const d = drawing();
    expect(await createShrink(d)!(small)).toBe(small);
    expect(d.log.widths).toEqual([]);
    const large = blob(SHRINK_ABOVE_BYTES * 2);
    expect(await createShrink(drawing({ fail: true }))!(large)).toBe(large);
    expect(await createShrink(drawing({ encoded: SHRINK_ABOVE_BYTES * 3 }))!(large)).toBe(large);
  });

  it('works on a few at a time, and every one is answered', async () => {
    const d = drawing();
    const shrink = createShrink(d)!;
    const shown = await Promise.all(Array.from({ length: 20 }, () => shrink(blob(SHRINK_ABOVE_BYTES + 1))));
    expect(shown.every((b) => b.size === 60_000)).toBe(true);
    expect(d.log.most).toBeLessThanOrEqual(3);
  });

  it('is not offered where the browser cannot draw pictures', () => {
    expect(createShrink(null)).toBeNull();
  });
});
