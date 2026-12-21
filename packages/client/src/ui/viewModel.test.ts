// Pure view-model parts of the table UI: row grouping, phases, flipping, double-click and the look filter.
import { describe, expect, it } from 'vitest';
import { cardView as cv, indexCard as card, lookup, makeView, playerSummary } from '../testing/tableKit.js';
import {
  doubleClickTarget, filterCards, flipRef, flipTarget, groupBattlefield, isChatLine, isNewLook, lookQuery, nextPhase, opponentsOf, tokenRefFor, transformChoice,
} from './viewModel.js';

const link = (name: string) => [{ name, attach: 'transform' as const }];
const wolves = { layout: 'transform' as const };
const index = lookup([
  card('Day Wolf', 'Creature — Wolf', '{G}', '', { ...wolves, related: link('Night Wolf') }),
  card('Night Wolf', 'Creature — Wolf', '', '', { ...wolves, side: 'back', related: link('Day Wolf') }),
  card('Whole Thing', 'Creature', '', '', { printings: [{ set: 'TST', num: '9' }] }),
  card('Half', 'Creature', '', '', { layout: 'meld', related: link('Whole Thing') }),
  card('Plains', 'Basic Land — Plains'),
  card('Island', 'Basic Land — Island'),
  card('Grizzly Recruit', 'Creature — Bear', '{1}{W}'),
  card('Maker', 'Creature', '', '', { related: [{ name: 'Spirit' }] }),
]);
/** A pair of cards where only `back` links to `front`, or several halves link to one result. */
const linked = (...cards: ReturnType<typeof card>[]) => lookup(cards);

describe('groupBattlefield', () => {
  it('puts lands in one row and everything else in another, keeping order', () => {
    const cards = [cv('Plains'), cv('Grizzly Recruit'), cv('Island'), cv('Not In Index'), cv('X', { ref: null, faceDown: true })];
    const rows = groupBattlefield(cards, index);
    expect(rows.lands.map((c) => c.ref?.name)).toEqual(['Plains', 'Island']);
    expect(rows.others.map((c) => c.ref?.name ?? null)).toEqual(['Grizzly Recruit', 'Not In Index', null]);
  });
});

describe('phases and players', () => {
  it('advances through the phases and stops at End', () => {
    expect([nextPhase('Untap'), nextPhase('Main2'), nextPhase('End')]).toEqual(['Upkeep', 'End', null]);
  });

  it('lists opponents in seat order after the viewer', () => {
    expect(opponentsOf(makeView({ seat: 2, players: 4 })).map((p) => p.seat)).toEqual([3, 0, 1]);
    expect(opponentsOf(makeView({ players: [playerSummary(0)] }))).toEqual([]);
  });
});

describe('transformChoice', () => {
  it('offers the other face, with the same printing when that face has it', () => {
    expect(transformChoice(cv('Day Wolf'), index)).toEqual({ ref: { name: 'Night Wolf', set: 'TST', num: '1' } });
    expect(transformChoice(cv('Half'), index)).toEqual({ ref: { name: 'Whole Thing', set: '', num: '' } });
  });

  it('goes back once transformed, whatever the shown face links to', () => {
    for (const name of ['Night Wolf', 'Whole Thing', 'Not In Index']) {
      expect(transformChoice(cv(name, { transformed: true }), index)).toEqual({ ref: null });
    }
  });

  it('follows a link that only the other face has, as on some meld fronts', () => {
    const front = card('Warlord 1', 'Creature');
    const byName = linked(front, card('Warlord 2', 'Creature', '', '', { related: link('Warlord 1') })).byName;
    expect(transformChoice(cv('Warlord 1'), { byName, findCard: (r) => byName.get(r.name) })).toEqual({ ref: { name: 'Warlord 2', set: 'TST', num: '1' } });
    expect(flipTarget(front, byName)).toBe('Warlord 2');
  });

  it('does not guess when several cards point at one', () => {
    const team = card('Team', 'Creature');
    const { byName, findCard } = linked(team, card('Left', 'Creature', '', '', { related: link('Team') }), card('Right', 'Creature', '', '', { related: link('Team') }));
    expect(flipTarget(team, byName)).toBeNull();
    expect(transformChoice(cv('Team'), { byName, findCard })).toBeUndefined();
  });

  it('is nothing for a card without another face', () => {
    for (const c of [cv('Plains'), cv('Maker'), cv('Not In Index'), cv('Day Wolf', { ref: null })]) {
      expect(transformChoice(c, index)).toBeUndefined();
    }
  });
});

describe('flipTarget, flipRef and tokenRefFor', () => {
  it('finds the other face of a transform or meld card', () => {
    expect(flipTarget(index.byName.get('Day Wolf')!)).toBe('Night Wolf');
    expect(flipTarget(index.byName.get('Half')!)).toBe('Whole Thing');
    expect(flipTarget(index.byName.get('Plains')!)).toBeNull();
  });

  const front = { name: 'Day Wolf', set: 'TST', num: '047' };
  const back = card('Night Wolf', 'Creature — Wolf', '', '', { side: 'back', printings: [{ set: 'OLD', num: '3' }, { set: 'tst', num: '47' }] });
  it('keeps the printing of the front when the other face has it, else asks by name alone', () => {
    expect(flipRef(front, back, 'Night Wolf')).toEqual({ name: 'Night Wolf', set: 'TST', num: '047' });
    const byName = { name: 'Night Wolf', set: '', num: '' };
    expect(flipRef({ ...front, num: '99' }, back, 'Night Wolf')).toEqual(byName);
    expect(flipRef(front, undefined, 'Night Wolf')).toEqual(byName);
  });

  it('makes a token ref from the first printing', () => {
    const token = card('Spirit', 'Token Creature — Spirit', '', '', { isToken: true, printings: [{ set: 'TMKM', num: '5' }] });
    expect(tokenRefFor(token)).toEqual({ name: 'Spirit', set: 'TMKM', num: '5' });
    expect(tokenRefFor(card('Bare', 'Token', '', '', { printings: [] }))).toEqual({ name: 'Bare', set: '', num: '' });
  });
});

describe('isChatLine', () => {
  it.each([
    ['Ana: good luck', true],
    ['Bo: life is short', true],
    ['Ana: life 40 -> 39', false],
    ['Ana: poison +1', false],
    ['Ana: cmdr:1 +3', false],
    ['Bo: +1/+1 -2 on Grizzly Recruit', false],
    ['Ana draws a card', false],
    ['Zed: hello', false],
  ])('%s is chat: %s', (line, chat) => {
    expect(isChatLine(line, ['Ana', 'Bo'])).toBe(chat);
  });
});

describe('doubleClickTarget', () => {
  it.each([
    ['a graveyard pile only opens', 'pile', 'graveyard', true, null],
    ['an exile pile only opens', 'pile', 'exile', true, null],
    ['plays from the hand', 'main', 'hand', true, 'battlefield'],
    ['plays from a viewer', 'viewer', 'graveyard', true, 'battlefield'],
    ['plays from the command pile', 'main', 'command', true, 'battlefield'],
    ['takes a looked-at card', 'look', 'library', true, 'hand'],
    ['does nothing on the battlefield', 'main', 'battlefield', true, null],
    ['does nothing to another player card', 'viewer', 'graveyard', false, null],
  ] as const)('%s', (_, where, zone, own, target) => {
    expect(doubleClickTarget(where, zone, own)).toBe(target);
  });
});

describe('library look filter', () => {
  it('starts again for a new look, not when cards leave the current one', () => {
    expect([isNewLook([], ['a', 'b']), isNewLook(['a', 'b'], ['b']), isNewLook(['a', 'b'], ['a', 'b']), isNewLook(['a', 'b'], ['c', 'd'])]).toEqual([true, false, false, true]);
  });

  it('never applies a filter that is not on screen', () => {
    expect([lookQuery(true, ' Plains '), lookQuery(false, 'plains')]).toEqual(['plains', '']);
  });
});

describe('filterCards (the viewers\' filter box)', () => {
  const pile = [cv('Plains'), cv('Grizzly Recruit'), cv('Island'), cv('Day Wolf'), cv('Unknown Thing'), cv('Hidden', { ref: null })];

  it('keeps every card for an empty filter, hidden ones too', () => {
    expect(filterCards(pile, index, '  ')).toHaveLength(6);
  });

  it('matches every typed word against the name and the type line, in any case and order', () => {
    expect(filterCards(pile, index, 'land').map((c) => c.ref?.name)).toEqual(['Plains', 'Island']);
    expect(filterCards(pile, index, 'BEAR grizzly').map((c) => c.ref?.name)).toEqual(['Grizzly Recruit']);
    expect(filterCards(pile, index, 'wolf creature').map((c) => c.ref?.name)).toEqual(['Day Wolf']);
    // A card missing from the database is found by its name; a hidden card never by a filter.
    expect(filterCards(pile, index, 'unknown').map((c) => c.ref?.name)).toEqual(['Unknown Thing']);
    expect(filterCards(pile, index, 'hidden')).toEqual([]);
  });
});
