import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseCardDatabase } from './cockatriceXml.js';
import { buildNameIndex, parseCod, resolveDeck } from './deck.js';
import type { DeckEntry, DeckList } from './deck.js';
import type { Card } from './types.js';

const samplePath = fileURLToPath(new URL('../fixtures/sample.cod', import.meta.url));
const sampleXml = readFileSync(samplePath, 'utf8');

function card(name: string, extra: Partial<Card> = {}): Card {
  return {
    name,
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
    ...extra,
  };
}

function entry(name: string, extra: Partial<DeckEntry> = {}): DeckEntry {
  return { name, set: '', num: '', count: 1, zone: 'main', ...extra };
}

function deckOf(entries: DeckEntry[]): DeckList {
  return { name: 'T', format: 'commander', entries };
}

/** A deck document around the given zone/card markup. */
function wrapDeck(body: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<cockatrice_deck version="1">
    <deckname>T</deckname>
    ${body}
</cockatrice_deck>`;
}

describe('parseCod: sample fixture', () => {
  const deck = parseCod(sampleXml);

  it('reads the deck name, format and banner card', () => {
    expect(deck.name).toBe('Sample Commander');
    expect(deck.format).toBe('commander');
    expect(deck.bannerCard).toBe('General Tullius');
  });

  it('reads every card entry of every zone, in document order', () => {
    expect(deck.entries).toHaveLength(9);
    expect(deck.entries.map((e) => e.name)).toEqual([
      'Ahzidal 1',
      '120 Conch Street',
      'Buzzer Beater_ Final Possession',
      'Sol Ring  ',
      'Plains',
      'Abraham Lincoln',
      'General Tullius',
      'Soldier',
      'Oracle Arena 2',
    ]);
  });

  it('maps the Cockatrice zone names onto main, commander, tokens and side', () => {
    const zoneOf = (name: string) => deck.entries.find((e) => e.name === name)?.zone;
    expect(zoneOf('Ahzidal 1')).toBe('main');
    expect(zoneOf('General Tullius')).toBe('commander');
    expect(zoneOf('Soldier')).toBe('tokens');
    expect(zoneOf('Oracle Arena 2')).toBe('side');
  });

  it('reads set, collector number and count; a missing set or number becomes an empty string', () => {
    expect(deck.entries[1]).toEqual({
      name: '120 Conch Street',
      set: 'Luke',
      num: '1',
      count: 3,
      zone: 'main',
    });
    expect(deck.entries[4]).toEqual({ name: 'Plains', set: '', num: '', count: 4, zone: 'main' });
    expect(deck.entries[7]?.count).toBe(2);
  });

  it('keeps card names exactly as written, trailing spaces and underscores included', () => {
    expect(deck.entries.some((e) => e.name === 'Sol Ring  ')).toBe(true);
    expect(deck.entries.some((e) => e.name === 'Buzzer Beater_ Final Possession')).toBe(true);
  });

  it('ignores uuid and other unknown attributes', () => {
    expect(deck.entries[5]).toEqual({
      name: 'Abraham Lincoln',
      set: 'Luke',
      num: '4',
      count: 1,
      zone: 'main',
    });
  });
});

describe('parseCod: edge cases', () => {
  it('leaves bannerCard off the deck when the file has none', () => {
    const deck = parseCod(wrapDeck('<zone name="main"><card number="1" name="A"/></zone>'));
    expect(deck.bannerCard).toBeUndefined();
    expect('bannerCard' in deck).toBe(false);
    expect(deck.format).toBe('');
  });

  it('returns an empty deck for an empty or non-deck document', () => {
    const empty = { name: '', format: '', entries: [] };
    expect(parseCod('')).toEqual(empty);
    expect(parseCod('<cockatrice_carddatabase version="4"><cards/></cockatrice_carddatabase>')).toEqual(empty);
    expect(parseCod(wrapDeck('')).entries).toEqual([]);
  });

  it('matches zone names case-insensitively and falls back to main for unknown ones', () => {
    const deck = parseCod(
      wrapDeck(`
        <zone name="MAIN"><card number="1" name="A"/></zone>
        <zone name="commander"><card number="1" name="B"/></zone>
        <zone name="Tokens"><card number="1" name="C"/></zone>
        <zone name="SIDE"><card number="1" name="D"/></zone>
        <zone name="Maybeboard"><card number="1" name="E"/></zone>`),
    );
    expect(deck.entries.map((e) => [e.name, e.zone])).toEqual([
      ['A', 'main'],
      ['B', 'commander'],
      ['C', 'tokens'],
      ['D', 'side'],
      ['E', 'main'],
    ]);
  });

  it('reads a zone nested inside another zone, as in a real Commander deck file', () => {
    const deck = parseCod(
      wrapDeck(`
        <zone name="main">
          <card number="1" name="A"/>
          <zone name="Commander"><card number="1" name="Boss"/></zone>
          <card number="2" name="C"/>
        </zone>`),
    );
    expect(deck.entries.map((e) => [e.name, e.zone, e.count])).toEqual([
      ['A', 'main', 1],
      ['Boss', 'commander', 1],
      ['C', 'main', 2],
    ]);
  });

  it('reads cards that sit outside any zone as main', () => {
    const deck = parseCod(wrapDeck('<card number="2" name="Loose"/>'));
    expect(deck.entries).toEqual([entry('Loose', { count: 2 })]);
  });

  it('handles a single zone holding a single card (no arrays in the XML)', () => {
    const deck = parseCod(wrapDeck('<zone name="side"><card number="1" name="Solo" setShortName="X" collectorNumber="9"/></zone>'));
    expect(deck.entries).toEqual([{ name: 'Solo', set: 'X', num: '9', count: 1, zone: 'side' }]);
  });

  it('keeps numeric-looking names and collector numbers as strings', () => {
    const deck = parseCod(wrapDeck('<zone name="main"><card number="1" name="1996" setShortName="Luke" collectorNumber="0001"/></zone>'));
    expect(deck.entries[0]?.name).toBe('1996');
    expect(deck.entries[0]?.num).toBe('0001');
  });

  it('defaults a missing or unreadable count to 1 and drops entries with a count below 1', () => {
    const deck = parseCod(
      wrapDeck(`<zone name="main">
        <card name="NoCount"/>
        <card number="" name="EmptyCount"/>
        <card number="lots" name="WordCount"/>
        <card number="0" name="Zero"/>
        <card number="-2" name="Negative"/>
        <card number="12" name="Twelve"/>
      </zone>`),
    );
    expect(deck.entries.map((e) => [e.name, e.count])).toEqual([
      ['NoCount', 1],
      ['EmptyCount', 1],
      ['WordCount', 1],
      ['Twelve', 12],
    ]);
  });

  it('skips cards without a name', () => {
    const deck = parseCod(wrapDeck('<zone name="main"><card number="1"/><card number="1" name=""/><card number="1" name="Real"/></zone>'));
    expect(deck.entries.map((e) => e.name)).toEqual(['Real']);
  });

  it('decodes XML entities in names and trims the deck name and format', () => {
    const deck = parseCod(`<cockatrice_deck version="1">
      <deckname>  Fish &amp; Chips </deckname><format> commander </format>
      <zone name="main"><card number="1" name="Say &quot;Hi&quot; &amp; Bye"/></zone></cockatrice_deck>`);
    expect(deck.name).toBe('Fish & Chips');
    expect(deck.format).toBe('commander');
    expect(deck.entries[0]?.name).toBe('Say "Hi" & Bye');
  });

  it('ignores commented-out cards', () => {
    const deck = parseCod(wrapDeck('<zone name="main"><!-- <card number="1" name="Gone"/> --><card number="1" name="Here"/></zone>'));
    expect(deck.entries.map((e) => e.name)).toEqual(['Here']);
  });
});

describe('resolveDeck', () => {
  it('returns the entry whose name is not in the map as missing, and the rest as resolved', () => {
    const deck = parseCod(sampleXml);
    const cards = deck.entries.filter((e) => e.name !== 'Soldier').map((e) => card(e.name));
    const result = resolveDeck(deck, buildNameIndex(cards));
    expect(result.missing).toEqual([deck.entries.find((e) => e.name === 'Soldier')]);
    expect(result.resolved.map((c) => c.name)).not.toContain('Soldier');
    // 15 cards in the deck, 2 of them are the missing Soldier token.
    expect(result.resolved).toHaveLength(13);
  });

  it('repeats a card count times and keeps entry order across zones', () => {
    const a = card('A');
    const b = card('B');
    const c = card('C');
    const result = resolveDeck(
      deckOf([entry('B', { count: 2 }), entry('A'), entry('C', { zone: 'commander', count: 3 })]),
      buildNameIndex([a, b, c]),
    );
    expect(result.resolved).toEqual([b, b, a, c, c, c]);
    expect(result.resolved[0]).toBe(b);
    expect(result.missing).toEqual([]);
  });

  it('lists a missing entry once, however many copies the deck asks for', () => {
    const missing = entry('Ghost', { count: 4 });
    const result = resolveDeck(deckOf([missing, entry('A')]), buildNameIndex([card('A')]));
    expect(result.missing).toEqual([missing]);
    expect(result.missing[0]).toBe(missing);
    expect(result.resolved.map((c) => c.name)).toEqual(['A']);
  });

  it('returns nothing for an empty deck', () => {
    expect(resolveDeck(deckOf([]), new Map())).toEqual({ resolved: [], missing: [] });
  });

  it('matches the exact name first, so Sol Ring and Sol Ring with trailing spaces stay different cards', () => {
    const custom = card('Sol Ring  ', { text: 'custom' });
    const real = card('Sol Ring', { text: 'real' });
    const byName = buildNameIndex([custom, real]);
    expect(resolveDeck(deckOf([entry('Sol Ring  ')]), byName).resolved).toEqual([custom]);
    expect(resolveDeck(deckOf([entry('Sol Ring')]), byName).resolved).toEqual([real]);
  });

  it('falls back to the trimmed name when the map keys carry trailing spaces', () => {
    const custom = card('Sol Ring  ');
    const result = resolveDeck(deckOf([entry('Sol Ring')]), buildNameIndex([custom]));
    expect(result.resolved).toEqual([custom]);
    expect(result.missing).toEqual([]);
  });

  it('falls back to the trimmed name when the deck entry carries trailing spaces', () => {
    const real = card('Sol Ring');
    const result = resolveDeck(deckOf([entry('Sol Ring  '), entry(' Sol Ring')]), buildNameIndex([real]));
    expect(result.resolved).toEqual([real, real]);
    expect(result.missing).toEqual([]);
  });

  it('matches a deck entry with one trailing space to a key with two', () => {
    const custom = card('Alien Token  ');
    const result = resolveDeck(deckOf([entry('Alien Token ')]), buildNameIndex([custom]));
    expect(result.resolved).toEqual([custom]);
  });

  it('does not match names that differ in anything but surrounding whitespace', () => {
    const result = resolveDeck(deckOf([entry('Sol  Ring')]), buildNameIndex([card('Sol Ring')]));
    expect(result.resolved).toEqual([]);
    expect(result.missing).toHaveLength(1);
  });

  it('resolves every zone, tokens and side included', () => {
    const deck = deckOf([entry('A', { zone: 'tokens' }), entry('B', { zone: 'side' }), entry('C', { zone: 'commander' })]);
    const result = resolveDeck(deck, buildNameIndex([card('A'), card('B'), card('C')]));
    expect(result.resolved.map((c) => c.name)).toEqual(['A', 'B', 'C']);
  });
});

describe('buildNameIndex', () => {
  it('keys cards by their exact name, trailing spaces included', () => {
    const index = buildNameIndex([card('Sol Ring  '), card('Island')]);
    expect([...index.keys()]).toEqual(['Sol Ring  ', 'Island']);
  });

  it('keeps the first card when two share a name, so custom sets listed first win', () => {
    const custom = card('Sol Ring', { text: 'custom' });
    const real = card('Sol Ring', { text: 'real' });
    const index = buildNameIndex([custom, real]);
    expect(index.size).toBe(1);
    expect(index.get('Sol Ring')).toBe(custom);
  });
});

const cockatriceDir = process.env.COCKATRICE_DIR;

describe.skipIf(!cockatriceDir)('decks: real Cockatrice data (COCKATRICE_DIR)', () => {
  const dir = cockatriceDir ?? '';
  const exists = (...parts: string[]) => existsSync(join(dir, ...parts));
  const read = (...parts: string[]) => readFileSync(join(dir, ...parts), 'utf8');
  // Listed inside the tests: describe bodies run even when the suite is skipped.
  const listDecks = () =>
    exists('decks')
      ? readdirSync(join(dir, 'decks'))
          .filter((file) => file.toLowerCase().endsWith('.cod'))
          .sort()
      : [];

  it('reads every deck file: its name, zones and one entry for every card element', (ctx) => {
    const decks = listDecks();
    if (decks.length === 0) return ctx.skip();
    for (const file of decks) {
      const xml = read('decks', file);
      const deck = parseCod(xml);
      expect(deck.entries, file).toHaveLength((xml.match(/<card /g) ?? []).length);
      expect(deck.entries.every((e) => e.name !== '' && e.count >= 1), file).toBe(true);
      expect(deck.entries.every((e) => ['main', 'commander', 'side', 'tokens'].includes(e.zone)), file).toBe(true);
    }
  });

  it('puts a deck that names a commander zone into the commander zone', (ctx) => {
    const decks = listDecks();
    if (decks.length === 0) return ctx.skip();
    for (const file of decks) {
      const xml = read('decks', file);
      const inZone = (zone: string): number => {
        const m = new RegExp(`<zone name="${zone}"[^>]*>([\\s\\S]*?)</zone>`, 'i').exec(xml);
        return (m?.[1]?.match(/<card /g) ?? []).length;
      };
      const deck = parseCod(xml);
      if (inZone('Commander') > 0) expect(deck.entries.some((e) => e.zone === 'commander'), file).toBe(true);
      if (inZone('tokens') > 0) expect(deck.entries.some((e) => e.zone === 'tokens'), file).toBe(true);
    }
  });

  it(
    'resolves every deck card against the custom sets, cards.xml and tokens.xml, and names any that is missing',
    (ctx) => {
      const decks = listDecks();
      if (decks.length === 0 || !exists('cards.xml')) return ctx.skip();
      const custom = exists('customsets')
        ? readdirSync(join(dir, 'customsets'))
            .filter((file) => file.toLowerCase().endsWith('.xml'))
            .sort()
            .flatMap((file) => parseCardDatabase(read('customsets', file)))
        : [];
      // Custom sets first, so their cards win over a real card of the same name.
      const byName = buildNameIndex([
        ...custom,
        ...parseCardDatabase(read('cards.xml')),
        ...(exists('tokens.xml') ? parseCardDatabase(read('tokens.xml')) : []),
      ]);

      for (const file of decks) {
        const deck = parseCod(read('decks', file));
        const { resolved, missing } = resolveDeck(deck, byName);
        // A deck may name a card this folder's database lacks (a newer set, a typo): that is the
        // player's data, not a bug. It is reported by name; what must hold is that nothing is lost.
        if (missing.length > 0) {
          console.warn(`${file}: ${missing.length} card(s) are not in this Cockatrice database: ${missing.map((e) => e.name).join('; ')}`);
        }
        const wanted = deck.entries.reduce((sum, e) => sum + e.count, 0);
        const lost = missing.reduce((sum, e) => sum + e.count, 0);
        expect(resolved, file).toHaveLength(wanted - lost);
      }
    },
    120_000,
  );
});
