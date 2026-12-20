import { readFileSync } from 'node:fs';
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
      'General Thistle',
      'Ahzarel 1',
      'Ahzarel 2',
      'Soldier',
      '120 Cinder Street',
      'Abbot Linden',
    ]);
  });

  it('reads a normal card and keeps the bare mana cost as the raw string', () => {
    const card = byName(cards, 'General Thistle');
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
    expect(card.printings).toEqual([{ set: 'Maple', num: '100', rarity: 'mythic' }]);
  });

  it('links the transform front to its back face through related attach', () => {
    const front = byName(cards, 'Ahzarel 1');
    expect(front.layout).toBe('transform');
    expect(front.side).toBe('front');
    expect(front.related[0]).toEqual({ name: 'Ahzarel 2', attach: 'transform' });

    const back = byName(cards, 'Ahzarel 2');
    expect(back.layout).toBe('transform');
    expect(back.side).toBe('back');
    expect(back.manaCost).toBe('');
    expect(back.related).toEqual([]);
  });

  it('keeps hybrid mana costs raw', () => {
    expect(byName(cards, 'Ahzarel 1').manaCost).toBe('{B/R}{B/R}');
    expect(byName(cards, 'Ahzarel 1').colors).toEqual(['B', 'R']);
  });

  it('marks tokens and collects every printing', () => {
    const token = byName(cards, 'Soldier');
    expect(token.isToken).toBe(true);
    expect(token.typeLine).toBe('Token Creature — Soldier');
    expect(token.printings).toEqual([
      { set: 'Maple', num: '8' },
      { set: 'Maple2', num: '9', rarity: 'common' },
    ]);
    expect(byName(cards, 'Ahzarel 1').isToken).toBe(false);
  });

  it('reads a land with no mana cost and no colors', () => {
    const land = byName(cards, '120 Cinder Street');
    expect(land.mainType).toBe('Land');
    expect(land.manaCost).toBe('');
    expect(land.cmc).toBe(0);
    expect(land.colors).toEqual([]);
    expect(land.colorIdentity).toEqual([]);
    expect(land.pt).toBeUndefined();
    expect(land.text).toContain('{T}: Add {C}.\n{1}, {T}, Sacrifice');
  });

  it('reads a planeswalker with loyalty and a mixed mana cost', () => {
    const walker = byName(cards, 'Abbot Linden');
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
        <set num="0001" rarity="Common" muId="">Maple</set></card>`),
    );
    expect(cards[0]?.name).toBe('1996');
    expect(cards[0]?.text).toBe('007');
    expect(cards[0]?.loyalty).toBe('4');
    expect(cards[0]?.printings).toEqual([{ set: 'Maple', num: '0001', rarity: 'Common' }]);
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

const cockatriceDir = process.env.COCKATRICE_DIR;

describe.skipIf(!cockatriceDir)('parseCardDatabase: real Cockatrice data (COCKATRICE_DIR)', () => {
  const read = (...parts: string[]) => readFileSync(join(cockatriceDir ?? '', ...parts), 'utf8');

  it('parses Tupelo.xml to 287 cards', () => {
    const cards = parseCardDatabase(read('customsets', 'Tupelo.xml'));
    expect(cards).toHaveLength(287);
    expect(cards.every((c) => c.name !== '')).toBe(true);
    expect(cards.every((c) => c.printings.length > 0)).toBe(true);
    // A few custom cards keep a trailing space in the name, as does their art file.
    expect(cards.some((c) => c.name === 'Sol Ring  ')).toBe(true);
  });

  it('parses Maple.xml to 280 cards with transform links and tokens', () => {
    const cards = parseCardDatabase(read('customsets', 'Maple.xml'));
    expect(cards).toHaveLength(280);
    const front = byName(cards, 'Ahzarel 1');
    expect(front.manaCost).toBe('{B/R}{B/R}{B/R}{B/R}{B/R}');
    expect(front.related[0]).toEqual({ name: 'Ahzarel 2', attach: 'transform' });
    expect(byName(cards, 'Ahzarel 2').side).toBe('back');
    expect(cards.filter((c) => c.isToken).length).toBeGreaterThan(0);
    expect(cards.filter((c) => c.layout === 'transform').length).toBe(30);
  });

  it('parses Aspen.xml to 55 cards', () => {
    expect(parseCardDatabase(read('customsets', 'Aspen.xml'))).toHaveLength(55);
  });

  it('parses tokens.xml, flagging real tokens', () => {
    const tokens = parseCardDatabase(read('tokens.xml'));
    expect(tokens.length).toBeGreaterThan(1000);
    expect(tokens.filter((t) => t.isToken).length).toBeGreaterThan(1000);
  });

  it(
    'parses cards.xml (about 36,000 cards) without throwing',
    () => {
      const cards = parseCardDatabase(read('cards.xml'));
      expect(cards.length).toBeGreaterThan(30000);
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
