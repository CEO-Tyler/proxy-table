import { describe, expect, it } from 'vitest';
import { BACKS } from '../store/content/backs.js';
import { backCss, peeks } from './cardBacks.js';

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

describe('card backs that are easier to see', () => {
  const [one] = BACKS as [(typeof BACKS)[number]];
  const css = backCss(new Map([[1, one.id]]));

  it('follows a card to its owner, wherever it lies face down', () => {
    expect(css).toContain('.card.card[data-owner="1"] .card-back{');
  });

  it("shows on the player's seat in the lobby", () => {
    expect(css).toContain('.ptl-plate[data-seat="1"] .card-back');
  });

  it('knows from the log who is looking through their library', () => {
    const players = [{ seat: 0, name: 'Ann' }, { seat: 1, name: 'Bo' }];
    expect(peeks(['Bo searches their library', 'Ann looks at the top 2 cards of their library'], players)).toEqual([1, 0]);
    expect(peeks(['Ann: Bo searches their library', 'Annie looks at the top card of their library', 'Ann draws a card'], players)).toEqual([]);
  });
});
