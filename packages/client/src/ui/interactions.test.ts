// Pure parts of what the player can do to cards: transform, double-click, setting a mana source,
// and the library look filter.
import type { Card, CardRef, CardView, PlayerView } from '@proxytable/shared';
import { DEFAULT_SETTINGS } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import type { IndexCard } from '../data/cardIndex.js';
import { unknownSources } from './castable.js';
import { Overrides } from './overrides.js';
import { doubleClickTarget, flipTarget, isNewLook, lookQuery, transformChoice } from './viewModel.js';

function card(name: string, typeLine: string, extra: Partial<Card> = {}): IndexCard {
  return {
    name,
    text: '',
    typeLine,
    mainType: /\bland\b/i.test(typeLine) ? 'Land' : 'Creature',
    manaCost: '',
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

const CARDS = [
  card('Day Wolf', 'Creature — Wolf', { layout: 'transform', related: [{ name: 'Night Wolf', attach: 'transform' }] }),
  card('Night Wolf', 'Creature — Wolf', { layout: 'transform', side: 'back', related: [{ name: 'Day Wolf', attach: 'transform' }] }),
  card('Whole Thing', 'Creature', { printings: [{ set: 'TST', num: '9' }] }),
  card('Half', 'Creature', { layout: 'meld', related: [{ name: 'Whole Thing', attach: 'transform' }] }),
  card('Plains', 'Basic Land — Plains'),
  card('Maker', 'Creature', { related: [{ name: 'Spirit' }] }),
];
const BY_NAME = new Map(CARDS.map((c) => [c.name, c]));
const index = { byName: BY_NAME, findCard: (ref: CardRef) => BY_NAME.get(ref.name) };

let nextId = 1;
function cv(name: string, opts: Partial<CardView> = {}): CardView {
  return { iid: `c${nextId++}`, ref: { name, set: 'TST', num: '1' }, owner: 0, tapped: false, faceDown: false, counters: {}, token: false, commander: false, ...opts };
}

function view(battlefield: CardView[]): PlayerView {
  return {
    seat: 0,
    started: true,
    turn: { activeSeat: 0, phase: 'Main1', number: 1 },
    players: [
      {
        seat: 0,
        name: 'P0',
        connected: true,
        life: 40,
        counters: {},
        handCount: 0,
        libraryCount: 30,
        zones: { battlefield, graveyard: [], exile: [], command: [] },
        hasDeck: true,
        mulligans: 0,
        owedBottom: 0,
      },
    ],
    hand: [],
    looking: [],
    revealed: [],
    log: [],
    settings: DEFAULT_SETTINGS,
  };
}

describe('transformChoice', () => {
  it('offers the other face, with the same printing when that face has it', () => {
    expect(transformChoice(cv('Day Wolf'), index)).toEqual({ ref: { name: 'Night Wolf', set: 'TST', num: '1' } });
    expect(transformChoice(cv('Half'), index)).toEqual({ ref: { name: 'Whole Thing', set: '', num: '' } });
  });

  it('goes back once transformed, whatever the shown face links to', () => {
    expect(transformChoice(cv('Night Wolf', { transformed: true }), index)).toEqual({ ref: null });
    expect(transformChoice(cv('Whole Thing', { transformed: true }), index)).toEqual({ ref: null });
    expect(transformChoice(cv('Not In Index', { transformed: true }), index)).toEqual({ ref: null });
  });

  it('follows a link that only the other face has, as on some meld fronts', () => {
    // "Night Watch" links to the front; the front links to nothing.
    const front = { ...BY_NAME.get('Plains')!, name: 'Warlord 1', printings: [] };
    const back = { ...front, name: 'Warlord 2', related: [{ name: 'Warlord 1', attach: 'transform' as const }] };
    const byName = new Map([front, back].map((c) => [c.name, c]));
    const oneWay = { byName, findCard: (ref: CardRef) => byName.get(ref.name) };
    expect(transformChoice(cv('Warlord 1'), oneWay)).toEqual({ ref: { name: 'Warlord 2', set: '', num: '' } });
    expect(flipTarget(front, byName)).toBe('Warlord 2');
  });

  it('does not guess when several cards point at one', () => {
    const result = { ...BY_NAME.get('Plains')!, name: 'Team' };
    const half = (name: string) => ({ ...result, name, related: [{ name: 'Team', attach: 'transform' as const }] });
    const byName = new Map([result, half('Left'), half('Right')].map((c) => [c.name, c]));
    expect(flipTarget(result, byName)).toBeNull();
    expect(transformChoice(cv('Team'), { byName, findCard: (ref: CardRef) => byName.get(ref.name) })).toBeUndefined();
  });

  it('is nothing for a card without another face', () => {
    for (const c of [cv('Plains'), cv('Maker'), cv('Not In Index'), cv('Day Wolf', { ref: null })]) {
      expect(transformChoice(c, index)).toBeUndefined();
    }
  });
});

describe('doubleClickTarget', () => {
  it('never moves the top card of a graveyard or exile pile: a pile only opens', () => {
    expect(doubleClickTarget('pile', 'graveyard', true)).toBeNull();
    expect(doubleClickTarget('pile', 'exile', true)).toBeNull();
  });

  it('plays a card from the hand, a viewer or the command pile, and takes a looked-at card', () => {
    expect(doubleClickTarget('main', 'hand', true)).toBe('battlefield');
    expect(doubleClickTarget('viewer', 'graveyard', true)).toBe('battlefield');
    expect(doubleClickTarget('main', 'command', true)).toBe('battlefield');
    expect(doubleClickTarget('look', 'library', true)).toBe('hand');
  });

  it('does nothing on the battlefield or to another player card', () => {
    expect(doubleClickTarget('main', 'battlefield', true)).toBeNull();
    expect(doubleClickTarget('viewer', 'graveyard', false)).toBeNull();
  });
});

describe('sources being set', () => {
  const none = new Overrides(null);

  it('lists a source the parser reads, only while it is being set, with what it reads', () => {
    const v = view([cv('Plains'), cv('Plains')]);
    expect(unknownSources(v, index, none)).toEqual([]);
    expect(unknownSources(v, index, none, 'Plains')).toEqual([{ name: 'Plains', count: 2, missing: false, reads: { kind: 'known', choices: [['W']] } }]);
  });

  it('lists the card being set even when it is face-down, and nothing that is not there', () => {
    const v = view([cv('Maker', { faceDown: true })]);
    expect(unknownSources(v, index, none, 'Maker').map((s) => s.name)).toEqual(['Maker']);
    expect(unknownSources(v, index, none, 'Plains')).toEqual([]);
  });

  it('keeps a card with an override listed after it is set', () => {
    const overrides = new Overrides(null, { Plains: { kind: 'none' } });
    expect(unknownSources(view([cv('Plains')]), index, overrides)).toEqual([{ name: 'Plains', count: 1, missing: false, override: { kind: 'none' } }]);
  });
});

describe('library look filter', () => {
  it('starts again for a new look, not when cards leave the current one', () => {
    expect(isNewLook([], ['a', 'b'])).toBe(true);
    expect(isNewLook(['a', 'b'], ['b'])).toBe(false);
    expect(isNewLook(['a', 'b'], ['a', 'b'])).toBe(false);
    expect(isNewLook(['a', 'b'], ['c', 'd'])).toBe(true);
  });

  it('never applies a filter that is not on screen', () => {
    expect(lookQuery(true, ' Plains ')).toBe('plains');
    expect(lookQuery(false, 'plains')).toBe('');
  });
});
