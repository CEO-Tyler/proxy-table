import { describe, expect, it } from 'vitest';
import { fakeCanvas } from '../../testing/fakeCanvas.js';
import { drawChest } from './art.js';
import { CHESTS, type ChestPose } from './types.js';

const POSES: ChestPose[] = [
  { t: 0, charge: 0, open: 0 },
  { t: 1234, charge: 0.5, open: 0 },
  { t: 5000, charge: 1, open: 0 },
  { t: 5100, charge: 1, open: 0.2 },
  { t: 5200, charge: 1, open: 0.41 },
  { t: 6000, charge: 0, open: 1 },
  { t: 987654, charge: 0, open: 0.7 },
];

describe('chest art', () => {
  it.each(CHESTS)('$id draws every pose with finite numbers', (chest) => {
    for (const box of [{ x: 0, y: 0, width: 190, height: 210 }, { x: 30, y: 40, width: 460, height: 460 }]) {
      for (const pose of POSES) {
        const c = fakeCanvas();
        drawChest(c.ctx, chest, box, pose);
        expect(c.calls()).toBeGreaterThan(0);
        expect(c.bad.slice(0, 3)).toEqual([]);
      }
    }
  });

  it('draws nothing into an empty box and never clears the canvas', () => {
    const c = fakeCanvas();
    drawChest(c.ctx, CHESTS[0]!, { x: 0, y: 0, width: 0, height: 0 }, POSES[0]!);
    expect(c.calls()).toBe(0);
  });
});
