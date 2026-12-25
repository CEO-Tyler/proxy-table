// Card names in the table log, each made into something to point at: the enlarged card shows as it
// does for a card on the table (hoverZoom.ts). A line holds only what everyone may read, so a name
// found in it is never a hidden card. Names come from this player's own cards and the table.
import type { CardRef, CardView } from '@proxytable/shared';
import { setCardInfo } from './cards.js';
import { h } from './dom.js';
import type { Ui } from './uiTypes.js';

export interface Part {
  text: string;
  /** Set when this part is a card's name. */
  card?: true;
}

/** The longest card name looked for. */
const LONGEST = 80;
const WORD_CHAR = /[\p{L}\p{N}]/u;

/** A line cut into plain text and card names: at each word, the longest name that starts there. */
export function findNames(text: string, known: (name: string) => boolean): Part[] {
  const starts = (i: number): boolean => WORD_CHAR.test(text[i] ?? '') && !WORD_CHAR.test(text[i - 1] ?? '');
  const ends = (j: number): boolean => WORD_CHAR.test(text[j - 1] ?? '') ? !WORD_CHAR.test(text[j] ?? '') : true;
  const parts: Part[] = [];
  let plain = 0;
  for (let i = 0; i < text.length; i++) {
    if (!starts(i)) continue;
    for (let j = Math.min(text.length, i + LONGEST); j > i; j--) {
      if (!ends(j) || !known(text.slice(i, j))) continue;
      if (i > plain) parts.push({ text: text.slice(plain, i) });
      parts.push({ text: text.slice(i, j), card: true });
      plain = j;
      i = j - 1;
      break;
    }
  }
  if (plain < text.length) parts.push({ text: text.slice(plain) });
  return parts;
}

/**
 * For one drawing of the log: turns a line into text and name spans. A card on the table gives its
 * own printing, so that the same picture comes up. Players' names are left alone.
 */
export function nameLinker(ui: Pick<Ui, 'index' | 'view'>): (text: string) => (string | HTMLElement)[] {
  const onTable = new Map<string, CardRef>();
  for (const player of ui.view.players) {
    for (const zone of Object.values(player.zones ?? {}) as CardView[][]) {
      for (const card of zone) if (card.ref && !card.faceDown) onTable.set(card.ref.name, card.ref);
    }
  }
  const players = new Set(ui.view.players.map((p) => p.name));
  const known = (name: string): boolean => !players.has(name) && (onTable.has(name) || ui.index?.byName.has(name) === true);
  return (text) =>
    findNames(text, known).map((part) => {
      if (!part.card) return part.text;
      const ref = onTable.get(part.text) ?? { name: part.text, set: '', num: '' };
      const el = h('span.log-card', null, part.text);
      setCardInfo(el, { card: { iid: `log:${part.text}`, ref, faceDown: false } as CardView, zone: 'battlefield', mine: false });
      return el;
    });
}
