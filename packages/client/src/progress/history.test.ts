import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noStats } from '@proxytable/shared';
import { asElement, fakeGlobals, type FakeElement } from '../testing/fakeDom.js';
import { openHistory } from './history.js';
import { closeProfile, openProfile, payGame, type GameResultMsg } from './profile.js';

let body: FakeElement;

beforeEach(async () => {
  const globals = fakeGlobals();
  body = globals.document.body;
  for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
  await openProfile({ read: async () => null, write: async () => {} });
});
afterEach(() => {
  closeProfile();
  vi.unstubAllGlobals();
});

const result = (gameId: string, won: boolean): GameResultMsg => ({
  t: 'gameResult', gameId, won, draw: false, players: 2, place: won ? 1 : 2, deck: null, seconds: 754,
  stats: { ...noStats(), damage: 9 },
  table: [
    { name: 'Ann', deck: 'Invented Leader', life: 12, won, you: true },
    { name: 'Bo', deck: '', life: -2, won: !won, you: false },
  ],
});

const entries = (): FakeElement[] => body.elements().filter((el) => el.tagName === 'details');

describe('the match history screen', () => {
  it('says where games come from when there are none', () => {
    openHistory(asElement(body), () => {});
    expect(entries()).toHaveLength(0);
    expect(body.textContent).toContain('Finished rules games appear here');
    expect(body.textContent).toContain('free table');
  });

  it('lists games newest first, with everything about each inside', () => {
    const first = payGame(result('a', true))!;
    payGame(result('b', false));
    openHistory(asElement(body), () => {});
    const [newest, oldest] = entries();
    expect(entries()).toHaveLength(2);
    expect(newest!.find('summary', (el) => el.tagName === 'summary').textContent).toContain('Defeat');
    const summary = oldest!.find('summary', (el) => el.tagName === 'summary').textContent;
    expect(summary).toContain('Victory');
    expect(summary).toContain('Ann, Bo');
    for (const text of ['Ann (you)', 'Invented Leader', '12 life', 'Bo', '-2 life', '12 min 34 s', 'Total damage dealt', `Match score${first.score}`, `+${first.totalXp.toLocaleString('en-US')} XP`, `+${first.rolls} 🍕`]) {
      expect(oldest!.textContent).toContain(text);
    }
  });

  it('goes back to the menu', () => {
    const closed = vi.fn();
    openHistory(asElement(body), closed);
    body.button('← Back').click();
    expect(closed).toHaveBeenCalled();
    expect(body.childElementCount).toBe(0);
  });
});
