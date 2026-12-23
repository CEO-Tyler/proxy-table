import { describe, expect, it } from 'vitest';
import { fakeCanvas } from '../testing/fakeCanvas.js';
import { AIM } from './aim/index.js';
import { FRAMES } from './frames/index.js';
import { GROUND } from './ground/index.js';
import { AIM_STRIKE_MAX_MS, GROUND_MAX_MS, type Cosmetic } from './types.js';

const SIZES = [60, 140, 300];
const card = (width: number) => ({ x: 200, y: 200, width, height: width * 1.4 });
const DT = 16;

describe('the set of cosmetics', () => {
  it('has five of each kind, each with its own id and name', () => {
    for (const [prefix, list] of [['ground-', GROUND], ['aim-', AIM], ['frame-', FRAMES]] as const) {
      expect(list).toHaveLength(5);
      expect(list.every((c: Cosmetic) => c.id.startsWith(prefix) && c.name !== '' && c.blurb !== '')).toBe(true);
    }
    const all = [...GROUND, ...AIM, ...FRAMES];
    expect(new Set(all.map((c) => c.id)).size).toBe(15);
    expect(new Set(all.map((c) => c.name)).size).toBe(15);
  });

  it.each(GROUND)('$id draws, stays finite and ends by itself', (item) => {
    for (const w of SIZES) {
      const under = fakeCanvas();
      const over = fakeCanvas();
      const effect = item.create(card(w));
      let t = 0;
      while (effect.draw(under.ctx, over.ctx, t, DT) && t <= GROUND_MAX_MS) t += DT;
      expect(t).toBeLessThanOrEqual(GROUND_MAX_MS);
      expect(under.calls() + over.calls()).toBeGreaterThan(0);
      expect([...under.bad, ...over.bad].slice(0, 3)).toEqual([]);
    }
  });

  it.each(AIM)('$id holds while aiming, strikes and ends, even with both ends together', (item) => {
    for (const end of [{ x: 600, y: 80 }, { x: 100, y: 500 }]) {
      const c = fakeCanvas();
      const effect = item.create(() => ({ x: 100, y: 500 }), () => end);
      let t = 0;
      for (; t < 3000; t += DT) expect(effect.draw(c.ctx, t, DT)).toBe(true);
      effect.release();
      const released = t;
      while (effect.draw(c.ctx, t, DT) && t - released <= AIM_STRIKE_MAX_MS) t += DT;
      expect(t - released).toBeLessThanOrEqual(AIM_STRIKE_MAX_MS);
      expect(c.calls()).toBeGreaterThan(0);
      expect(c.bad.slice(0, 3)).toEqual([]);
    }
  });

  it.each(FRAMES)('$id keeps drawing at every card size', (item) => {
    for (const w of SIZES) {
      const under = fakeCanvas();
      const over = fakeCanvas();
      const effect = item.create(card(w));
      for (let t = 0; t < 20000; t += 100) effect.draw(under.ctx, over.ctx, t, 100);
      expect(under.calls() + over.calls()).toBeGreaterThan(0);
      expect([...under.bad, ...over.bad].slice(0, 3)).toEqual([]);
    }
  });
});
