// Turning files the player picks (card database XML, a .cod deck) into a rules game, with the same
// readers the app uses. Nothing leaves the page.
import { buildNameIndex, parseCardDatabase, parseCod, type Card, type CardRef, type RulesCard } from '@proxytable/shared';
import { defKey, makeLibrary, newGame, type CardDef, type CardLibrary, type GameState, type RngState } from '@proxytable/rules';
import { deckCardData } from '../../packages/client/src/net/rulesCards.js';
import { nameKey, readSeat } from '../../packages/server/src/game/rules/cards.js';

export interface Deck {
  commanders: CardRef[];
  cards: CardRef[];
}

/** An invented deck, so the page can be tried with no files at all. */
export function practice(): { cards: Card[]; deck: Deck } {
  const card = (name: string, typeLine: string, manaCost: string, text: string, pt?: string): Card => ({
    name, typeLine, manaCost, text, mainType: typeLine.split(' — ')[0]!.split(' ').pop()!, cmc: 0, colors: [], colorIdentity: [],
    layout: 'normal', side: 'front', isToken: false, related: [], printings: [], ...(pt ? { pt } : {}),
  });
  const cards = [
    card('Forest', 'Basic Land — Forest', '', '({T}: Add {G}.)'),
    card('Practice Cub', 'Creature — Bear', '{G}', '', '1/1'),
    card('Practice Bear', 'Creature — Bear', '{1}{G}', '', '2/2'),
    card('Practice Ox', 'Creature — Ox', '{2}{G}', '', '3/3'),
    card('Practice Tonic', 'Instant', '{G}', 'You gain 3 life.'),
  ];
  const copies = (name: string, n: number): CardRef[] => Array.from({ length: n }, () => ({ name, set: '', num: '' }));
  return {
    cards,
    deck: { commanders: [], cards: [...copies('Forest', 17), ...copies('Practice Cub', 6), ...copies('Practice Bear', 7), ...copies('Practice Ox', 5), ...copies('Practice Tonic', 5)] },
  };
}

/** The files of a picked folder or picked files: card databases (custom sets first) and decks. */
export function sortFiles(files: readonly File[]): { databases: File[]; decks: File[] } {
  const path = (f: File): string => (f.webkitRelativePath || f.name).toLowerCase();
  const rank = (f: File): number => (/(^|\/)tokens\.xml$/.test(path(f)) ? 2 : /(^|\/)cards\.xml$/.test(path(f)) ? 1 : 0);
  return {
    databases: files.filter((f) => path(f).endsWith('.xml') && !/(^|\/)(spoiler|sets)\.xml$/.test(path(f))).sort((a, b) => rank(a) - rank(b)),
    decks: files.filter((f) => path(f).endsWith('.cod')).sort((a, b) => a.name.localeCompare(b.name)),
  };
}

export async function readDatabases(files: readonly File[], said: (text: string) => void): Promise<Card[]> {
  const cards: Card[] = [];
  for (const file of files) {
    said(`Reading ${file.name}…`);
    await new Promise((r) => setTimeout(r, 20));
    for (const card of parseCardDatabase(await file.text())) cards.push(card);
  }
  return cards;
}

export function readDeck(xml: string): Deck {
  const deck: Deck = { commanders: [], cards: [] };
  for (const e of parseCod(xml).entries) {
    const into = e.zone === 'commander' ? deck.commanders : e.zone === 'main' ? deck.cards : null;
    for (let i = 0; into && i < e.count; i++) into.push({ name: e.name, set: '', num: '' });
  }
  return deck;
}

/** Both players play the same deck. */
export function startGame(cards: readonly Card[], deck: Deck, seed: RngState): { state: GameState; lib: CardLibrary; missing: string[] } {
  const byName = buildNameIndex(cards);
  const data = deckCardData(deck, { byName, findCard: (ref) => byName.get(ref.name) ?? byName.get(ref.name.trim()) });
  const wire = new Map<string, RulesCard>(data.cards.map((c) => [nameKey(c.name), c]));
  const defs: CardDef[] = [];
  const decks = [0, 1].map((seat) => {
    defs.push(...readSeat(seat, wire, null).defs.values());
    const commanders = deck.commanders.map((r) => defKey(seat, r.name));
    return { commanders, cards: deck.cards.map((r) => defKey(seat, r.name)) };
  });
  const lib = makeLibrary(defs);
  const life = deck.commanders.length > 0 ? 40 : 20;
  const state = newGame(lib, { decks, settings: { startingLife: life, skipFirstDraw: true }, startingPlayer: 0 }, seed);
  return { state, lib, missing: data.missing };
}
