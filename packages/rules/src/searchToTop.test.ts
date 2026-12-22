// A search that puts the card found on top of the library (CR 701.23, 701.24): the library is
// shuffled first and the card goes on top after it, so it is the next card drawn.
import { describe, expect, it } from 'vitest';
import { pick, playTable, spellOf } from './testing/play.js';
import { creature, sorcery } from './testing/scenario.js';

describe('search ... then shuffle and put that card on top', () => {
  const filler = Array.from({ length: 11 }, (_, i) => creature('Test Filler ' + i, '{1}', 1, 1));
  const wanted = creature('Test Wanted', '{1}', 2, 2);
  const seek = sorcery('Test Seek', '{B}', { abilities: [spellOf('Search your library for a card, then shuffle and put that card on top.', [{ op: 'search', who: 'you', filter: {}, to: 'library', n: 1 }])] });

  it.each([1, 2, 3, 4, 5, 6])('the card found is on top after the shuffle (seed %i)', (seed) => {
    // The wanted card starts in the middle of twelve: a shuffle that took it along would leave it on top one time in twelve.
    const t = playTable({ seed, hands: [[seek], []], libraries: [[...filler.slice(0, 6), wanted, ...filler.slice(6)], []] });
    const events = t.cast(0, 'Test Seek', pick('Test Wanted'));
    expect(events.filter((e) => e.e.k === 'shuffle')).toHaveLength(1);
    const library = t.sc.state.zones.library[0] ?? [];
    expect(library).toHaveLength(12);
    expect(t.names([library[library.length - 1] as string])).toStrictEqual(['Test Wanted']);
  });
});
