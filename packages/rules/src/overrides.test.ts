import type { Card } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { applyCharOverrides, cardOverride, emptyOverrides, mergeOverrides, OVERRIDE_LIMITS, parseOverrides, validateOverrides } from './overrides.js';
import type { OverrideFile } from './overrides.js';

const card: Card = {
  name: 'Lantern Moth', text: 'Flying', typeLine: 'Creature — Moth', mainType: 'Creature', manaCost: '{1}{W}', cmc: 2, colors: ['W'],
  colorIdentity: ['W'], pt: '1/1', layout: 'normal', side: 'front', isToken: false, related: [], printings: [],
};

describe('validateOverrides (docs section 3.3)', () => {
  it('accepts a full file', () => {
    const v = validateOverrides({
      version: 1,
      cards: { 'Lantern Moth': { lines: { '1': { as: 'Flying' }, '2': { manual: true }, '3': { ir: [{ kind: 'keyword', kw: 'flying' }] } }, chars: { pt: '2/2' }, ignore: [4, 4, 3] } },
      keywords: { Gloomstep: 'Whenever ~ attacks, you gain 1 life.' },
      typos: { gobbo: 'Goblin' },
    });
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.value.cards?.['Lantern Moth']?.ignore).toStrictEqual([3, 4]);
    expect(v.value.cards?.['Lantern Moth']?.lines?.['3']).toStrictEqual({ ir: [{ kind: 'keyword', kw: 'flying', conf: 'understood' }] });
    expect(v.warnings).toStrictEqual([]);
  });

  it.each<[string, unknown, string]>([
    ['not an object', [], 'the file is not a JSON object'],
    ['a wrong version', { version: 2 }, 'version must be 1, got 2'],
    ['a line counted from 0', { version: 1, cards: { X: { lines: { '0': { as: 'Flying' } } } } }, 'card "X" line 0: a line number counts from 1'],
    ['two rewrites of one line', { version: 1, cards: { X: { lines: { '1': { as: 'a', manual: true } } } } }, 'card "X" line 1 must have exactly one of "as", "manual", "ir"'],
    ['manual false', { version: 1, cards: { X: { lines: { '1': { manual: false } } } } }, 'card "X" line 1: manual must be true'],
    ['IR that is not abilities', { version: 1, cards: { X: { lines: { '1': { ir: [{ kind: 'dance' }] } } } } }, 'card "X" line 1: ir must be a list of abilities'],
    ['bad ignore', { version: 1, cards: { X: { ignore: [0] } } }, 'card "X": ignore must be a list of line numbers from 1'],
    ['a keyword that is not text', { version: 1, keywords: { k: 3 } }, 'keywords "k" must be text'],
    ['text too long', { version: 1, typos: { a: 'x'.repeat(OVERRIDE_LIMITS.textLength + 1) } }, 'typos "a" is longer than 1000 characters'],
  ])('rejects %s', (_n, json, error) => {
    const v = validateOverrides(json);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.errors).toContain(error);
  });

  it('warns about and drops unknown fields and prototype keys', () => {
    const v = parseOverrides('{"version":1,"extra":1,"cards":{"__proto__":{"chars":{"pt":"9/9"}},"X":{"colour":"red","chars":{"power":"3"}}},"typos":{"__proto__":"x"}}');
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(v.warnings).toStrictEqual(['unknown field "extra" ignored', 'typos "__proto__" ignored', 'card "__proto__" ignored', 'card "X": unknown field "colour" ignored', 'card "X": unknown characteristic "power" ignored']);
    expect(Object.getPrototypeOf(v.value.cards)).toBe(Object.prototype);
    expect(cardOverride(v.value, 'constructor')).toBeUndefined();
  });

  it('reports JSON it cannot parse', () => {
    const v = parseOverrides('{ nope');
    expect(v.ok).toBe(false);
  });
});

describe('mergeOverrides', () => {
  const a: OverrideFile = { version: 1, cards: { X: { lines: { '1': { as: 'Flying' }, '2': { manual: true } }, ignore: [5] } }, keywords: { k: 'one' }, typos: { t: 'a' } };
  const b: OverrideFile = { version: 1, cards: { X: { lines: { '1': { as: 'Haste' } }, chars: { pt: '3/3' }, ignore: [4] }, Y: { ignore: [1] } }, keywords: { k: 'two', j: 'three' } };

  it('lets the second file win per entry and joins ignored lines', () => {
    expect(mergeOverrides(a, b)).toStrictEqual({
      version: 1, keywords: { k: 'two', j: 'three' }, typos: { t: 'a' },
      cards: { X: { lines: { '1': { as: 'Haste' }, '2': { manual: true } }, chars: { pt: '3/3' }, ignore: [4, 5] }, Y: { ignore: [1] } },
    });
  });

  it('changes neither input and has the empty file as identity', () => {
    const before = JSON.stringify([a, b]);
    mergeOverrides(a, b);
    expect(JSON.stringify([a, b])).toBe(before);
    expect(mergeOverrides(emptyOverrides(), a)).toStrictEqual(a);
  });
});

describe('applyCharOverrides', () => {
  it('replaces only what the file names', () => {
    const out = applyCharOverrides(card, { version: 1, cards: { 'Lantern Moth': { chars: { pt: '2/3', typeLine: 'Creature — Moth Spirit' } } } });
    expect([out.pt, out.typeLine, out.manaCost]).toStrictEqual(['2/3', 'Creature — Moth Spirit', '{1}{W}']);
  });
  it('leaves other cards alone', () => {
    expect(applyCharOverrides(card, { version: 1, cards: { Other: { chars: { pt: '9/9' } } } })).toBe(card);
    expect(applyCharOverrides(card, null)).toBe(card);
  });
});
