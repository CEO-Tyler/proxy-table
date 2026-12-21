// Hidden information over whole random games: decks of uniquely named cards, random play with
// fixes mixed in, and after every action an oracle that reads the internal state with its own
// statement of who may know what (testing/games.ts oracleSees; never view.ts). A seat's view,
// the events addressed to it and the public log may name a card only if that seat was ever
// entitled to know it, and may not hold the id of a card hidden from it.
//
// Proven able to fail: with view.ts changed to show every hand, this test names the seed, the
// action and the card (docs/RULES-ENGINE.md, testing). RULES_PROPERTY_RUNS=300 for a long run.
import { describe, expect, it } from 'vitest';
import { play } from './testing/games.js';
import { MEDDLING } from './testing/player.js';

const RUNS = Math.max(1, Number(process.env.RULES_PROPERTY_RUNS ?? '') || 4);
const ACTIONS = 160;

describe('no seat is ever shown a card hidden from it', () => {
  it('holds over ' + RUNS + ' random games of up to ' + ACTIONS + ' actions with fixes mixed in', () => {
    const failures: string[] = [];
    let fixes = 0;
    let steps = 0;
    for (let i = 0; i < RUNS; i++) {
      const g = play({ seed: 2000 + i, actions: ACTIONS, player: MEDDLING, secret: true });
      failures.push(...g.broken.hidden);
      fixes += (g.kinds.fix ?? 0) - (g.kinds.fixRefused ?? 0);
      steps += g.steps.length;
    }
    expect(failures).toStrictEqual([]);
    // The games went somewhere (a fix can end one early): there was something to hide and to show.
    expect(steps).toBeGreaterThan(RUNS * ACTIONS * 0.6);
    expect(fixes).toBeGreaterThan(RUNS);
  }, 120_000 + RUNS * 15_000);

  // The same scan over the raw events of apply does fail: a public event can hold the id of a
  // card that is hidden by the time it is sent (returned to a hand, named by a fix). So the scan
  // can fail, and view.eventsFor is what makes it pass above.
  it('the raw events of apply would give hidden ids away; eventsFor is what a seat is sent', () => {
    const failures: string[] = [];
    for (let i = 0; i < RUNS; i++) failures.push(...play({ seed: 2000 + i, actions: ACTIONS, player: MEDDLING, secret: true, rawEvents: true }).broken.hidden);
    expect(failures.length).toBeGreaterThan(0);
    expect(failures.every((f) => f.includes('is sent an event holding the id of a hidden card'))).toBe(true);
  }, 120_000 + RUNS * 15_000);
});
