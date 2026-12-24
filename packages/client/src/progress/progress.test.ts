import { beforeEach, describe, expect, it } from 'vitest';
import { coins, resetWallet } from '../store/wallet.js';
import { CHESTS } from '../store/chests/types.js';
import { MatchTracker } from './tracker.js';
import { BOARD_SIZE, TEMPLATES, advance, deal, fits, templateOf, textOf, type Challenge, type DeckProfile } from './challenges.js';
import { costOf, dividerStep, dividers } from './levels.js';
import { REFRESH_WINDOW_MS, draft, type Receipt, finishGame, grantXp, hasStoreKey, progress, refreshChallenge, refreshesLeft, resetProgress, setDeck } from './state.js';
import { baseXpFor, noStats, rollsFor, scoreOf, type MatchStats } from './stats.js';

const DECK: DeckProfile = { name: 'Test', cards: ['Llanowar Elves', 'Shock'], colors: ['R', 'G'], types: { creature: 20, instant: 6 } };
const huge = (): MatchStats => Object.assign(noStats(), { draws: 999, hits: 999, damage: 999, exiled: 999, graveyard: 999, recurred: 999, spells: 999, lands: 999 });
const seeded = (seed = 7) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

beforeEach(() => {
  resetProgress();
  resetWallet();
});

describe('payouts', () => {
  it('pays winners 100 and losers 1 to 99, never 100', () => {
    expect(rollsFor(true, noStats())).toBe(100);
    expect(rollsFor(false, noStats())).toBe(1);
    expect(rollsFor(false, huge())).toBe(99);
    expect(scoreOf(huge())).toBe(98);
  });

  it('gives 50 XP for a win and 10 to 49 for a loss', () => {
    expect(baseXpFor(true, noStats())).toBe(50);
    expect(baseXpFor(false, noStats())).toBe(10);
    expect(baseXpFor(false, huge())).toBe(49);
  });
});

describe('levels', () => {
  it('costs 100 for level 2, 200 for level 3 and so on', () => {
    expect([1, 2, 3, 4].map(costOf)).toEqual([50, 100, 200, 300]);
  });

  it('keeps the dividers from cluttering the bar', () => {
    expect([dividerStep(100), dividerStep(2000), dividerStep(8000)]).toEqual([50, 100, 1000]);
    for (let level = 1; level < 200; level++) expect(dividers(costOf(level)).length).toBeLessThanOrEqual(30);
  });

  it('takes the first game to level 1 whether won or lost, with the key and a rare chest', () => {
    expect(hasStoreKey()).toBe(false);
    const receipt = finishGame(noStats(), { won: false }, seeded());
    expect(progress().level).toBe(1);
    expect(hasStoreKey()).toBe(true);
    expect(receipt.levels[0]).toMatchObject({ level: 1, storeKey: true, chest: 'chest-universal-rare' });
    expect(receipt.totalXp).toBe(50);
    expect(coins()).toBe(1);
  });

  it('offers three different chests on every even level', () => {
    grantXp(50 + 100 + 200 + 300, seeded());
    expect(progress().level).toBe(4);
    expect(progress().drafts).toHaveLength(2);
    const random = seeded(3);
    for (let i = 0; i < 300; i++) {
      const three = draft(random);
      expect(new Set(three).size).toBe(3);
      expect(three.every((id) => CHESTS.some((c) => c.id === id && c.theme !== 'universal'))).toBe(true);
    }
  });

  it('multiplies XP by the win streak and drops it on a loss', () => {
    const random = seeded();
    expect(finishGame(noStats(), { won: true }, random).matchXp).toBe(50);
    expect(finishGame(noStats(), { won: true }, random).matchXp).toBe(100);
    expect(finishGame(noStats(), { won: true }, random).matchXp).toBe(150);
    expect(finishGame(noStats(), { won: false }, random).multiplier).toBe(1);
    expect(progress().streak).toBe(0);
  });
});

describe('challenges', () => {
  it('has over eleven thousand, worth up to 5,000 XP, each with words', () => {
    expect(TEMPLATES.length).toBeGreaterThanOrEqual(11_353);
    expect(BOARD_SIZE).toBe(3);
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    expect(Math.max(...TEMPLATES.map((t) => t.xp))).toBe(5000);
    expect(Math.min(...TEMPLATES.map((t) => t.xp))).toBeGreaterThanOrEqual(50);
    for (const t of TEMPLATES) expect(textOf({ key: '', template: t.id, card: 'X', progress: 0 })).not.toMatch(/undefined|Unknown/);
  });

  it('deals only what the deck can do', () => {
    const random = seeded(11);
    for (let i = 0; i < 500; i++) {
      const c = deal(i % BOARD_SIZE, [], DECK, random);
      expect(fits(templateOf(c)!, DECK)).toBe(true);
      expect([templateOf(c)!.metric, templateOf(c)!.also?.metric]).not.toContain('mana-U');
    }
  });

  it('opens at level 2 and refills as soon as one is done', () => {
    setDeck(DECK, seeded());
    expect(progress().board).toHaveLength(0);
    grantXp(150, seeded());
    expect(progress().board).toHaveLength(BOARD_SIZE);
    const stats = Object.assign(noStats(), { damage: 9999, hits: 9999, draws: 9999, spells: 9999, lands: 9999, turns: 1 });
    const before = progress().board.map((c) => c.key);
    const receipt = finishGame(stats, { won: true }, seeded(5));
    const after = progress().board;
    expect(after).toHaveLength(BOARD_SIZE);
    expect(after.filter((c) => !before.includes(c.key))).toHaveLength(receipt.challenges.length);
  });

  it('adds up over games, or keeps the best single game', () => {
    const total: Challenge = { key: 'a', template: TEMPLATES.find((t) => t.metric === 'damage' && t.shape === 'total' && t.target > 40)!.id, progress: 0 };
    const stats = Object.assign(noStats(), { damage: 15 });
    expect(advance(advance(total, stats, false).challenge, stats, false).challenge.progress).toBe(30);
    const single: Challenge = { key: 'b', template: TEMPLATES.find((t) => t.metric === 'damage' && t.shape === 'single' && t.target > 30)!.id, progress: 0 };
    expect(advance(advance(single, stats, false).challenge, stats, false).challenge.progress).toBe(15);
  });

  it('wants both halves of a two-part challenge in the same game', () => {
    const t = TEMPLATES.find((x) => x.also?.metric === 'draws' && x.metric === 'damage' && x.shape === 'single')!;
    const c: Challenge = { key: 'p', template: t.id, progress: 0 };
    const half = advance(c, Object.assign(noStats(), { damage: 999 }), false);
    expect(half.done).toBe(false);
    expect(advance(half.challenge, Object.assign(noStats(), { draws: 999 }), false).done).toBe(false);
    expect(advance(c, Object.assign(noStats(), { damage: 999, draws: 999 }), false).done).toBe(true);
  });

  it('has three refreshes per twelve hours', () => {
    grantXp(150, seeded());
    const swap = (at: number) => refreshChallenge(progress().board[0]!.key, at, seeded(9));
    expect([swap(1000), swap(2000), swap(3000), swap(4000)]).toEqual([true, true, true, false]);
    expect(refreshesLeft(5000).left).toBe(0);
    expect(refreshesLeft(1000 + REFRESH_WINDOW_MS).left).toBe(3);
  });
});

describe('counting a match', () => {
  const view = (over: object) => ({ viewer: 0, stage: 'playing', result: null, turn: { number: 2 }, players: [{}, {}], battlefield: [{ id: 'bear', controller: 0 }], stack: [], ...over }) as never;
  const zone = (cause: string) => ({ e: { k: 'zone', from: 'battlefield', to: 'exile', old: 'a', new: 'b', card: 'c', seat: 0, cause, lki: { name: 'Bear', types: ['creature'], controller: 0 } } }) as never;

  it('counts my damage, ignores cards swept out by leaving, and pays once', () => {
    const paid: Receipt[] = [];
    const tracker = new MatchTracker(() => 'ROOM', (r) => paid.push(r));
    tracker.view(view({}));
    tracker.events([{ e: { k: 'step', turn: 2 } } as never, { e: { k: 'damage', src: 'bear', to: { player: 1 }, n: 4 } } as never, zone('effect'), zone('left'), zone('left')]);
    const over = view({ result: { winners: [0], draw: false } });
    tracker.view(over);
    tracker.view(over);
    expect(paid).toHaveLength(1);
    expect(paid[0]!.factors.map((f) => f.count)).toEqual([0, 1, 4, 1, 0, 0, 0, 0]);
    expect(coins()).toBe(100);
  });
});
