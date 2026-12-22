// "It did create a token but it was made by the app and did not use the card art": a token an
// effect makes is named after the card-database entry that is the very same token, when the
// library has one, so that clients can show that entry's picture (tokenDefs.ts, view.ts).
// Invented cards and invented token entries only.
import { describe, expect, it } from 'vitest';
import { extendLibrary, makeDef, viewFor } from './index.js';
import type { ObjectView } from './contracts.js';
import { aimAt, playTable, readings, written, type PlayTable } from './testing/play.js';
import { creature, defInput, type CardSpec } from './testing/scenario.js';
import { sameAbilities, tokenBaseName, tokenEntryFor } from './tokenDefs.js';

/** A token entry of a card database. */
const entry = (name: string, typeLine: string, pt: string | undefined, colors: string[], text = ''): CardSpec => {
  const c = written(name, typeLine, '', text, pt === undefined ? {} : { pt });
  return { ...c, card: { ...c.card, isToken: true, colors } };
};
const linked = (card: CardSpec, ...related: string[]): CardSpec => ({ ...card, card: { ...card.card, related } });

const upheaval = written('Test Upheaval', 'Instant', '{2}{G}', 'Destroy target permanent. Its controller creates a 3/3 green Beast creature token.');
const relic = creature('Test Relic Bearer', '{1}', 1, 1);
const beast33 = entry('Beast Token', 'Token Creature \u{2014} Beast', '3/3', ['G']);
const beast44 = entry('Big Beast Token', 'Token Creature \u{2014} Beast', '4/4', ['G']);
const beastTrample = entry('Beast', 'Token Creature \u{2014} Beast', '3/3', ['G'], 'Trample');
const beastBlack = entry('Beast Token', 'Token Creature \u{2014} Beast', '3/3', ['B'], 'Deathtouch');

function play(card: CardSpec, entries: [number, CardSpec][]): { t: PlayTable; token: ObjectView } {
  const t = playTable({ hands: [[card], []], battlefield: [[], [relic]] });
  t.sc.lib = extendLibrary(t.sc.lib, entries.map(([seat, e]) => makeDef(defInput(seat, e))));
  t.cast(0, card.card.name, aimAt(['Test Relic Bearer']));
  const token = viewFor(t.sc.state, t.sc.lib, 0).battlefield.find((o) => o.kind === 'token');
  if (!token) throw new Error('no token was made');
  return { t, token };
}

describe('a token made by card text and the card database', () => {
  it('is the entry that is the same token: same name, types, colour, power and toughness, abilities', () => {
    expect(readings(upheaval)).toStrictEqual(['understood']);
    const { t, token } = play(linked(upheaval, 'Beast Token'), [[0, beast33]]);
    expect(token).toMatchObject({ controller: 1, def: { key: '0/beast token', name: 'Beast', entry: 'Beast Token' }, rules: { name: 'Beast', pt: [3, 3], colors: ['G'], subtypes: ['Beast'], token: true } });
    // The token is still exactly what the card says (CR 111.4): the entry only names it.
    expect(t.sc.state.objects[token.id]?.tokenDef?.values).toMatchObject({ name: 'Beast', power: { n: 3 }, toughness: { n: 3 }, abilities: [] });
  });

  it('is found without a link from the card, in anybody\'s card data', () => {
    expect(play(upheaval, [[0, beast33]]).token.def).toMatchObject({ key: '0/beast token', entry: 'Beast Token' });
    expect(play(upheaval, [[1, beast33]]).token.def).toMatchObject({ key: '1/beast token', entry: 'Beast Token' });
  });

  it('prefers the entry its card is linked to, then its owner\'s, over another player\'s', () => {
    const other = entry('Beast', 'Token Creature \u{2014} Beast', '3/3', ['G']);
    expect(play(linked(upheaval, 'Beast'), [[0, beast33], [0, other]]).token.def).toMatchObject({ key: '0/beast' });
    expect(play(upheaval, [[1, other], [0, beast33]]).token.def).toMatchObject({ key: '0/beast token' });
  });

  it.each([
    ['another size', beast44],
    ['an ability the token does not have', beastTrample],
    ['another colour', beastBlack],
  ])('is not an entry of %s: it stays a token drawn from its values', (_what, wrong) => {
    const { token } = play(linked(upheaval, wrong.card.name), [[0, wrong]]);
    expect(token.def).toStrictEqual({ key: '', name: 'Beast', face: 'front', made: { supertypes: [], types: ['creature'], subtypes: ['Beast'], colors: ['G'], pt: '3/3', text: [] } });
  });

  it('with no entry at all (no tokens file) the view still says what was made, for a client to match', () => {
    expect(play(upheaval, []).token.def).toStrictEqual({ key: '', name: 'Beast', face: 'front', made: { supertypes: [], types: ['creature'], subtypes: ['Beast'], colors: ['G'], pt: '3/3', text: [] } });
  });

  it('compares abilities by what they do, not by how they are written', () => {
    const roost = written('Test Roost', 'Sorcery', '{3}{W}', 'Create two 1/1 white Bird creature tokens with flying.');
    const bird = entry('Bird Token', 'Token Creature \u{2014} Bird', '1/1', ['W'], 'Flying');
    const t = playTable({ hands: [[roost], []] });
    t.sc.lib = extendLibrary(t.sc.lib, [makeDef(defInput(0, bird))]);
    t.cast(0, 'Test Roost');
    const made = viewFor(t.sc.state, t.sc.lib, 1).battlefield.filter((o) => o.kind === 'token');
    expect(made.map((o) => o.def)).toStrictEqual([0, 1].map(() => ({ key: '0/bird token', name: 'Bird', face: 'front', entry: 'Bird Token', made: { supertypes: [], types: ['creature'], subtypes: ['Bird'], colors: ['W'], pt: '1/1', text: ['flying'] } })));
    expect(sameAbilities(bird.extra, written('X', 'Creature', '', 'Flying').extra)).toBe(true);
    expect(sameAbilities(bird.extra, written('X', 'Creature', '', 'Trample').extra)).toBe(false);
    expect(sameAbilities(bird.extra, [])).toBe(false);
    // Text the reader could not read is never "the same".
    const odd = written('X', 'Creature', '', 'Dances at midnight under seven moons.').extra;
    expect(sameAbilities(odd, odd)).toBe(false);
  });

  it('a predefined token takes the picture of the entry of that name (CR 111.10)', () => {
    const windfall = written('Test Windfall', 'Sorcery', '{1}{R}', 'Create a Treasure token.');
    const treasure = entry('Treasure Token', 'Token Artifact \u{2014} Treasure', undefined, [], '{T}, Sacrifice this token: Add one mana of any color.');
    const t = playTable({ hands: [[windfall], []] });
    t.sc.lib = extendLibrary(t.sc.lib, [makeDef(defInput(1, treasure))]);
    t.cast(0, 'Test Windfall');
    expect(viewFor(t.sc.state, t.sc.lib, 0).battlefield.find((o) => o.kind === 'token')?.def).toMatchObject({ key: '1/treasure token', name: 'Treasure', entry: 'Treasure Token' });
  });

  it.each([['Beast Token', 'beast'], ['Beast Token  ', 'beast'], ['Beast', 'beast'], ['Elf Warrior Token', 'elf warrior'], ['Test Pouncer (Token)', 'test pouncer'], ['Token', 'token']])('%j is the token %j', (name, base) => {
    expect(tokenBaseName(name)).toBe(base);
  });

  it('only a token entry is a match, never a card of that name', () => {
    const t = playTable({ hands: [[creature('Beast', '{2}{G}', 3, 3, { subtypes: ['Beast'] })], []] });
    const values = { name: 'Beast', manaCost: [], colors: ['G' as const], supertypes: [], types: ['creature' as const], subtypes: ['Beast'], power: { n: 3, star: false }, toughness: { n: 3, star: false }, loyalty: null, abilities: [] };
    expect(tokenEntryFor(t.sc.lib, values, { abilities: true, seats: [0] })).toBeUndefined();
  });
});
