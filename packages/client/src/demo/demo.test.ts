// The demo board must show every state the table can draw, or the visual check proves nothing.
import type { CardView } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { analyzeCasts, unknownSources } from '../ui/castable.js';
import { Overrides } from '../ui/overrides.js';
import { demoIndex, MISSING_CARD } from './demoCards.js';
import { createDemoGame, DEMO_SEAT } from './demoGame.js';

const index = demoIndex();
const overrides = new Overrides(null);
const names = (cards: readonly CardView[]): (string | null)[] => cards.map((c) => c.ref?.name ?? null);

describe('demo board', () => {
  const view = createDemoGame().viewFor(DEMO_SEAT);
  const [me, second, third] = view.players;

  it('seats three players, the viewer to act in Main 1 and one player disconnected', () => {
    expect(view.players).toHaveLength(3);
    expect(view.turn).toEqual({ activeSeat: DEMO_SEAT, phase: 'Main1', number: 1 });
    expect(third?.connected).toBe(false);
  });

  it('leaves the viewer exactly the seven planned cards: setting it up draws nothing', () => {
    expect(view.hand).toHaveLength(7);
  });

  it('has a hand with castable, check, short-colors and short-mana cards', () => {
    const casts = analyzeCasts(view, index, overrides);
    const hand = view.hand.map((c) => casts.get(c.iid)?.verdict.status);
    for (const status of ['castable', 'check', 'short-colors', 'short-mana']) expect(hand).toContain(status);
  });

  it('has a tapped unknown source, so its override can be tried', () => {
    expect(unknownSources(view, index, overrides).map((s) => s.name)).toContain('Confluence Spire');
    const spire = me?.zones.battlefield.find((c) => c.ref?.name === 'Confluence Spire');
    expect(spire?.tapped).toBe(true);
  });

  it('has a taxed commander, piles, counters, a face-down card, a token and a reveal', () => {
    expect(me?.zones.command[0]?.counters).toEqual({ tax: 2 });
    expect(me?.zones.graveyard.length).toBeGreaterThan(0);
    expect(me?.zones.exile.length).toBeGreaterThan(0);
    expect(me?.zones.battlefield.some((c) => (c.counters['+1/+1'] ?? 0) > 0)).toBe(true);
    expect(me?.counters['cmdr:1']).toBeGreaterThan(0);
    expect(second?.zones.battlefield.some((c) => c.faceDown && c.ref === null)).toBe(true);
    expect(second?.zones.battlefield.some((c) => c.token)).toBe(true);
    expect(view.revealed.map((r) => r.owner)).toEqual([1]);
  });

  it('knows every card shown, apart from the one that stands for a missing card', () => {
    const shown = [...view.hand, ...view.players.flatMap((p) => Object.values(p.zones).flat())];
    const unknown = names(shown.filter((c) => c.ref !== null && index.findCard(c.ref) === undefined));
    expect(unknown).toEqual([MISSING_CARD]);
  });

  it('can stop in the lobby, and start from there', () => {
    const game = createDemoGame({ lobby: true });
    expect(game.viewFor(DEMO_SEAT).turn).toBeNull();
    game.applyMessage(DEMO_SEAT, { t: 'start' });
    expect(game.viewFor(DEMO_SEAT).started).toBe(true);
  });
});
