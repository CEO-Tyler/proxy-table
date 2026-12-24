import { describe, expect, it } from 'vitest';
import { newMemory, plan, type Board, type Known } from './director.js';
import { FX, FX_IDS, keywordsFromText, mergeKeywords } from './spec.js';

const ids = (text: string) => keywordsFromText(text).ids;

describe('keywords on a card', () => {
  it('has an entry for the 21 in the specification, and siphon', () => {
    expect(FX_IDS).toHaveLength(22);
    for (const id of FX_IDS) expect(FX[id].action).not.toBe('');
  });
  it('finds each as a printed keyword', () => {
    const lines = ['Deathtouch', 'Defender', 'Double strike', 'Enchant creature', 'First strike', 'Flash', 'Flying', 'Haste', 'Hexproof', 'Indestructible', 'Lifelink', 'Menace', 'Reach', 'Trample', 'Vigilance', 'Protection from red', 'Banding', 'Fear', 'Intimidate', 'Islandwalk', 'Shroud', 'Siphon'];
    expect(lines.map((line) => ids(line)[0])).toEqual([...FX_IDS]);
  });
  it('reads a keyword line with reminder text, a tint and a land', () => {
    expect(ids('Flying, vigilance (This creature can attack.)')).toEqual(['flying', 'vigilance']);
    expect(keywordsFromText('Protection from black and from red').protection).toEqual(['black', 'red']);
    expect(keywordsFromText('Forestwalk').land).toBe('forest');
  });
  it('knows siphon written out in full', () => {
    expect(ids('Whenever this creature deals combat damage, put a +1/+1 counter on it. For each creature dealt combat damage by this creature this way, put a -1/-1 counter on that creature.')).toEqual(['siphon']);
  });
  it('ignores a keyword a sentence only mentions', () => {
    expect(ids('Creatures you control gain flying.\nDestroy target creature with flying.')).toEqual([]);
  });
  it('lets the engine take a keyword away, keeping what only the text says', () => {
    expect(mergeKeywords(['haste'], keywordsFromText('Flying\nShroud')).ids).toEqual(['haste', 'shroud']);
  });
});

const known = (text: string, over: Partial<Known> = {}): Known => ({ fx: keywordsFromText(text), colors: [], controller: 0, toughness: 3, damage: 0, ...over });
const board = (cards: Record<string, Known>): Board => ({
  get: (id) => cards[id],
  creatures: (seat) => Object.keys(cards).filter((id) => cards[id]!.controller === seat),
  attackers: () => [],
});
const hit = (src: string, to: object, n = 3) => ({ k: 'damage', src, to, n, combat: true, commander: null });

describe('what an event sets off', () => {
  it('gives a double striker a first and a second blow', () => {
    const memory = newMemory();
    const b = board({ a: known('Double strike'), b: known('') });
    const steps = plan([hit('a', { obj: 'b' }), hit('a', { obj: 'b' })], b, memory);
    expect(steps.map((s) => s.fx === 'strike' && s.hit)).toEqual([1, 2]);
  });
  it('tramples through a blocker, and heals on lifelink', () => {
    const b = board({ a: known('Trample, lifelink'), b: known('', { controller: 1 }) });
    const steps = plan([{ k: 'block', obj: 'b', attacker: 'a' }, hit('a', { player: 1 })], b, newMemory());
    expect(steps.map((s) => s.fx)).toEqual(['trample', 'lifelink']);
  });
  it('cracks an indestructible creature only when the damage is lethal', () => {
    const b = board({ a: known(''), b: known('Indestructible') });
    expect(plan([hit('a', { obj: 'b' }, 2)], b, newMemory())).toEqual([]);
    expect(plan([hit('a', { obj: 'b' }, 3)], b, newMemory())).toEqual([{ fx: 'indestructible', obj: 'b' }]);
  });
  it('snaps an aura when what it enchants leaves', () => {
    const b = board({ aura: known('Enchant creature'), host: known('') });
    const memory = newMemory();
    plan([{ k: 'attach', obj: 'aura', to: { obj: 'host' } }], b, memory);
    expect(plan([{ k: 'zone', from: 'battlefield', to: 'graveyard', old: 'host' }], b, memory)).toEqual([{ fx: 'snap', host: 'host', aura: 'aura' }]);
  });
  it('lets reach pull down a flyer, and locks out other colors for fear', () => {
    const b = board({ a: known('Flying, fear'), r: known('Reach', { controller: 1, colors: ['G'] }), k: known('', { controller: 1, colors: ['B'] }) });
    const steps = plan([{ k: 'attack', obj: 'a', target: { player: 1 } }, { k: 'block', obj: 'r', attacker: 'a' }], b, newMemory());
    expect(steps[0]).toMatchObject({ fx: 'attack', ineligible: ['r'] });
    expect(steps[1]).toEqual({ fx: 'reach', src: 'r', flyer: 'a' });
  });
});

describe('siphon', () => {
  it('drains only on combat damage', () => {
    const b = board({ a: known('Siphon'), b: known('', { controller: 1 }) });
    expect(plan([hit('a', { obj: 'b' })], b, newMemory())).toEqual([{ fx: 'siphon', src: 'a', target: { obj: 'b' } }]);
    expect(plan([{ ...hit('a', { obj: 'b' }), combat: false }], b, newMemory())).toEqual([]);
  });
});
