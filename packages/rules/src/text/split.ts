// Splitting normalised lines into abilities (docs/RULES-ENGINE.md section 3.2, step 2).
//
//  - One line is one ability (CR 113.2c: paragraph breaks separate abilities), except:
//  - a bullet line ("• Draw a card.") is a mode of the ability above it (CR 700.2);
//  - a line wrapped mid-sentence (it starts in lower case and the line above did not end a
//    sentence) is joined to the line above;
//  - a second trigger sentence on one line ("... . When ~ dies, ...") starts a new ability;
//  - a quotation alone on its line, with or without an attribution, is flavour, not rules.
// Keyword lists ("Flying, haste") are split by splitKeywordList, which the compiler calls once
// it knows the items are keywords. Quoted granted abilities stay inside their ability: the lexer
// makes each one a single token, read by a nested parse (grammar/kit.ts compileQuoted).
import type { NormLine } from './normalize.js';

export interface Piece {
  /** 1-based line of the card text where the ability starts. */
  line: number;
  /** The original wording, for display (several lines for a wrapped or modal ability). */
  raw: string;
  text: string;
  reminders: string[];
  label?: string;
  /** Bullet lines under it, for "Choose one —". */
  modes: string[];
  notes: string[];
}

export interface SplitResult { pieces: Piece[]; flavour: number[] }

export const BULLET = /^\s*(?:•|\*|-(?=\s))\s*/;
const QUOTE_LINE = /^"[^"]*"\s*(?:[—-]?\s*[A-Z~][\w .'~-]*)?$/;
// A second trigger sentence, or "~ enters tapped ..." written after a mana ability on the same line.
const NEW_TRIGGER = /(?<=[.!])\s+(?=(?:When(?!\s+you\s+do)|Whenever|At the beginning of)\b|~ enters tapped\b)/;

/** Lines into abilities. */
export function splitAbilities(lines: readonly NormLine[]): SplitResult {
  const pieces: Piece[] = [];
  const flavour: number[] = [];
  for (const l of lines) {
    const text = l.text;
    if (text === '') {
      // A line of reminder text alone explains the line above it, as a keyword's reminder does.
      const last = pieces[pieces.length - 1];
      if (last && l.reminders.length > 0) last.reminders.push(...l.reminders);
      continue;
    }
    if (QUOTE_LINE.test(text) && l.reminders.length === 0) { flavour.push(l.line); continue; }
    const last = pieces[pieces.length - 1];
    if (BULLET.test(text) && last) {
      last.modes.push(text.replace(BULLET, ''));
      last.raw += '\n' + l.raw;
      continue;
    }
    if (last && /^[a-z]/.test(text) && last.modes.length === 0 && !/[.:"!]$/.test(last.text) && !/^(?:flying|haste|vigilance|trample|reach|menace|lifelink|deathtouch|defender|indestructible|hexproof|shroud|flash|prowess|first strike|double strike|ward|equip|crew)\b/i.test(text)) {
      last.text += ' ' + text;
      last.raw += '\n' + l.raw;
      last.reminders.push(...l.reminders);
      continue;
    }
    const parts = text.split(NEW_TRIGGER).map((p) => p.trim()).filter((p) => p !== '');
    parts.forEach((p, k) => {
      const piece: Piece = { line: l.line, raw: l.raw, text: p, reminders: k === 0 ? [...l.reminders] : [], modes: [], notes: k === 0 ? [...l.notes] : [] };
      if (k === 0 && l.label !== undefined) piece.label = l.label;
      pieces.push(piece);
    });
  }
  return { pieces, flavour };
}

/**
 * The items of a keyword list ("Flying, vigilance, ward {2}", "Menace and haste"), or null when
 * any item is not a keyword by isKeyword. Commas inside braces do not split.
 */
export function splitKeywordList(text: string, isKeyword: (item: string) => boolean): string[] | null {
  const body = text.replace(/[.;]\s*$/, '').trim();
  if (body === '') return null;
  const items: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of body) {
    if (ch === '{') depth++;
    if (ch === '}') depth = Math.max(0, depth - 1);
    if ((ch === ',' || ch === ';') && depth === 0) { items.push(cur); cur = ''; continue; }
    cur += ch;
  }
  items.push(cur);
  const out = items.flatMap((x) => x.trim().replace(/^and\s+/i, '').split(/\s+and\s+(?=[a-z])/i)).map((x) => x.trim()).filter((x) => x !== '');
  if (out.length === 0) return null;
  return out.every(isKeyword) ? out : null;
}
