// Who is told what a card wears: its owner in hand, command zone and on the battlefield; everyone
// else on the battlefield only.
import { describe, expect, it } from 'vitest';
import { ITEM_ENTRIES, type CardView, type Look, type PlayerView } from '@proxytable/shared';
import { drain, joined, newGame, deckFor } from './testkit.js';

const BORDER = ITEM_ENTRIES.find((i) => i.category === 'border')!.id;
const AURA = ITEM_ENTRIES.find((i) => i.category === 'aura')!.id;

/** Every card of seat 0's deck dressed. */
function dressed(extra: Record<string, unknown> = {}) {
  const game = newGame();
  joined(game, 'Ann');
  joined(game, 'Bob');
  const deck = deckFor(0);
  const looks = Object.fromEntries([...deck.cards, ...deck.commanders].map((c) => [c.name, { border: BORDER }]));
  game.applyMessage(0, { ...deck, looks: { ...looks, ...extra } as Record<string, Look> });
  game.applyMessage(1, deckFor(1));
  game.applyMessage(0, { t: 'start' });
  drain(game, 0);
  drain(game, 1);
  return game;
}

const looked = (cards: readonly CardView[]) => cards.filter((c) => c.look).length;
const ann = (view: PlayerView) => view.players[0]!;

describe('card looks', () => {
  it('shows the owner their hand and command zone, and nobody else', () => {
    const game = dressed();
    expect(looked(game.viewFor(0).hand)).toBe(7);
    expect(looked(ann(game.viewFor(0)).zones.command)).toBe(1);
    expect(looked(ann(game.viewFor(1)).zones.command)).toBe(0);
    expect(JSON.stringify(game.viewFor(1))).not.toContain(BORDER);
    expect(JSON.stringify(game.spectatorView())).not.toContain(BORDER);
  });

  it('shows everyone a card on the battlefield, but nothing of a face-down one or in the graveyard', () => {
    const game = dressed();
    const [one, two, three] = game.viewFor(0).hand;
    game.applyMessage(0, { t: 'move', iid: one!.iid, to: 'battlefield' });
    game.applyMessage(0, { t: 'move', iid: two!.iid, to: 'battlefield', faceDown: true });
    game.applyMessage(0, { t: 'move', iid: three!.iid, to: 'graveyard' });
    for (const view of [game.viewFor(1), game.spectatorView()]) {
      expect(ann(view).zones.battlefield.map((c) => c.look)).toEqual([{ border: BORDER }, undefined]);
      expect(looked(ann(view).zones.graveyard)).toBe(0);
    }
    expect(looked(ann(game.viewFor(0)).zones.battlefield)).toBe(2);
    expect(looked(ann(game.viewFor(0)).zones.graveyard)).toBe(0);
  });

  it('keeps only real items of the right kind, and never refuses a deck over them', () => {
    const name = 'P0-Commander';
    const view = dressed({ [name]: { border: AURA, aura: AURA, attack: 'nothing' } }).viewFor(0);
    expect(ann(view).zones.command[0]!.look).toEqual({ aura: AURA });
    for (const junk of [7, 'x', [], { a: 1 }]) {
      const game = newGame();
      joined(game, 'Ann');
      game.applyMessage(0, { ...deckFor(0), looks: junk as never });
      expect(drain(game, 0).filter((m) => m.t === 'error')).toEqual([]);
    }
  });

  it('names the attacking card in the cue only when it is the attacker’s own, face up, on the battlefield', () => {
    const game = dressed();
    const active = game.viewFor(0).turn!.activeSeat;
    const other = 1 - active;
    const [one, two] = game.viewFor(active).hand;
    game.applyMessage(active, { t: 'move', iid: one!.iid, to: 'battlefield' });
    drain(game, other);
    const cue = (iid: string) => {
      game.applyMessage(active, { t: 'attack', seat: other, iid });
      return drain(game, other).find((m) => m.t === 'cue');
    };
    expect(cue(one!.iid)).toEqual({ t: 'cue', cue: 'attack', from: active, to: other, iid: one!.iid });
    expect(cue(two!.iid)).toEqual({ t: 'cue', cue: 'attack', from: active, to: other });
  });
});
