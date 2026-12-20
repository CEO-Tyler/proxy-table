// Castable highlights: the cases that were wrong before (no mana cost, below 0 life, a source with an
// ability the parser cannot read). Invented cards only.
import type { Card, CardRef, CardView, PlayerSummary, PlayerView } from '@proxytable/shared';
import { DEFAULT_SETTINGS } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import type { IndexCard } from '../data/cardIndex.js';
import { analyzeCasts, castableMap, manaSummary, unknownSources } from './castable.js';
import { Overrides } from './overrides.js';

function card(name: string, typeLine: string, manaCost = '', text = '', extra: Partial<Card> = {}): IndexCard {
  const isLand = /\bland\b/i.test(typeLine) && !/creature|artifact/i.test(typeLine);
  return {
    name,
    text,
    typeLine,
    mainType: isLand ? 'Land' : (typeLine.split('—')[0] ?? '').trim().split(' ').pop() ?? '',
    manaCost,
    cmc: 0,
    colors: [],
    colorIdentity: [],
    layout: 'normal',
    side: 'front',
    isToken: false,
    related: [],
    printings: [{ set: 'TST', num: '1' }],
    isCustom: false,
    ...extra,
  };
}

const CARDS: IndexCard[] = [
  card('Plains', 'Basic Land — Plains'),
  card('Gate Of Two Uses', 'Land', '', '{T}: Add {C}.\n{W/U}, {T}: Add {W}{W}, {U}{U}, or {W}{U}.'),
  card('Costless Idol', 'Artifact', ''),
  card('Free Gem', 'Artifact', '{0}'),
  card('Odd Land', 'Land', '', '{T}: Add {C}.'),
  card('Two White', 'Sorcery', '{W}{W}'),
  card('One Mana', 'Sorcery', '{1}'),
  card('Mystery Land', 'Land', '', 'Whenever a spell is cast, add {G}.'),
  card('Pay Life', 'Creature — Imp', '{B/P}{B/P}'),
  card('X Spell', 'Sorcery', '{X}{R}'),
  card('Red Land', 'Basic Land — Mountain'),
  card('Adventure Half', 'Instant', '{1}{R} // '),
];
const BY_NAME = new Map(CARDS.map((c) => [c.name, c]));
const index = { findCard: (ref: CardRef) => BY_NAME.get(ref.name) };

let nextId = 1;
function cv(name: string, opts: Partial<CardView> = {}): CardView {
  return { iid: `c${nextId++}`, ref: { name, set: 'TST', num: '1' }, owner: 0, tapped: false, faceDown: false, counters: {}, token: false, commander: false, ...opts };
}

function view(hand: CardView[], battlefield: CardView[], life = 40): PlayerView {
  const me: PlayerSummary = {
    seat: 0,
    name: 'P0',
    connected: true,
    life,
    counters: {},
    handCount: 0,
    libraryCount: 30,
    zones: { battlefield, graveyard: [], exile: [], command: [] },
    hasDeck: true,
    mulligans: 0,
    owedBottom: 0,
  };
  return { seat: 0, started: true, turn: { activeSeat: 0, phase: 'Main1', number: 3 }, players: [me], hand, looking: [], revealed: [], log: [], settings: DEFAULT_SETTINGS };
}

const none = new Overrides(null);
const statusOf = (hand: CardView, battlefield: CardView[], life = 40) => castableMap(view([hand], battlefield, life), index, none).get(hand.iid)?.status;

describe('a non-land with no mana cost', () => {
  it('is check (yellow), not castable', () => {
    const idol = cv('Costless Idol');
    const info = analyzeCasts(view([idol], [cv('Plains')]), index, none).get(idol.iid);
    expect(info?.verdict).toEqual({ status: 'check' });
    expect(info?.reason).toMatch(/no mana cost/);
    expect(statusOf(cv('Costless Idol'), [])).toBe('check');
  });

  it('is still castable when the cost is written {0}', () => {
    expect(statusOf(cv('Free Gem'), [])).toBe('castable');
  });

  it('is judged by the half that has a cost', () => {
    expect(statusOf(cv('Adventure Half'), [])).toBe('check');
  });

  it('is not given a verdict at all when it is a land', () => {
    const land = cv('Odd Land');
    expect(castableMap(view([land], []), index, none).has(land.iid)).toBe(false);
  });
});

describe('life below zero', () => {
  it('does not turn every card yellow', () => {
    for (const life of [0, -3]) {
      expect(statusOf(cv('Two White'), [cv('Plains')], life), `life ${life}`).toBe('short-mana');
      expect(statusOf(cv('One Mana'), [cv('Plains')], life), `life ${life}`).toBe('castable');
      expect(statusOf(cv('Pay Life'), [], life), `life ${life}`).toBe('short-mana');
    }
  });
});

describe('a source with a second ability the parser cannot read', () => {
  it('is yellow with a reason when the known mana is not enough', () => {
    const spell = cv('Two White');
    const info = analyzeCasts(view([spell], [cv('Gate Of Two Uses'), cv('Plains')]), index, none).get(spell.iid);
    expect(info?.verdict).toEqual({ status: 'check' });
    expect(info?.reason).toMatch(/unknown source/);
  });

  it('is castable when the known mana is enough', () => {
    expect(statusOf(cv('One Mana'), [cv('Gate Of Two Uses')])).toBe('castable');
  });

  it('is listed so the player can say what it taps for, and counted as unknown in the summary', () => {
    const v = view([], [cv('Gate Of Two Uses'), cv('Plains')]);
    const listed = unknownSources(v, index, none);
    expect(listed.map((s) => s.name)).toEqual(['Gate Of Two Uses']);
    expect(listed[0]?.reads).toMatchObject({ kind: 'known' });
    expect(manaSummary(v, index, none)).toMatchObject({ sources: 2, unknown: 1 });
  });

  it('is plain red again once the player sets what it taps for', async () => {
    const overrides = new Overrides(null);
    await overrides.set('Gate Of Two Uses', { kind: 'known', choices: [['C']] });
    const spell = cv('Two White');
    expect(castableMap(view([spell], [cv('Gate Of Two Uses'), cv('Plains')]), index, overrides).get(spell.iid)?.status).toBe('short-colors');
  });
});

describe('X spells', () => {
  it('says "up to" when every source is read, and "at least" when one is not', () => {
    const spell = cv('X Spell');
    const sure = analyzeCasts(view([spell], [cv('Red Land'), cv('Red Land'), cv('Red Land')]), index, none).get(spell.iid);
    expect(sure?.reason).toBe('castable, X up to 2');
    const unsure = analyzeCasts(view([spell], [cv('Red Land'), cv('Red Land'), cv('Red Land'), cv('Mystery Land')]), index, none).get(spell.iid);
    expect(unsure?.reason).toBe('castable, X of at least 2');
  });
});
