// "Cannot sacrifice treasure token" (CR 111.10, 605): a Treasure has its mana ability however it
// came to be: made by a card's text, by the fix tool with a token of the card database, by the fix
// tool with typed values, or named in card text and found in the card database. Invented cards only.
import { describe, expect, it } from 'vitest';
import type { FixOp } from './actions.js';
import { chars } from './characteristics.js';
import { extendLibrary, legalActions, makeDef } from './index.js';
import type { TokenDef } from './state.js';
import { playTable, readings, written, type PlayTable } from './testing/play.js';
import { defInput } from './testing/scenario.js';
import { parseTypeLine } from './typeLine.js';

const windfall = written('Test Windfall', 'Sorcery', '{1}{R}', 'Create a Treasure token.');
const relic = written('Test Relic', 'Artifact', '{1}', '');

/** What the fix window sends for a token typed by hand: a name, a type line, nothing else. */
const typed = (name: string, typeLine: string, def: string | null = null): TokenDef => {
  const t = parseTypeLine(typeLine);
  return { def, values: { name, manaCost: [], colors: [], supertypes: t.supertypes, types: t.types, subtypes: t.subtypes, power: null, toughness: null, loyalty: null, abilities: [] } };
};
const make = (t: PlayTable, def: TokenDef, seat = 0): string => {
  const before = new Set(t.sc.state.zones.battlefield);
  t.d.act(seat, { t: 'fix', op: { op: 'token', def, controller: seat, n: 1, tapped: false } satisfies FixOp });
  return t.sc.state.zones.battlefield.find((id) => !before.has(id)) as string;
};
const texts = (t: PlayTable, id: string): string[] => chars(t.sc.state, t.sc.lib, id).abilities.map((a) => a.ir.span.text);
const manaOffers = (t: PlayTable, id: string): number =>
  legalActions(t.sc.state, t.sc.lib, 0).filter((h) => h.action.t === 'manaAbility' && h.action.obj === id).length;

/** Casts the one-mana Relic with an empty pool, paying as the pay prompt proposes. */
function payWithIt(t: PlayTable, id: string): void {
  t.d.act(0, { t: 'cast', obj: t.sc.id('Test Relic'), face: 'front' });
  const pay = t.sc.state.pending?.prompts[0];
  expect(pay?.body.k).toBe('pay');
  expect(pay?.body.k === 'pay' ? pay.body.plan?.taps.map((a) => a.source) : null).toStrictEqual([id]);
  t.settle();
  expect(t.sc.state.objects[id]).toBeUndefined();
  expect(t.sc.find('Test Relic').zone).toBe('battlefield');
}

describe('a Treasure token can be sacrificed for mana', () => {
  it('made by a card that says "create a Treasure token"', () => {
    expect(readings(windfall)).toStrictEqual(['understood']);
    const t = playTable({ hands: [[windfall, relic], []], pools: ['RR', ''] });
    t.cast(0, 'Test Windfall');
    const id = t.sc.id('Treasure');
    expect(manaOffers(t, id)).toBe(5);
    payWithIt(t, id);
  });

  it('made by the fix window from typed values', () => {
    const t = playTable({ hands: [[relic], []], pools: ['', ''] });
    const id = make(t, typed('Treasure', 'Token Artifact \u{2014} Treasure'));
    expect(texts(t, id)).toStrictEqual(['{T}, Sacrifice this artifact: Add one mana of any color.']);
    expect(manaOffers(t, id)).toBe(5);
    payWithIt(t, id);
  });

  it('made by the table\'s token menu from a card-database token the room was never sent', () => {
    // The menu names the player's own database entry; the room does not know that entry.
    const t = playTable({ hands: [[relic], []], pools: ['', ''] });
    const id = make(t, typed('Treasure Token', 'Token Artifact \u{2014} Treasure', '0/treasure token'));
    expect(manaOffers(t, id)).toBe(5);
    payWithIt(t, id);
  });

  it('made by the token menu from a card-database token the room knows: the entry\'s own abilities', () => {
    const entry = { ...written('Treasure Token', 'Token Artifact \u{2014} Treasure', '', '{T}, Sacrifice this token: Add one mana of any color.') };
    entry.card = { ...entry.card, isToken: true };
    expect(readings(entry)).toStrictEqual(['understood']);
    const t = playTable({ hands: [[relic], []], pools: ['', ''] });
    t.sc.lib = extendLibrary(t.sc.lib, [makeDef(defInput(0, entry))]);
    const id = make(t, typed('Treasure Token', 'Token Artifact \u{2014} Treasure', '0/treasure token'));
    expect(texts(t, id)).toStrictEqual(['{T}, Sacrifice this token: Add one mana of any color.']);
    expect(t.sc.state.objects[id]?.tokenDef?.def).toBe('0/treasure token');
    payWithIt(t, id);
  });

  it.each([
    ['Food', '{2}, {T}, Sacrifice this artifact: You gain 3 life.'],
    ['Clue', '{2}, Sacrifice this artifact: Draw a card.'],
    ['Blood', '{1}, {T}, Discard a card, Sacrifice this artifact: Draw a card.'],
    ['Gold', 'Sacrifice this artifact: Add one mana of any color.'],
    ['Map', '{1}, {T}, Sacrifice this artifact: Target creature you control explores. Activate only as a sorcery.'],
  ])('a typed %s token has its ability too (CR 111.10)', (name, text) => {
    const t = playTable({});
    expect(texts(t, make(t, typed(name, 'Artifact \u{2014} ' + name)))).toStrictEqual([text]);
    expect(texts(t, make(t, typed(name + ' Token', 'Token Artifact \u{2014} ' + name)))).toStrictEqual([text]);
  });

  it('a Map whose entry text the reader could not read gets the rules\' own ability instead', () => {
    const t = playTable({});
    const map = typed('Map Token', 'Token Artifact \u{2014} Map');
    map.values.abilities = written('Map Token', 'Token Artifact \u{2014} Map', '', 'Sacrifice this token: It explores somewhere nobody has explored before, twice over.').extra;
    expect(map.values.abilities.map((a) => a.conf)).not.toContain('understood');
    expect(texts(t, make(t, map))).toStrictEqual(['{1}, {T}, Sacrifice this artifact: Target creature you control explores. Activate only as a sorcery.']);
  });

  it('typed values that say what the token does are left alone, and so is a Treasure that is not an artifact', () => {
    const t = playTable({});
    const own = typed('Treasure', 'Artifact \u{2014} Treasure');
    own.values.abilities = written('X', 'Artifact', '', '{T}: Add {C}.').extra;
    expect(texts(t, make(t, own))).toStrictEqual(['{T}: Add {C}.']);
    expect(texts(t, make(t, typed('Treasure', 'Enchantment \u{2014} Treasure')))).toStrictEqual([]);
  });
});

describe('a token named in card text that the card database has, with abilities of its own', () => {
  const coin = (name: string): ReturnType<typeof written> => {
    const c = written(name, 'Token Artifact \u{2014} Coin', '', '{T}, Sacrifice this artifact: Draw a card.');
    return { ...c, card: { ...c.card, isToken: true } };
  };
  const minter = (related: string[]): ReturnType<typeof written> => {
    const c = written('Test Minter', 'Sorcery', '{1}', 'Create a Lucky Coin token.');
    return { ...c, card: { ...c.card, related } };
  };

  it.each([['Lucky Coin'], ['Lucky Coin Token']])('the entry %j gives the token its abilities', (entryName) => {
    const card = minter([entryName]);
    expect(readings(card)).toStrictEqual(['understood']);
    const t = playTable({ hands: [[card], []] });
    t.sc.lib = extendLibrary(t.sc.lib, [makeDef(defInput(0, coin(entryName)))]);
    t.cast(0, 'Test Minter');
    const made = t.sc.state.zones.battlefield.map((id) => t.sc.state.objects[id]!).find((o) => o.kind === 'token');
    expect(made?.tokenDef?.def).toBe('0/' + entryName.toLowerCase());
    expect(texts(t, made!.id)).toStrictEqual(['{T}, Sacrifice this artifact: Draw a card.']);
    expect(legalActions(t.sc.state, t.sc.lib, 0).some((h) => h.action.t === 'activate' && h.action.obj === made!.id)).toBe(true);
  });

  it('with no such entry the engine asks for the token to be made by hand', () => {
    const t = playTable({ hands: [[minter([])], []] });
    t.cast(0, 'Test Minter');
    expect(t.asked.map((p) => p.body.k)).toContain('resolveByHand');
  });
});
