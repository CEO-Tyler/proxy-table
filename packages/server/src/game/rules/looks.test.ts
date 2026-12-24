// The same rule in a rules room, where the looks travel beside the engine's view.
import { describe, expect, it } from 'vitest';
import { ITEM_ENTRIES, type RulesServerMsg } from '@proxytable/shared';
import type { SeatView } from '@proxytable/rules';
import { rulesCards, rulesDeck, rulesGame } from './testkit.js';

const BORDER = ITEM_ENTRIES.find((i) => i.category === 'border')!.id;
type ViewMsg = Extract<RulesServerMsg<SeatView>, { t: 'rulesView' }>;

describe('card looks in a rules room', () => {
  it('tells only the owner what the cards in their hand wear', () => {
    const game = rulesGame();
    game.join('Ann');
    game.join('Bob');
    for (const [seat, tag] of [[0, 'A'], [1, 'B']] as const) {
      game.applyMessage(seat, { t: 'rulesCards', cards: rulesCards(tag), reset: true });
      const deck = rulesDeck(tag);
      const looks = seat === 0 ? Object.fromEntries([...deck.cards, ...deck.commanders].map((c) => [c.name, { border: BORDER }])) : {};
      game.applyMessage(seat, { ...deck, looks });
    }
    game.applyMessage(0, { t: 'start' });
    const view = (seat: number) => game.standing(seat).find((m): m is ViewMsg => m.t === 'rulesView')!;
    expect(Object.keys(view(0).looks ?? {}).length).toBeGreaterThanOrEqual(7);
    expect(view(1).looks).toBeUndefined();
    expect(JSON.stringify(view(1))).not.toContain(BORDER);
  });
});
