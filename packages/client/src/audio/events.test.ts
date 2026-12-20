import { describe, expect, it } from 'vitest';
import type { CardView, PlayerSummary, PlayerView, Zone } from '@proxytable/shared';
import type { CardLookup } from '../ui/viewModel.js';
import { coalesce, diffEvents, newLogLines, typeSlot, type DiffContext } from './events.js';

const TYPES: Record<string, string> = {
  Bear: 'Creature — Bear',
  Golem: 'Artifact Creature — Golem',
  Bolt: 'Instant',
  Forest: 'Basic Land — Forest',
  Prism: 'Land',
};
const TEXT: Record<string, string> = { Forest: '({T}: Add {G}.)', Prism: '{T}: Add one mana of any color.' };
const index = {
  findCard: ({ name }: { name: string }) =>
    TYPES[name] ? { name, typeLine: TYPES[name], mainType: '', text: TEXT[name] ?? '', manaCost: '', colors: [], colorIdentity: [], related: [] } : undefined,
} as unknown as CardLookup;
const ctx = { index };

function card(iid: string, name: string, extra: Partial<CardView> = {}): CardView {
  return { iid, ref: { name, set: '', num: '' }, owner: 0, tapped: false, faceDown: false, counters: {}, token: false, commander: false, ...extra };
}

function player(seat: number, extra: Partial<PlayerSummary> = {}, zones: Partial<PlayerSummary['zones']> = {}): PlayerSummary {
  return {
    seat,
    name: seat === 0 ? 'Ann' : 'Bob',
    connected: true,
    life: 40,
    counters: {},
    handCount: 7,
    libraryCount: 50,
    zones: { battlefield: [], graveyard: [], exile: [], command: [], ...zones },
    hasDeck: true,
    mulligans: 0,
    owedBottom: 0,
    ...extra,
  };
}

function view(extra: Partial<PlayerView> = {}): PlayerView {
  return {
    seat: 0,
    started: true,
    turn: { activeSeat: 0, phase: 'Main1', number: 1 },
    players: [player(0), player(1)],
    hand: [],
    looking: [],
    revealed: [],
    log: [],
    settings: { startingLife: 40, autoUntap: true, autoDraw: true, skipFirstDraw: true },
    ...extra,
  };
}

const events = (prev: PlayerView, next: PlayerView, extra: Partial<DiffContext> = {}) => diffEvents(prev, next, { ...ctx, ...extra });
const board = (cards: CardView[], zones: Partial<PlayerSummary['zones']> = {}, extra: Partial<PlayerSummary> = {}) =>
  view({ players: [player(0, extra, { battlefield: cards, ...zones }), player(1)] });

describe('diffEvents', () => {
  it('is silent on the first render, in the lobby and with no change', () => {
    expect(diffEvents(null, board([card('1', 'Bear')]), ctx)).toEqual([]);
    expect(events(view({ started: false, turn: null }), view({ started: false, turn: null }))).toEqual([]);
    expect(events(view(), view())).toEqual([]);
  });

  it('tells your turn from any other turn passing', () => {
    const at = (activeSeat: number, number: number) => view({ turn: { activeSeat, phase: 'Main1', number } });
    expect(events(at(1, 2), at(0, 3))).toEqual(['yourTurn']);
    expect(events(at(0, 1), at(1, 2))).toEqual(['turnEnd']);
    expect(events(view({ started: false, turn: null }), at(0, 1))).toEqual(['yourTurn']);
  });

  it('reports your own life changes only', () => {
    const life = (mine: number, theirs: number) => view({ players: [player(0, { life: mine }), player(1, { life: theirs })] });
    expect(events(life(40, 40), life(37, 30))).toEqual(['damage']);
    expect(events(life(40, 40), life(42, 40))).toEqual(['lifeGain']);
    expect(events(life(40, 40), life(40, 30))).toEqual([]);
  });

  it('cues cards entering the battlefield by type', () => {
    for (const [name, slot] of [['Bear', 'creature'], ['Golem', 'creature'], ['Forest', 'land'], ['Mystery', 'card']] as const) {
      expect(events(board([]), board([card('1', name)]))).toEqual([slot]);
    }
    expect(events(board([]), board([card('1', 'Bear', { token: true })]))).toEqual(['counter']);
    expect(typeSlot(card('1', 'Bear', { faceDown: true }), index)).toBe('card');
  });

  it('cues an instant going from hand to graveyard, for either player', () => {
    const before = view({ hand: [card('1', 'Bolt')] });
    expect(events(before, board([], { graveyard: [card('1', 'Bolt')] }, { handCount: 6 }))).toEqual(['instant']);
    const theirs = view({ players: [player(0), player(1, { handCount: 6 }, { graveyard: [card('9', 'Bolt', { owner: 1 })] })] });
    expect(events(view(), theirs)).toEqual(['instant']);
  });

  it('tells destroyed, exiled and a vanished token', () => {
    const token = card('2', 'Bear', { token: true });
    const before = board([card('1', 'Bear'), token]);
    expect(events(before, board([token], { graveyard: [card('1', 'Bear')] }))).toEqual(['destroyed']);
    expect(events(before, board([token], { exile: [card('1', 'Bear')] }))).toEqual(['exiled']);
    expect(events(before, board([card('1', 'Bear')]))).toEqual(['destroyed']);
  });

  it('keeps a token sent to exile from sounding destroyed, and a token sent to a hand silent', () => {
    const token = card('2', 'Bear', { token: true });
    const before = board([token]);
    const after = board([]);
    const sentTo = (to: Zone) => events(before, after, { tokenMoves: new Map([['2', to]]) });
    expect(sentTo('exile')).toEqual(['exiled']);
    expect(sentTo('graveyard')).toEqual(['destroyed']);
    expect(sentTo('hand')).toEqual([]);
    expect(events(before, after)).toEqual(['destroyed']);
  });

  it('does not mistake turning a card face down for a play', () => {
    expect(events(board([card('1', 'Bear')]), board([card('2', 'Bear', { faceDown: true })]))).toEqual([]);
  });

  it('cues one mana color when a source is tapped, and neutral for a rainbow land', () => {
    const tap = (name: string) => events(board([card('1', name)]), board([card('1', name, { tapped: true })]));
    expect(tap('Forest')).toEqual(['tapG']);
    expect(tap('Prism')).toEqual(['tapC']);
    expect(tap('Bear')).toEqual([]);
    expect(events(board([card('1', 'Forest', { tapped: true })]), board([card('1', 'Forest')]))).toEqual([]);
  });

  it('cues draws, shuffles and counters', () => {
    expect(events(view(), view({ players: [player(0), player(1, { handCount: 8, libraryCount: 49 })] }))).toEqual(['draw']);
    expect(events(view({ log: ['x'] }), view({ log: ['x', 'Bob shuffles their library'] }))).toEqual(['shuffle']);
    expect(events(view(), view({ log: ['Ann: Bob shuffles their library'] }))).toEqual([]);
    expect(events(board([card('1', 'Bear')]), board([card('1', 'Bear', { counters: { '+1/+1': 1 } })]))).toEqual(['counter']);
    expect(events(view(), view({ players: [player(0, { counters: { poison: 1 } }), player(1)] }))).toEqual(['counter']);
  });

  it('is silent for an undo', () => {
    const undone = view({ log: ['Ann undoes their last action'], players: [player(0, { life: 30 }), player(1)] });
    expect(events(board([card('1', 'Bear')]), undone)).toEqual([]);
  });
});

describe('coalesce', () => {
  it('cuts a big change down to two sounds and mass taps to one', () => {
    const wipe = Array.from({ length: 30 }, () => 'destroyed' as const);
    expect(coalesce(wipe)).toEqual(['destroyed']);
    expect(coalesce([...wipe, 'creature', 'draw', 'damage', 'exiled'])).toEqual(['damage', 'destroyed']);
    expect(coalesce(['tapG', 'tapU', 'tapR', 'tapW', 'tapB'])).toEqual(['tapG']);
    expect(coalesce(['draw', 'yourTurn'])).toEqual(['yourTurn', 'draw']);
  });
});

describe('newLogLines', () => {
  it('follows a sliding window', () => {
    expect(newLogLines(['a', 'b'], ['a', 'b', 'b'])).toEqual(['b']);
    expect(newLogLines(['a', 'b', 'c'], ['b', 'c', 'd'])).toEqual(['d']);
    expect(newLogLines(['a'], ['a'])).toEqual([]);
    expect(newLogLines([], ['a'])).toEqual(['a']);
  });
});
