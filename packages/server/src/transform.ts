// The other face of a transform or meld card. The server holds no card data, so the client says
// which face to show. The original ref is kept on the card and comes back with `null`, or when the
// card leaves the battlefield.
import type { CardRef, Zone } from '@proxytable/shared';
import { cardRef } from './validate.js';

export interface Faced {
  /** What the card shows now. */
  ref: CardRef;
  /** The original face, held while another one is showing. */
  front?: CardRef;
}

export type TransformResult = { refused: string } | { changed: boolean };

/** Applies a `transform` message's `ref` to a card the sender owns, found in `zone`. */
export function transform(card: Faced, zone: Zone, raw: unknown): TransformResult {
  if (zone !== 'battlefield') return { refused: 'Only a card on your battlefield can transform.' };
  if (raw === null) return { changed: restoreFace(card) };
  const face = cardRef(raw);
  if (!face) return { refused: 'Malformed card face.' };
  card.front ??= card.ref;
  card.ref = face;
  return { changed: true };
}

/** Back to the original face; false when it was already showing. */
export function restoreFace(card: Faced): boolean {
  if (!card.front) return false;
  card.ref = card.front;
  delete card.front;
  return true;
}
