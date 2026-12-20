// Pure view-model parts of the table UI: castable highlights, source overrides, row grouping.
import type { Card, CardRef, CardView, PlayerSummary, PlayerView, SourceProfile } from '@proxytable/shared';
import { DEFAULT_SETTINGS } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import type { IndexCard } from '../data/cardIndex.js';
import { createMemoryStore } from '../data/kvStore.js';
import { analyzeCasts, castableMap, manaSummary, splitCosts, unknownSources } from './castable.js';
import { isAssignable } from './dom.js';
import { Overrides, overrideFromPicks, describeProfile } from './overrides.js';
import { groupBattlefield, nextPhase, opponentsOf, flipRef, flipTarget, isChatLine, tokenRefFor } from './viewModel.js';

// ---- fixtures ----------------------------------------------------------------------------

function card(name: string, typeLine: string, manaCost = '', text = '', extra: Partial<Card> = {}): IndexCard {
  const mainType = /\bland\b/i.test(typeLine) && !/creature|artifact/i.test(typeLine) ? 'Land' : (typeLine.split('—')[0] ?? '').trim().split(' ').pop() ?? '';
  return {
    name,
    text,
    typeLine,
    mainType,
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
  card('Island', 'Basic Land — Island'),
  card('Odd Rock', 'Artifact', '{2}', 'If you control a Wizard, {T}: Add one mana of any color.'),
  card('Grizzly Recruit', 'Creature — Bear', '{1}{W}'),
  card('Blue Thing', 'Creature — Fish', '{U}'),
  card('Broken Cost', 'Sorcery', '{W}{Q}'),
  card('Fire // Ice', 'Instant', '{1}{R} // {1}{U}'),
  card('Expensive', 'Sorcery', '{5}{W}'),
  card('Mana Elf', 'Creature — Elf', '{G}', '{T}: Add {G}.'),
  card('Bear Commander', 'Legendary Creature — Bear', '{1}{W}'),
  card('Blade Mage', 'Creature — Human', '{W/P}'),
];
const BY_NAME = new Map(CARDS.map((c) => [c.name, c]));
const index = { findCard: (ref: CardRef) => BY_NAME.get(ref.name) };

let nextId = 1;
function cv(name: string, opts: Partial<CardView> = {}): CardView {
  return {
    iid: `c${nextId++}`,
    ref: { name, set: 'TST', num: '1' },
    owner: 0,
    tapped: false,
    faceDown: false,
    counters: {},
    token: false,
    commander: false,
    ...opts,
  };
}

function player(seat: number, battlefield: CardView[], command: CardView[] = [], life = 40): PlayerSummary {
  return {
    seat,
    name: `P${seat}`,
    connected: true,
    life,
    counters: {},
    handCount: 0,
    libraryCount: 30,
    zones: { battlefield, graveyard: [], exile: [], command },
    hasDeck: true,
    mulligans: 0,
    owedBottom: 0,
  };
}

function view(hand: CardView[], battlefield: CardView[], extra: { command?: CardView[]; others?: PlayerSummary[]; life?: number } = {}): PlayerView {
  return {
    seat: 0,
    started: true,
    turn: { activeSeat: 0, phase: 'Main1', number: 3 },
    players: [player(0, battlefield, extra.command ?? [], extra.life ?? 40), ...(extra.others ?? [])],
    hand,
    looking: [],
    revealed: [],
    log: [],
    settings: DEFAULT_SETTINGS,
  };
}

const none = new Overrides(null);

// ---- castableMap -------------------------------------------------------------------------

describe('castableMap', () => {
  it('two untapped Plains pay {1}{W}', () => {
    const bear = cv('Grizzly Recruit');
    const result = castableMap(view([bear], [cv('Plains'), cv('Plains')]), index, none);
    expect(result.get(bear.iid)?.status).toBe('castable');
  });

  it('tapping one Plains makes {1}{W} short of mana', () => {
    const bear = cv('Grizzly Recruit');
    const result = castableMap(view([bear], [cv('Plains', { tapped: true }), cv('Plains')]), index, none);
    expect(result.get(bear.iid)?.status).toBe('short-mana');
  });

  it('wrong colors are short-colors', () => {
    const fish = cv('Blue Thing');
    const result = castableMap(view([fish], [cv('Plains')]), index, none);
    expect(result.get(fish.iid)?.status).toBe('short-colors');
  });

  it('a cost that does not parse is check', () => {
    const broken = cv('Broken Cost');
    const result = castableMap(view([broken], [cv('Plains'), cv('Plains')]), index, none);
    expect(result.get(broken.iid)?.status).toBe('check');
  });

  it('a hand card missing from the index is check', () => {
    const ghost = cv('Not In Index');
    const result = castableMap(view([ghost], [cv('Plains')]), index, none);
    expect(result.get(ghost.iid)?.status).toBe('check');
  });

  it('an unknown source makes a shortfall check; a stored override makes it known', async () => {
    const big = cv('Expensive');
    const fish = cv('Blue Thing');
    const v = view([big, fish], [cv('Odd Rock')]);
    expect(castableMap(v, index, none).get(fish.iid)?.status).toBe('check');

    const overrides = new Overrides(createMemoryStore());
    await overrides.set('Odd Rock', { kind: 'known', choices: [['U']] });
    const result = castableMap(v, index, overrides);
    expect(result.get(fish.iid)?.status).toBe('castable');
    expect(result.get(big.iid)?.status).toBe('short-mana');
  });

  it('an override can replace a known profile too, and "none" ignores the source', async () => {
    const bear = cv('Grizzly Recruit');
    const overrides = new Overrides(null);
    await overrides.set('Plains', { kind: 'none' });
    const result = castableMap(view([bear], [cv('Plains'), cv('Plains')]), index, overrides);
    expect(result.get(bear.iid)?.status).toBe('short-mana');
  });

  it('a split card is castable when either half is', () => {
    const fireIce = cv('Fire // Ice');
    const result = castableMap(view([fireIce], [cv('Island'), cv('Island')]), index, none);
    expect(result.get(fireIce.iid)?.status).toBe('castable');
    const poor = castableMap(view([fireIce], [cv('Plains'), cv('Plains')]), index, none);
    expect(poor.get(fireIce.iid)?.status).toBe('short-colors');
  });

  it('adds commander tax to commanders in the command zone', () => {
    const cmdr = cv('Bear Commander', { commander: true, counters: { tax: 2 } });
    const two = castableMap(view([], [cv('Plains'), cv('Plains')], { command: [cmdr] }), index, none);
    expect(two.get(cmdr.iid)?.status).toBe('short-mana');
    const four = castableMap(view([], [cv('Plains'), cv('Plains'), cv('Plains'), cv('Plains')], { command: [cmdr] }), index, none);
    expect(four.get(cmdr.iid)?.status).toBe('castable');
  });

  it('lands get no verdict', () => {
    const land = cv('Plains');
    const result = castableMap(view([land], [cv('Plains')]), index, none);
    expect(result.has(land.iid)).toBe(false);
  });

  it('summoning-sick creatures still count as sources', () => {
    const elf = cv('Mana Elf');
    const result = castableMap(view([elf], [cv('Mana Elf')]), index, none);
    expect(result.get(elf.iid)?.status).toBe('castable');
  });

  it("ignores opponents' permanents and face-down permanents", () => {
    const fish = cv('Blue Thing');
    const opp = player(1, [cv('Island', { owner: 1 })]);
    const result = castableMap(view([fish], [cv('Island', { faceDown: true })], { others: [opp] }), index, none);
    expect(result.get(fish.iid)?.status).toBe('short-mana');
  });

  it('reports Phyrexian life in the reason', () => {
    const mage = cv('Blade Mage');
    const info = analyzeCasts(view([mage], []), index, none).get(mage.iid);
    expect(info?.verdict).toEqual({ status: 'castable', lifeCost: 2 });
    expect(info?.reason).toMatch(/2 life/);
  });

  it('explains missing colors and unknown sources', () => {
    const fish = cv('Blue Thing');
    expect(analyzeCasts(view([fish], [cv('Plains')]), index, none).get(fish.iid)?.reason).toMatch(/needs \{U\}/);
    expect(analyzeCasts(view([fish], [cv('Odd Rock')]), index, none).get(fish.iid)?.reason).toMatch(/1 unknown source/);
    const broken = cv('Broken Cost');
    expect(analyzeCasts(view([broken], []), index, none).get(broken.iid)?.reason).toMatch(/cost/i);
  });

  it('returns an empty map when the viewer has no seat in the view', () => {
    const v = view([cv('Blue Thing')], []);
    v.seat = 3;
    expect(castableMap(v, index, none).size).toBe(0);
  });
});

describe('splitCosts', () => {
  it('splits on " // " and keeps single costs whole', () => {
    expect(splitCosts('{1}{R} // {1}{U}')).toEqual(['{1}{R}', '{1}{U}']);
    expect(splitCosts('2W')).toEqual(['2W']);
    expect(splitCosts('')).toEqual(['']);
  });
});

describe('unknownSources and manaSummary', () => {
  it('lists own battlefield cards whose profile is unknown, once per name, tapped or not', () => {
    const v = view([], [cv('Odd Rock'), cv('Odd Rock', { tapped: true }), cv('Plains'), cv('Nowhere Card')]);
    const list = unknownSources(v, index, none);
    expect(list.map((s) => s.name)).toEqual(['Odd Rock', 'Nowhere Card']);
    expect(list[0]?.count).toBe(2);
  });

  it('marks overridden sources instead of hiding them', async () => {
    const overrides = new Overrides(null);
    await overrides.set('Odd Rock', { kind: 'known', choices: [['C', 'C']] });
    const list = unknownSources(view([], [cv('Odd Rock')]), index, overrides);
    expect(list[0]).toMatchObject({ name: 'Odd Rock', override: { kind: 'known', choices: [['C', 'C']] } });
  });

  it('summarizes untapped sources', () => {
    const v = view([], [cv('Plains'), cv('Plains'), cv('Island', { tapped: true }), cv('Odd Rock'), cv('Mana Elf')]);
    expect(manaSummary(v, index, none)).toEqual({ sources: 3, unknown: 1, colors: { W: 2, G: 1 } });
  });
});

// ---- Overrides ---------------------------------------------------------------------------

describe('Overrides', () => {
  it('persists to the store and loads back', async () => {
    const store = createMemoryStore();
    const a = await Overrides.load(store);
    await a.set('Odd Rock', { kind: 'known', choices: [['W'], ['U']] });
    const b = await Overrides.load(store);
    expect(b.get('Odd Rock')).toEqual({ kind: 'known', choices: [['W'], ['U']] });
    await b.set('Odd Rock', null);
    expect((await Overrides.load(store)).get('Odd Rock')).toBeUndefined();
  });

  it('exports and imports JSON, merging and skipping bad entries', async () => {
    const a = new Overrides(null);
    await a.set('Odd Rock', { kind: 'known', choices: [['G']] });
    await a.set('Dud', { kind: 'none' });
    const json = a.export();
    const b = new Overrides(null);
    await b.set('Other', { kind: 'known', choices: [['C']] });
    const count = await b.import(json);
    expect(count).toBe(2);
    expect(b.names().sort()).toEqual(['Dud', 'Odd Rock', 'Other']);

    const bad = JSON.stringify({ version: 1, overrides: { X: { kind: 'known', choices: [['Q']] }, Y: { kind: 'unknown' }, Z: { kind: 'known', choices: [['R']] } } });
    expect(await b.import(bad)).toBe(1);
    expect(b.get('X')).toBeUndefined();
    expect(b.get('Y')).toBeUndefined();
    await expect(b.import('not json')).rejects.toThrow();
  });

  it('notifies listeners on change', async () => {
    const o = new Overrides(null);
    let calls = 0;
    o.onChange(() => calls++);
    await o.set('A', { kind: 'none' });
    await o.import(o.export());
    expect(calls).toBe(2);
  });

  it('builds a profile from the panel picks and describes it', () => {
    expect(overrideFromPicks(['W', 'U'], 1)).toEqual({ kind: 'known', choices: [['W'], ['U']] });
    expect(overrideFromPicks(['C'], 2)).toEqual({ kind: 'known', choices: [['C', 'C']] });
    expect(overrideFromPicks('any', 1)).toEqual({ kind: 'known', choices: [['W'], ['U'], ['B'], ['R'], ['G']] });
    expect(overrideFromPicks([], 1)).toEqual({ kind: 'none' });
    const p: SourceProfile = { kind: 'known', choices: [['C', 'C']] };
    expect(describeProfile(p)).toBe('{C}{C}');
    expect(describeProfile({ kind: 'known', choices: [['W'], ['U']] })).toBe('{W} or {U}');
    expect(describeProfile(overrideFromPicks('any', 1))).toBe('any color');
    expect(describeProfile({ kind: 'none' })).toBe('no mana');
  });
});

// ---- view-model helpers --------------------------------------------------------------------

describe('groupBattlefield', () => {
  it('puts lands in one row and everything else in another, keeping order', () => {
    const cards = [cv('Plains'), cv('Grizzly Recruit'), cv('Island'), cv('Not In Index'), cv('X', { ref: null, faceDown: true })];
    const rows = groupBattlefield(cards, index);
    expect(rows.lands.map((c) => c.ref?.name)).toEqual(['Plains', 'Island']);
    expect(rows.others.map((c) => c.ref?.name ?? null)).toEqual(['Grizzly Recruit', 'Not In Index', null]);
  });
});

describe('nextPhase, opponentsOf, flipTarget, tokenRefFor', () => {
  it('advances through the phases and stops at End', () => {
    expect(nextPhase('Untap')).toBe('Upkeep');
    expect(nextPhase('Main2')).toBe('End');
    expect(nextPhase('End')).toBeNull();
  });

  it('lists opponents in seat order after the viewer', () => {
    const v = view([], [], { others: [player(1, []), player(2, []), player(3, [])] });
    v.seat = 2;
    v.players = [player(0, []), player(1, []), player(2, []), player(3, [])];
    expect(opponentsOf(v).map((p) => p.seat)).toEqual([3, 0, 1]);
  });

  it('finds the other face of a transform card', () => {
    const front = card('Day Wolf', 'Creature — Wolf', '{G}', '', { layout: 'transform', related: [{ name: 'Night Wolf', attach: 'transform' }] });
    expect(flipTarget(front)).toBe('Night Wolf');
    expect(flipTarget(card('Plain Bear', 'Creature — Bear'))).toBeNull();
    const meld = card('Half A', 'Creature', '', '', { layout: 'meld', related: [{ name: 'Whole', attach: 'transform' }] });
    expect(flipTarget(meld)).toBe('Whole');
  });

  it('makes a token ref from the first printing', () => {
    const token = card('Spirit', 'Token Creature — Spirit', '', '', { isToken: true, printings: [{ set: 'TMKM', num: '5' }] });
    expect(tokenRefFor(token)).toEqual({ name: 'Spirit', set: 'TMKM', num: '5' });
    expect(tokenRefFor(card('Bare', 'Token', '', '', { printings: [] }))).toEqual({ name: 'Bare', set: '', num: '' });
  });
});

describe('lands without a mana cost', () => {
  it('get no verdict even when their main type is not Land', () => {
    const extra = [card('Tree Dryad', 'Land Creature — Forest Dryad'), card('Gear Den', 'Artifact Land'), card('Study // Cave', 'Sorcery // Land', '{1}{W}', '', { mainType: 'Sorcery' })];
    const wider = { findCard: (ref: CardRef) => extra.find((c) => c.name === ref.name) ?? index.findCard(ref) };
    const hand = [cv('Tree Dryad'), cv('Gear Den'), cv('Study // Cave')];
    const result = castableMap(view(hand, []), wider, none);
    expect([...result.keys()]).toEqual([hand[2]?.iid]);
  });
});

describe('isAssignable', () => {
  it('tells settable DOM properties from read-only ones such as an input list', () => {
    class Base {
      get list(): null {
        return null;
      }
      set title(_: string) {}
      get title(): string {
        return '';
      }
    }
    class Input extends Base {
      value = '';
    }
    const el = new Input();
    expect(isAssignable(el, 'value')).toBe(true);
    expect(isAssignable(el, 'title')).toBe(true);
    expect(isAssignable(el, 'list')).toBe(false);
    expect(isAssignable(el, 'no-such-property')).toBe(false);
  });
});

describe('flipRef', () => {
  const front = { name: 'Day Wolf', set: 'TST', num: '047' };
  const back = card('Night Wolf', 'Creature — Wolf', '', '', { side: 'back', printings: [{ set: 'OLD', num: '3' }, { set: 'tst', num: '47' }] });

  it('keeps the printing of the front when the other face has it, so the art matches', () => {
    expect(flipRef(front, back, 'Night Wolf')).toEqual({ name: 'Night Wolf', set: 'TST', num: '047' });
  });

  it('asks by name alone when the other face has no such printing or is unknown', () => {
    expect(flipRef({ ...front, num: '99' }, back, 'Night Wolf')).toEqual({ name: 'Night Wolf', set: '', num: '' });
    expect(flipRef(front, undefined, 'Night Wolf')).toEqual({ name: 'Night Wolf', set: '', num: '' });
  });
});

describe('isChatLine', () => {
  const names = ['Ana', 'Bo'];
  it('is true for what a player typed', () => {
    expect(isChatLine('Ana: good luck', names)).toBe(true);
    expect(isChatLine('Bo: life is short', names)).toBe(true);
  });

  it('is false for life and counter notes and for other log lines', () => {
    expect(isChatLine('Ana: life 40 -> 39', names)).toBe(false);
    expect(isChatLine('Ana: poison +1', names)).toBe(false);
    expect(isChatLine('Ana: cmdr:1 +3', names)).toBe(false);
    expect(isChatLine('Bo: +1/+1 -2 on Grizzly Recruit', names)).toBe(false);
    expect(isChatLine('Ana draws a card', names)).toBe(false);
    expect(isChatLine('Zed: hello', names)).toBe(false);
  });
});
