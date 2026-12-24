import { describe, expect, it } from 'vitest';
import { BACKS } from '../store/content/backs.js';
import { backCss } from './cardBacks.js';

describe('card backs on the table', () => {
  it('dresses each seat in its own back and leaves the others stock', () => {
    const [one, two] = BACKS as [(typeof BACKS)[number], (typeof BACKS)[number]];
    const css = backCss(new Map([[0, one.id], [2, two.id], [3, 'gone']]));
    expect(css).toContain(`.seat-area[data-seat="0"] .card-back{`);
    expect(css).toContain(`border-color:${two.edge}`);
    expect(css).not.toContain('data-seat="1"');
    expect(css).not.toContain('data-seat="3"');
  });
});
