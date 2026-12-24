// The testing screen's "plug in a deck": read a real deck list and show the challenges it gets.
// The card table (name, colours, types) is written into the page by scripts/build-xp.mjs.
import { capFor, deal, parseCod, parseDeckText, profileOf, setDeck, TEMPLATES, templateOf, textOf, type CardRef, type Challenge, type DeckProfile } from '@proxytable/shared';
import { changeLocal, profile as progress } from './profile.js';
import { button, make } from './ui.js';

type Info = { colorIdentity: string[]; typeLine: string };
const TYPES: Record<string, string> = { c: 'creature', i: 'instant', s: 'sorcery', a: 'artifact', e: 'enchantment', p: 'planeswalker', l: 'land' };

/** Lower-cased name to card. One line a card: name, colour letters, type letters. */
function cardTable(): Map<string, Info> {
  const out = new Map<string, Info>();
  for (const line of (document.getElementById('card-table')?.textContent ?? '').split('\n')) {
    const [name, colors = '', types = ''] = line.split('\t');
    if (name) out.set(name.toLowerCase(), { colorIdentity: [...colors], typeLine: [...types].map((t) => TYPES[t]).join(' ') });
  }
  return out;
}

/** The names and copies in a .cod file or a pasted list, sideboards left out. */
function readDeck(text: string): { name: string; cards: { name: string; count: number }[] } {
  const playing = (zone: string): boolean => zone === 'main' || zone === 'commander';
  if (text.trimStart().startsWith('<')) {
    const deck = parseCod(text);
    return { name: deck.name, cards: deck.entries.filter((e) => playing(e.zone)) };
  }
  const deck = parseDeckText(text);
  return { name: deck?.name ?? '', cards: deck?.entries.filter((e) => playing(e.zone)) ?? [] };
}

export function deckTester(): HTMLElement {
  const card = make('section', 'pg-card');
  let table: Map<string, Info> | null = null;
  let deck: DeckProfile | null = null;

  const file = make('input');
  file.type = 'file';
  file.accept = '.cod,.txt';
  const paste = make('textarea', 'pg-paste');
  paste.rows = 6;
  paste.placeholder = 'Or paste a deck list here:\n4 Lightning Bolt\n4 Llanowar Elves';
  const level = make('input');
  level.type = 'number';
  level.min = '1';
  level.value = String(Math.max(2, progress().level));
  const summary = make('p', 'pg-dim');
  const list = make('ul');

  /** A handful of what this deck could be dealt at the chosen level. */
  function show(): void {
    if (!deck) return;
    const at = Math.max(1, Number(level.value) || 1);
    const dealt: Challenge[] = [];
    for (let set = 0; set < 3; set++) {
      const board: Challenge[] = [];
      for (let slot = 0; slot < 3; slot++) board.push(deal(slot, board, deck, Math.random, at));
      dealt.push(...board);
    }
    // Card challenges are a small part of the pool, so some are always shown here.
    const own = TEMPLATES.filter((t) => t.metric === 'card' && t.xp <= capFor(at));
    for (const name of [...deck.cards].sort(() => Math.random() - 0.5).slice(0, 4)) {
      const t = own[Math.floor(Math.random() * own.length)];
      if (t) dealt.push({ key: '', template: t.id, card: name, progress: 0 });
    }
    list.replaceChildren(...dealt.map((c) => make('li', '', `${textOf(c)} · +${templateOf(c)!.xp.toLocaleString('en-US')} XP`)));
  }

  function use(text: string, fallback: string): void {
    table ??= cardTable();
    list.replaceChildren();
    deck = null;
    if (!table.size) {
      summary.textContent = 'This page was built without a card database, so deck lists cannot be read.';
      return;
    }
    let read: ReturnType<typeof readDeck>;
    try {
      read = readDeck(text);
    } catch {
      summary.textContent = 'That file could not be read as a deck.';
      return;
    }
    const find = (name: string): Info | undefined => table!.get(name.toLowerCase()) ?? table!.get(name.split(' // ')[0]!.toLowerCase());
    const refs = read.cards.flatMap((e) => Array.from({ length: e.count }, () => ({ name: e.name }) as CardRef));
    const known = refs.filter((r) => find(r.name));
    const unknown = [...new Set(refs.filter((r) => !find(r.name)).map((r) => r.name))];
    if (!known.length) {
      summary.textContent = 'No cards in that list were found.';
      return;
    }
    deck = profileOf(read.name.trim() || fallback, known, { byName: { get: find } });
    const chosen = deck;
    changeLocal((p) => setDeck(p, chosen));
    const types = Object.entries(deck.types).map(([kind, n]) => `${n} ${kind}`);
    summary.textContent = `${deck.name}: ${known.length} of ${refs.length} cards read · colours ${deck.colors.join(' ')} · ${types.join(', ')}${unknown.length ? ` · not found: ${unknown.slice(0, 8).join(', ')}` : ''}`;
    show();
  }

  file.addEventListener('change', () => {
    const chosen = file.files?.[0];
    if (chosen) void chosen.text().then((text) => use(text, chosen.name.replace(/\.\w+$/, '')));
    file.value = '';
  });
  level.addEventListener('change', show);

  const row = (...parts: (Node | string)[]): HTMLElement => {
    const el = make('div', 'pg-controls');
    el.append(...parts);
    return el;
  };
  card.append(make('h2', '', 'Try your own deck'), row('Deck file', file), paste, row(button('st-btn primary', 'Use pasted list', () => use(paste.value, 'Pasted deck')), 'Preview at level', level, button('st-btn', 'Show another set', show)), summary, list);
  return card;
}
