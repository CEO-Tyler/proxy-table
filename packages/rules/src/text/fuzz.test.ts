// Property: the compiler never throws, whatever the text (docs section 3.2: anything it cannot read
// degrades to partial or unread). Text comes from a seeded generator, so a failure is reproducible.
import type { Card } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import type { AbilityIR } from '../ir.js';
import { compileCards } from './compile.js';
import { coverage } from './coverage.js';
import { explainAbility } from './explain.js';
import { parseOverrides } from '../overrides.js';

/** xorshift32: a small seeded generator (the package has no Math.random). */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const FRAGMENTS = [
  '~', 'When', 'Whenever', 'At the beginning of', 'your', 'each', 'upkeep', 'end step', 'enters', 'the battlefield', 'dies', 'attacks',
  'you may', 'If you do,', 'then', 'and', 'or', 'target', 'any target', 'creature', 'creatures', 'artifact', 'Soldier', 'Elves',
  'you control', 'an opponent controls', 'another', 'other', 'nontoken', 'draw', 'a card', 'cards', 'discard', 'create', 'token',
  'Treasure', 'Food', 'with', 'flying', 'haste', 'ward', 'equip', 'protection from', 'enchant', 'crew', 'partner with', 'gets', 'gains',
  'has', 'have', 'until end of turn', 'deals', 'damage', 'to', 'put', 'counter', 'counters', 'on', 'it', 'its', "~'s", 'power',
  'for each', 'equal to', 'the number of', 'sacrifice', 'exile', 'destroy', 'return', "to its owner's hand", 'search your library for',
  'Choose one —', '• ', 'Add', 'one mana of any color', "in your commander's color identity", 'Spend this mana only to cast',
  '{T}', '{Q}', '{2}', '{G}', '{W/U}', '{G/P}', '{X}', '{', '}', ':', ',', '.', ';', '—', '-', '"', '(', ')', '\n', '\n\n', '+1/+1',
  '-2/-0', 'X/X', '1/1', '+3', '-7', '0', '1', '2', '20', '999999999999', 'two', 'X', 'as long as', 'if', 'unless', "can't", 'block',
  'be blocked', 'enter tapped', 'enters tapped', 'with two +1/+1 counters on it', 'Activate only as a sorcery.', 'named', '\u{201C}',
  '\u{2019}', '\u{2014}', '\u{2212}', '\u{00A0}', '\t', 'ł', '漢字', '🙂', '((', '))', '""', 'Flying,', 'menace and', 'reach',
];

function text(r: () => number): string {
  const n = Math.floor(r() * 60);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    if (r() < 0.08) { out.push(String.fromCharCode(32 + Math.floor(r() * 0x2fd0))); continue; }
    out.push(FRAGMENTS[Math.floor(r() * FRAGMENTS.length)] as string);
  }
  return out.join(r() < 0.7 ? ' ' : '');
}

function card(r: () => number, i: number): Card {
  const types = ['Creature — Elf Soldier', 'Instant', 'Sorcery', 'Land', 'Artifact — Equipment', 'Enchantment — Aura', 'Legendary Planeswalker — Quill', ''];
  const typeLine = types[Math.floor(r() * types.length)] as string;
  const name = r() < 0.2 ? '' : r() < 0.5 ? 'Fuzz ' + i : text(r).slice(0, 30);
  return {
    name, text: text(r), typeLine, mainType: typeLine.split(' ')[0] ?? '', manaCost: '', cmc: 0, colors: [], colorIdentity: [],
    layout: 'normal', side: 'front', isToken: false, related: [], printings: [],
  };
}

const errors = (a: AbilityIR): boolean => (a.why ?? '').startsWith('compiler error');

describe('the compiler never throws on arbitrary text', () => {
  it('compiles, explains and measures 600 generated cards over 6 seeds', () => {
    for (const seed of [1, 2, 3, 42, 1234, 99991]) {
      const r = rng(seed);
      const cards = Array.from({ length: 100 }, (_v, i) => card(r, i));
      const compiled = compileCards(cards);
      for (const c of compiled) {
        for (const face of c.faces) {
          for (const a of face.abilities) {
            expect(errors(a), 'seed ' + seed + ': ' + a.why).toBe(false);
            expect(() => explainAbility(a)).not.toThrow();
          }
        }
      }
      expect(coverage(cards.map((card) => ({ set: 'fuzz', card }))).errors).toBe(0);
    }
  });

  it('never throws on arbitrary override files either', () => {
    const r = rng(7);
    for (let i = 0; i < 200; i++) expect(() => parseOverrides(text(r))).not.toThrow();
    for (const s of ['null', '[]', '{"version":1,"cards":{"x":{"lines":{"1":{"ir":[{"kind":"spell"}]}}}}}', '{"version":1,"cards":7}']) {
      expect(() => parseOverrides(s)).not.toThrow();
    }
  });
});
