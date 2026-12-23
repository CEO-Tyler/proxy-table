// Anchor words: "As ~ enters, choose Dawn or Dusk." followed by "Dawn — ..." and "Dusk — ..."
// lines. Each such line is an ability the permanent has only while its word is the one that was
// chosen (CR 614.12b, 607.2d). The engine does not remember that choice yet, so a line labelled
// with a word the card itself offers for choosing is never read as an ability that simply applies:
// it stays partial, and its controller confirms it or carries it out by hand.
import type { AbilityIR } from '../ir.js';

const OFFER = /\bchoose ([A-Z][\w'’-]*(?: [A-Z][\w'’-]*)*)(?:, ([A-Z][\w'’-]*(?: [A-Z][\w'’-]*)*),?)? or ([A-Z][\w'’-]*(?: [A-Z][\w'’-]*)*)\s*\./g;

/** The words a card's text offers to choose between ("choose Dawn or Dusk."), in lower case. */
export function anchorWords(cardText: string): string[] {
  const out: string[] = [];
  for (const m of cardText.matchAll(OFFER)) for (const w of [m[1], m[2], m[3]]) if (w !== undefined) out.push(w.toLowerCase());
  return out;
}

/** The abilities read from a line, kept partial when the line's label is one of the card's anchor words. */
export function anchored(made: AbilityIR[], label: string | undefined, cardText: string): AbilityIR[] {
  if (label === undefined || !anchorWords(cardText).includes(label.trim().toLowerCase())) return made;
  const why = 'this ability exists only while "' + label.trim() + '" is the word that was chosen (an anchor word); the engine does not follow that choice yet';
  return made.map((a) => (a.kind === 'unread' || a.conf !== 'understood' ? a : { ...a, conf: 'partial' as const, why }));
}
