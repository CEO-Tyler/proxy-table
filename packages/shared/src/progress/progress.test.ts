import { beforeEach, describe, expect, it } from 'vitest';
import { CHESTS } from './catalog.js';
import { BOARD_SIZE, TEMPLATES, advance, deal, fits, templateOf, textOf, type Challenge, type DeckProfile } from './challenges.js';
import { costOf, dividerStep, dividers } from './levels.js';
import { applyAction, freshProfile, normalizeProfile, type Profile, type ProfileAction } from './profile.js';
import { REFRESH_WINDOW_MS, draft, finishGame, grantXp, hasStoreKey, refreshChallenge, refreshesLeft, setDeck } from './state.js';
import { baseXpFor, noStats, rollsFor, scoreOf, type MatchStats } from './stats.js';

const DECK: DeckProfile = { name: 'Test', cards: ['Llanowar Elves', 'Shock'], colors: ['R', 'G'], types: { creature: 20, instant: 6 } };
const huge = (): MatchStats => Object.assign(noStats(), { draws: 999, hits: 999, damage: 999, exiled: 999, graveyard: 999, recurred: 999, spells: 999, lands: 999 });
const seeded = (seed = 7) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

let p: Profile;
beforeEach(() => {
  p = freshProfile();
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
    expect(hasStoreKey(p)).toBe(false);
    const receipt = finishGame(p, noStats(), { won: false }, seeded());
    expect(p.level).toBe(1);
    expect(hasStoreKey(p)).toBe(true);
    expect(receipt.levels[0]).toMatchObject({ level: 1, storeKey: true, chest: 'chest-universal-rare' });
    expect(receipt.totalXp).toBe(50);
    expect(p.rolls).toBe(1);
  });

  it('offers three different chests on every even level', () => {
    grantXp(p, 50 + 100 + 200 + 300, seeded());
    expect(p.level).toBe(4);
    expect(p.drafts).toHaveLength(2);
    const random = seeded(3);
    for (let i = 0; i < 300; i++) {
      const three = draft(random);
      expect(new Set(three).size).toBe(3);
      expect(three.every((id) => CHESTS.some((c) => c.id === id && c.theme !== 'universal'))).toBe(true);
    }
  });

  it('multiplies XP by the win streak and drops it on a loss', () => {
    const random = seeded();
    expect(finishGame(p, noStats(), { won: true }, random).matchXp).toBe(50);
    expect(finishGame(p, noStats(), { won: true }, random).matchXp).toBe(100);
    expect(finishGame(p, noStats(), { won: true }, random).matchXp).toBe(150);
    expect(finishGame(p, noStats(), { won: false }, random).multiplier).toBe(1);
    expect(p.streak).toBe(0);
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
    setDeck(p, DECK, seeded());
    expect(p.board).toHaveLength(0);
    grantXp(p, 150, seeded());
    expect(p.board).toHaveLength(BOARD_SIZE);
    const stats = Object.assign(noStats(), { damage: 9999, hits: 9999, draws: 9999, spells: 9999, lands: 9999, turns: 1 });
    const before = p.board.map((c) => c.key);
    const receipt = finishGame(p, stats, { won: true }, seeded(5));
    const after = p.board;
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
    grantXp(p, 150, seeded());
    const swap = (at: number) => refreshChallenge(p, p.board[0]!.key, at, seeded(9));
    expect([swap(1000), swap(2000), swap(3000), swap(4000)]).toEqual([true, true, true, false]);
    expect(refreshesLeft(p, 5000).left).toBe(0);
    expect(refreshesLeft(p, 1000 + REFRESH_WINDOW_MS).left).toBe(3);
  });
});

describe('what a player may ask', () => {
  const act = (action: ProfileAction) => applyAction(p, action, 1000, seeded());

  it('opens only a chest that is held, once', () => {
    const chest = 'chest-universal-rare';
    expect(act({ k: 'openChest', chest }).ok).toBe(false);
    p.chests.push(chest);
    const result = act({ k: 'openChest', chest });
    expect(result.pull?.duplicate).toBe(false);
    expect(p.owned).toEqual([result.pull!.item]);
    expect(p.chests).toEqual([]);
    expect(act({ k: 'openChest', chest }).ok).toBe(false);
  });

  it('refuses what cannot be paid for or worn', () => {
    expect(act({ k: 'buy', item: 'no-such-thing' }).ok).toBe(false);
    expect(act({ k: 'equip', item: 'no-such-thing' }).ok).toBe(false);
    expect(act({ k: 'refresh', key: 'none' }).ok).toBe(false);
    expect(act({ k: 'pickDraft', index: 0, chest: 'chest-magic-rare' }).ok).toBe(false);
    expect(p).toEqual(freshProfile());
  });
});

describe('a stored profile', () => {
  it('is read back as it was', () => {
    grantXp(p, 1000, seeded());
    p.rolls = 42;
    expect(normalizeProfile(JSON.parse(JSON.stringify(p)))).toEqual(p);
  });

  it('repairs only what a hand edit broke', () => {
    const bad = normalizeProfile({ level: 4, rolls: 'lots', chests: ['chest-magic-rare', 'junk'], board: [{ key: 'a', template: 'gone', progress: 1 }], owned: 7 });
    expect(bad).toMatchObject({ level: 4, rolls: 0, chests: ['chest-magic-rare'], board: [], owned: [] });
    expect(normalizeProfile(null)).toEqual(freshProfile());
  });
});
