import { describe, expect, it } from 'vitest';
import { fakeCanvas } from '../testing/fakeCanvas.js';
import { AIM } from './aim/index.js';
import { AURAS } from './auras/index.js';
import { FRAMES } from './frames/index.js';
import { GROUND } from './ground/index.js';
import { AIM_STRIKE_MAX_MS, GROUND_MAX_MS, type Cosmetic } from './types.js';

const SIZES = [60, 140, 300];
const card = (width: number) => ({ x: 200, y: 200, width, height: width * 1.4 });
// These draw every cosmetic of the gallery, a thousand of them, so the steps are coarse: a bad
// number shows at any step size, and the suite's time is mostly this file's.
const DT = 50;

describe('the set of cosmetics', () => {
  it('has the full store set, each with its own id and name', () => {
    for (const [prefix, list, size] of [['ground-', GROUND, 225], ['aim-', AIM, 325], ['frame-', FRAMES, 350], ['aura-', AURAS, 175]] as const) {
      expect(list).toHaveLength(size);
      expect(list.every((c: Cosmetic) => c.id.startsWith(prefix) && c.name !== '' && c.blurb !== '')).toBe(true);
    }
    const all = [...GROUND, ...AIM, ...FRAMES, ...AURAS];
    expect(new Set(all.map((c) => c.id)).size).toBe(1075);
    expect(new Set(all.map((c) => c.name)).size).toBe(1075);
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
      for (; t < 1000; t += DT) expect(effect.draw(c.ctx, t, DT)).toBe(true);
      effect.release();
      const released = t;
      while (effect.draw(c.ctx, t, DT) && t - released <= AIM_STRIKE_MAX_MS) t += DT;
      expect(t - released).toBeLessThanOrEqual(AIM_STRIKE_MAX_MS);
      expect(c.calls()).toBeGreaterThan(0);
      expect(c.bad.slice(0, 3)).toEqual([]);
    }
  });

  it.each([...FRAMES, ...AURAS])('$id keeps drawing at every card size', (item) => {
    for (const w of SIZES) {
      const under = fakeCanvas();
      const over = fakeCanvas();
      const effect = item.create(card(w));
      for (let t = 0; t < 20000; t += 700) effect.draw(under.ctx, over.ctx, t, 100);
      expect(under.calls() + over.calls()).toBeGreaterThan(0);
      expect([...under.bad, ...over.bad].slice(0, 3)).toEqual([]);
    }
  });
});
