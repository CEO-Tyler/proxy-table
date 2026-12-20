import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCardDatabase } from './cockatriceXml.js';
import type { Card } from './types.js';

const fixturePath = fileURLToPath(new URL('../fixtures/mini-set.xml', import.meta.url));
const fixtureXml = readFileSync(fixturePath, 'utf8');

function byName(cards: Card[], name: string): Card {
  const card = cards.find((c) => c.name === name);
  if (!card) throw new Error(`card not found in fixture: ${name}`);
  return card;
}

function wrap(cardsXml: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<cockatrice_carddatabase version="4"><cards>${cardsXml}</cards></cockatrice_carddatabase>`;
}

describe('parseCardDatabase: mini-set fixture', () => {
  const cards = parseCardDatabase(fixtureXml);

  it('returns the 6 fixture cards in file order', () => {
    expect(cards.map((c) => c.name)).toEqual([
      'General Tullius',
      'Ahzidal 1',
      'Ahzidal 2',
      'Soldier',
      '120 Conch Street',
      'Abraham Lincoln',
    ]);
  });

  it('reads a normal card and keeps the bare mana cost as the raw string', () => {
    const card = byName(cards, 'General Tullius');
    expect(card.manaCost).toBe('1WU');
    expect(card.cmc).toBe(3);
    expect(card.colors).toEqual(['W', 'U']);
    expect(card.colorIdentity).toEqual(['W', 'U']);
    expect(card.pt).toBe('2/4');
    expect(card.loyalty).toBeUndefined();
    expect(card.typeLine).toBe('Legendary Creature — Human Soldier');
    expect(card.mainType).toBe('Creature');
    expect(card.layout).toBe('normal');
    expect(card.side).toBe('front');
    expect(card.isToken).toBe(false);
    expect(card.text.startsWith('Vigilance.\nWhenever you cast')).toBe(true);
    expect(card.related).toEqual([{ name: 'Soldier' }]);
    expect(card.printings).toEqual([{ set: 'Luke', num: '100', rarity: 'mythic' }]);
  });

  it('links the transform front to its back face through related attach', () => {
    const front = byName(cards, 'Ahzidal 1');
    expect(front.layout).toBe('transform');
    expect(front.side).toBe('front');
    expect(front.related[0]).toEqual({ name: 'Ahzidal 2', attach: 'transform' });

    const back = byName(cards, 'Ahzidal 2');
    expect(back.layout).toBe('transform');
    expect(back.side).toBe('back');
    expect(back.manaCost).toBe('');
    expect(back.related).toEqual([]);
  });

  it('keeps hybrid mana costs raw', () => {
    expect(byName(cards, 'Ahzidal 1').manaCost).toBe('{B/R}{B/R}');
    expect(byName(cards, 'Ahzidal 1').colors).toEqual(['B', 'R']);
  });

  it('marks tokens and collects every printing', () => {
    const token = byName(cards, 'Soldier');
    expect(token.isToken).toBe(true);
    expect(token.typeLine).toBe('Token Creature — Soldier');
    expect(token.printings).toEqual([
      { set: 'Luke', num: '8' },
      { set: 'Luke2', num: '9', rarity: 'common' },
    ]);
    expect(byName(cards, 'Ahzidal 1').isToken).toBe(false);
  });

  it('reads a land with no mana cost and no colors', () => {
    const land = byName(cards, '120 Conch Street');
    expect(land.mainType).toBe('Land');
    expect(land.manaCost).toBe('');
    expect(land.cmc).toBe(0);
    expect(land.colors).toEqual([]);
    expect(land.colorIdentity).toEqual([]);
    expect(land.pt).toBeUndefined();
    expect(land.text).toContain('{T}: Add {C}.\n{1}, {T}, Sacrifice');
  });

  it('reads a planeswalker with loyalty and a mixed mana cost', () => {
    const walker = byName(cards, 'Abraham Lincoln');
    expect(walker.mainType).toBe('Planeswalker');
    expect(walker.loyalty).toBe('3');
    expect(walker.manaCost).toBe('1GWU');
    expect(walker.cmc).toBe(4);
    expect(walker.colors).toEqual(['W', 'U', 'G']);
    expect(walker.colorIdentity).toEqual(['W', 'U', 'G']);
  });
});

describe('parseCardDatabase: edge cases', () => {
  it('returns [] when the document has no cards', () => {
    expect(parseCardDatabase('<cockatrice_carddatabase version="4"></cockatrice_carddatabase>')).toEqual([]);
    expect(
      parseCardDatabase(
        '<cockatrice_carddatabase version="4"><sets><set><name>X</name></set></sets></cockatrice_carddatabase>',
      ),
    ).toEqual([]);
  });

  it('handles a single card, a single set and a single related entry (no arrays in the XML)', () => {
    const cards = parseCardDatabase(
      wrap(`<card><name>Lone</name><text>x</text><prop><type>Creature</type></prop>
        <set rarity="rare" num="7">Solo</set><related attach="transform">Lone 2</related></card>`),
    );
    expect(cards).toHaveLength(1);
    expect(cards[0]?.printings).toEqual([{ set: 'Solo', num: '7', rarity: 'rare' }]);
    expect(cards[0]?.related).toEqual([{ name: 'Lone 2', attach: 'transform' }]);
  });

  it('keeps numeric-looking names, numbers and collector numbers as strings', () => {
    const cards = parseCardDatabase(
      wrap(`<card><name>1996</name><text>007</text><prop><type>Land</type><pt>2/2</pt><loyalty>4</loyalty></prop>
        <set num="0001" rarity="Common" muId="">Luke</set></card>`),
    );
    expect(cards[0]?.name).toBe('1996');
    expect(cards[0]?.text).toBe('007');
    expect(cards[0]?.loyalty).toBe('4');
    expect(cards[0]?.printings).toEqual([{ set: 'Luke', num: '0001', rarity: 'Common' }]);
  });

  it('decodes XML entities in names and text', () => {
    const cards = parseCardDatabase(
      wrap('<card><name>Say &quot;Hi&quot; &amp; Bye</name><text>&quot;A&quot; &amp; B &lt;C&gt;</text><prop/></card>'),
    );
    expect(cards[0]?.name).toBe('Say "Hi" & Bye');
    expect(cards[0]?.text).toBe('"A" & B <C>');
  });

  it('falls back to defaults when prop fields are missing, and skips nameless cards', () => {
    const cards = parseCardDatabase(wrap('<card><name>Bare</name></card><card><text>no name</text></card>'));
    expect(cards).toHaveLength(1);
    expect(cards[0]).toEqual({
      name: 'Bare',
      text: '',
      typeLine: '',
      mainType: '',
      manaCost: '',
      cmc: 0,
      colors: [],
      colorIdentity: [],
      layout: 'normal',
      side: 'front',
      isToken: false,
      related: [],
      printings: [],
    });
  });

  it('keeps related entries without attach and with unrelated attributes', () => {
    const cards = parseCardDatabase(
      wrap('<card><name>A</name><related>Plain</related><related persistent="persistent">Kept</related></card>'),
    );
    expect(cards[0]?.related).toEqual([{ name: 'Plain' }, { name: 'Kept' }]);
  });

  it('keeps names exactly as written (trailing spaces tell tokens and art files apart) but trims other fields', () => {
    const cards = parseCardDatabase(
      wrap(`<card><name>Alien Token </name><text>
  Fly  </text><prop><type> Token Creature </type><manacost> 1WU </manacost><cmc> 3 </cmc></prop>
        <set rarity="common" num="1"> Tok </set><related>Alien Token  </related></card>
      <card><name>Alien Token  </name></card>`),
    );
    expect(cards.map((c) => c.name)).toEqual(['Alien Token ', 'Alien Token  ']);
    expect(cards[0]?.text).toBe('Fly');
    expect(cards[0]?.typeLine).toBe('Token Creature');
    expect(cards[0]?.manaCost).toBe('1WU');
    expect(cards[0]?.cmc).toBe(3);
    expect(cards[0]?.printings).toEqual([{ set: 'Tok', num: '1', rarity: 'common' }]);
    expect(cards[0]?.related).toEqual([{ name: 'Alien Token  ' }]);
  });

  it('normalizes Windows line endings in rules text', () => {
    const cards = parseCardDatabase(wrap('<card><name>A</name><text>one\r\ntwo</text></card>'));
    expect(cards[0]?.text).toBe('one\ntwo');
  });

  it('ignores commented-out sample cards', () => {
    const cards = parseCardDatabase(
      wrap('<!-- <card><name>Commented</name></card> --><card><name>Real</name></card>'),
    );
    expect(cards.map((c) => c.name)).toEqual(['Real']);
  });
});

describe('parseCardDatabase: names with spaces and punctuation (quirky-names fixture)', () => {
  const cards = parseCardDatabase(readFileSync(fileURLToPath(new URL('../fixtures/quirky-names.xml', import.meta.url)), 'utf8'));

  it('keeps a trailing space, an apostrophe and an underscore in the name, as written', () => {
    expect(cards.map((c) => c.name)).toEqual(['Sol Ring  ', "Giant's Camp", 'Buzzer Beater_ Final Possession']);
  });

  it('keeps a Phyrexian hybrid cost raw', () => {
    expect(byName(cards, 'Buzzer Beater_ Final Possession').manaCost).toBe('{G/W/P}2');
  });
});

const cockatriceDir = process.env.COCKATRICE_DIR;

describe.skipIf(!cockatriceDir)('parseCardDatabase: real Cockatrice data (COCKATRICE_DIR)', () => {
  const dir = cockatriceDir ?? '';
  const path = (...parts: string[]) => join(dir, ...parts);
  const read = (...parts: string[]) => readFileSync(path(...parts), 'utf8');
  const customFiles = () =>
    existsSync(path('customsets')) ? readdirSync(path('customsets')).filter((f) => f.toLowerCase().endsWith('.xml')).sort() : [];
  /** Counts of elements in the XML text itself, so the parser is checked against the file, not a remembered number. */
  const stripComments = (xml: string) => xml.replace(/<!--[\s\S]*?-->/g, '');
  const count = (xml: string, pattern: RegExp) => (stripComments(xml).match(pattern) ?? []).length;

  it('parses every custom set to the cards its file holds', (ctx) => {
    const files = customFiles();
    if (files.length === 0) return ctx.skip();
    for (const file of files) {
      const xml = read('customsets', file);
      const cards = parseCardDatabase(xml);
      expect(cards, file).toHaveLength(count(xml, /<card>/g));
      expect(cards.every((c) => c.name !== ''), file).toBe(true);
      expect(cards.every((c) => c.printings.length > 0), file).toBe(true);
      expect(cards.filter((c) => c.layout === 'transform'), file).toHaveLength(count(xml, /<layout>transform<\/layout>/g));
      expect(cards.filter((c) => c.isToken), file).toHaveLength(count(xml, /<token>1<\/token>/g));
    }
  });

  it('keeps each name exactly as the file writes it, trailing spaces included', (ctx) => {
    const files = customFiles();
    if (files.length === 0) return ctx.skip();
    for (const file of files) {
      const xml = stripComments(read('customsets', file));
      const written = [...xml.matchAll(/<card>\s*<name>([^<]*)<\/name>/g)].map((m) => m[1]?.replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"'));
      expect(parseCardDatabase(xml).map((c) => c.name), file).toEqual(written);
    }
  });

  it('reads every transform link the file writes', (ctx) => {
    const files = customFiles();
    if (files.length === 0) return ctx.skip();
    for (const file of files) {
      const xml = read('customsets', file);
      const links = parseCardDatabase(xml).flatMap((c) => c.related.filter((r) => r.attach === 'transform'));
      expect(links, file).toHaveLength(count(xml, /<related\s+attach="transform"\s*>/g));
    }
  });

  it('parses tokens.xml, flagging real tokens', (ctx) => {
    if (!existsSync(path('tokens.xml'))) return ctx.skip();
    const tokens = parseCardDatabase(read('tokens.xml'));
    expect(tokens.length).toBeGreaterThan(0);
    expect(tokens.every((t) => t.isToken)).toBe(true);
  });

  it(
    'parses cards.xml without throwing, to the cards its file holds',
    (ctx) => {
      if (!existsSync(path('cards.xml'))) return ctx.skip();
      const xml = read('cards.xml');
      const cards = parseCardDatabase(xml);
      expect(cards).toHaveLength(count(xml, /<card>/g));
      expect(cards.length).toBeGreaterThan(0);
      expect(cards.every((c) => c.name !== '')).toBe(true);
      // Real cards carry several printings; all of them are collected.
      expect(cards.some((c) => c.printings.length > 3)).toBe(true);
      // Mana cost stays a raw string, bare or braced.
      expect(cards.some((c) => /^\{[^}]+\}/.test(c.manaCost))).toBe(true);
      expect(cards.some((c) => /^\d+[A-Z]/.test(c.manaCost))).toBe(true);
    },
    120_000,
  );
});
