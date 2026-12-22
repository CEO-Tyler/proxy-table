// "Each other creature you control that's a Fungus or Saproling gets +1/+1" and its family
// (CR 604.3, 613.4c, 205.3): from card text to creatures and tokens on a played table. Every
// card here is invented and written as rules text.
import { describe, expect, it } from 'vitest';
import { chars } from './characteristics.js';
import type { StaticIR } from './ir.js';
import { viewFor } from './index.js';
import { aimAt, playTable, readings, written, type PlayTable } from './testing/play.js';
import { token, tokenDefOf } from './testing/scenario.js';
import { singular } from './text/grammar/vocab.js';

const lord = (text: string, typeLine = 'Creature \u{2014} Fungus'): ReturnType<typeof written> => written('Test Sporecap', typeLine, '{2}{G}', text, { pt: '2/2' });
const fungus = written('Test Mold', 'Creature \u{2014} Fungus', '{G}', '', { pt: '1/1' });
const sprout = written('Test Sprouting', 'Sorcery', '{G}', 'Create a 1/1 green Saproling creature token.');
const sprout2 = written('Test Budding', 'Instant', '{G}', 'Create a 1/1 green Saproling creature token.');
const elf = written('Test Elf', 'Creature \u{2014} Elf', '{G}', '', { pt: '1/1' });
const relic = written('Test Mushroom Ring', 'Artifact \u{2014} Fungus', '{1}', '');

const pt = (t: PlayTable, id: string): [number | null, number | null] => {
  const d = chars(t.sc.state, t.sc.lib, id);
  return [d.power, d.toughness];
};
const saprolings = (t: PlayTable): string[] => t.sc.state.zones.battlefield.filter((id) => t.sc.state.objects[id]?.kind === 'token');
const filterOf = (card: ReturnType<typeof written>): unknown => {
  const a = card.extra[0];
  const mod = a?.kind === 'static' ? (a.mods[0] as StaticIR) : null;
  return mod && 'affected' in mod && 'filter' in mod.affected ? mod.affected.filter : null;
};

const EITHER = { types: ['creature'], subtypes: ['Fungus', 'Saproling'], controller: 'you', other: true };

describe('a lord of two creature types, as cards word it', () => {
  it.each([
    ["Each other creature you control that's a Fungus or Saproling gets +1/+1.", EITHER],
    ["Each other creature you control that's a Fungus or a Saproling gets +1/+1.", EITHER],
    ['Each other creature you control that is a Fungus or Saproling gets +1/+1.', EITHER],
    ['Other creatures you control that are Fungi or Saprolings get +1/+1.', EITHER],
    ['Other Fungus and Saproling creatures you control get +1/+1.', EITHER],
    ['Other Fungus, Saproling, and Elf creatures you control get +1/+1.', { ...EITHER, subtypes: ['Fungus', 'Saproling', 'Elf'] }],
    ['Other Fungus or Saproling creatures you control get +1/+1.', EITHER],
    ['Other Fungus creatures you control get +1/+1.', { ...EITHER, subtypes: ['Fungus'] }],
    ['Creatures you control that are Fungi or Saprolings get +1/+1.', { types: ['creature'], subtypes: ['Fungus', 'Saproling'], controller: 'you' }],
    ["Each creature you control that's a token gets +1/+1.", { types: ['creature'], controller: 'you', token: true }],
    ['Creatures you control that are tokens get +1/+1.', { types: ['creature'], controller: 'you', token: true }],
    ["Each other creature you control that's green or white gets +1/+1.", { types: ['creature'], colors: ['G', 'W'], controller: 'you', other: true }],
    ['Creatures you control that are attacking get +1/+1.', { types: ['creature'], controller: 'you', attacking: true }],
  ])('%s', (text, filter) => {
    const card = lord(text);
    expect(readings(card)).toStrictEqual(['understood']);
    expect(filterOf(card)).toStrictEqual(filter);
  });

  it.each([
    // Both at once is not "either": not read rather than read loosely.
    ["Each other creature you control that's a Fungus and a Saproling gets +1/+1."],
    ["Each other creature you control that's green and white gets +1/+1."],
    // A type the filter already has.
    ['Other Elf creatures you control that are Fungi get +1/+1.'],
  ])('is left unread: %s', (text) => {
    expect(readings(lord(text))).not.toContain('understood');
  });

  it.each([
    ['fungus', 'fungus', false], ['fungi', 'fungus', true], ['saprolings', 'saproling', true], ['pegasus', 'pegasus', false],
    ['octopus', 'octopus', false], ['cyclops', 'cyclops', false], ['elves', 'elf', true], ['plains', 'plains', false], ['soldiers', 'soldier', true],
  ])('the singular of %j is %j', (w, one, plural) => {
    expect(singular(w)).toStrictEqual({ w: one, plural });
  });
});

describe.each([
  ["Each other creature you control that's a Fungus or Saproling gets +1/+1."],
  ['Other creatures you control that are Fungi or Saprolings get +1/+1.'],
  ['Other Fungus and Saproling creatures you control get +1/+1.'],
])('on the table: %s', (text) => {
  const card = lord(text);

  it('pumps the Saproling token a spell creates, the Fungus card, and nothing else', () => {
    const t = playTable({ battlefield: [[card, fungus, elf, relic], [fungus]], hands: [[sprout], [sprout2]] });
    t.cast(0, 'Test Sprouting');
    const [mine] = saprolings(t) as [string];
    expect(pt(t, mine)).toStrictEqual([2, 2]);
    expect(viewFor(t.sc.state, t.sc.lib, 1).battlefield.find((o) => o.id === mine)?.rules).toMatchObject({ pt: [2, 2], basePt: [1, 1], subtypes: ['Saproling'], token: true });
    const [myLord, myFungus, myElf, myRelic] = t.sc.state.zones.battlefield.filter((id) => t.sc.state.objects[id]?.controller === 0);
    expect(pt(t, myLord as string)).toStrictEqual([2, 2]);   // "other"
    expect(pt(t, myFungus as string)).toStrictEqual([2, 2]);
    expect(pt(t, myElf as string)).toStrictEqual([1, 1]);
    expect(pt(t, myRelic as string)).toStrictEqual([null, null]); // a Fungus, not a creature
    // The opponent's Fungus and the opponent's Saproling get nothing.
    const theirs = t.sc.state.zones.battlefield.filter((id) => t.sc.state.objects[id]?.controller === 1);
    expect(pt(t, theirs[0] as string)).toStrictEqual([1, 1]);
    t.d.pass(0);
    t.cast(1, 'Test Budding');
    const other = saprolings(t).find((id) => id !== mine) as string;
    expect(pt(t, other)).toStrictEqual([1, 1]);
  });

  it('pumps a Saproling a fix makes, and stops when the lord is gone', () => {
    const t = playTable({ battlefield: [[card], []] });
    t.d.act(0, { t: 'fix', op: { op: 'token', def: tokenDefOf(token('Saproling', 1, 1)), controller: 0, n: 2, tapped: false } });
    expect(saprolings(t).map((id) => pt(t, id))).toStrictEqual([[2, 2], [2, 2]]);
    t.d.act(0, { t: 'fix', op: { op: 'move', obj: t.sc.id('Test Sporecap'), to: 'graveyard', pos: 'top', controller: null, tapped: false } });
    expect(saprolings(t).map((id) => pt(t, id))).toStrictEqual([[1, 1], [1, 1]]);
  });
});

describe('the same words elsewhere on a card', () => {
  it('a target and a trigger read them too', () => {
    const blight = written('Test Blight', 'Instant', '{B}', "Destroy target creature that's a Fungus or Saproling.");
    expect(readings(blight)).toStrictEqual(['understood']);
    const mourner = written('Test Mourner', 'Creature \u{2014} Fungus', '{G}', "Whenever another creature you control that's a Fungus or Saproling dies, draw a card.", { pt: '1/1' });
    expect(readings(mourner)).toStrictEqual(['understood']);
    const t = playTable({ battlefield: [[mourner, fungus, elf], []], hands: [[blight], []], libraries: [[elf, elf], []] });
    // The Elf is no target for it; the Fungus is, and its death is one the other Fungus watches for.
    t.d.act(0, { t: 'cast', obj: t.sc.id('Test Blight'), face: 'front' });
    const targets = t.sc.state.pending?.prompts[0];
    expect(targets?.body.k === 'targets' ? t.names((targets.body.legal[0] ?? []).flatMap((c) => ('obj' in c ? [c.obj] : []))).sort() : null).toStrictEqual(['Test Mold', 'Test Mourner']);
    t.settle(aimAt(['Test Mold']));
    expect(t.sc.find('Test Mold').zone).toBe('graveyard');
    expect(t.hand(0)).toHaveLength(1);
  });
});
