import { createMemoryStore } from '../data/kvStore.js';
import { describe, expect, it } from 'vitest';
import { describeProfile, Overrides, overrideFromPicks } from './overrides.js';

describe('Overrides', () => {
  it('persists to the store and loads back', async () => {
    const store = createMemoryStore();
    await (await Overrides.load(store)).set('Odd Rock', { kind: 'known', choices: [['W'], ['U']] });
    const b = await Overrides.load(store);
    expect(b.get('Odd Rock')).toEqual({ kind: 'known', choices: [['W'], ['U']] });
    await b.set('Odd Rock', null);
    expect((await Overrides.load(store)).get('Odd Rock')).toBeUndefined();
  });

  it('exports and imports JSON, merging, skipping bad entries and telling listeners', async () => {
    const a = new Overrides(null);
    await a.set('Odd Rock', { kind: 'known', choices: [['G']] });
    await a.set('Dud', { kind: 'none' });
    const b = new Overrides(null);
    await b.set('Other', { kind: 'known', choices: [['C']] });
    let calls = 0;
    b.onChange(() => calls++);
    expect(await b.import(a.export())).toBe(2);
    expect(b.names().sort()).toEqual(['Dud', 'Odd Rock', 'Other']);
    expect(calls).toBe(1);

    const bad = { X: { kind: 'known', choices: [['Q']] }, Y: { kind: 'unknown' }, Z: { kind: 'known', choices: [['R']] } };
    expect(await b.import(JSON.stringify({ version: 1, overrides: bad }))).toBe(1);
    expect([b.get('X'), b.get('Y')]).toEqual([undefined, undefined]);
    await expect(b.import('not json')).rejects.toThrow();
  });

  it('builds a profile from the panel picks and describes it', () => {
    expect(overrideFromPicks(['W', 'U'], 1)).toEqual({ kind: 'known', choices: [['W'], ['U']] });
    expect(overrideFromPicks(['C'], 2)).toEqual({ kind: 'known', choices: [['C', 'C']] });
    expect(overrideFromPicks('any', 1)).toEqual({ kind: 'known', choices: [['W'], ['U'], ['B'], ['R'], ['G']] });
    expect(overrideFromPicks([], 1)).toEqual({ kind: 'none' });
    expect(describeProfile({ kind: 'known', choices: [['C', 'C']] })).toBe('{C}{C}');
    expect(describeProfile({ kind: 'known', choices: [['W'], ['U']] })).toBe('{W} or {U}');
    expect(describeProfile(overrideFromPicks('any', 1))).toBe('any color');
    expect(describeProfile({ kind: 'none' })).toBe('no mana');
  });
});
