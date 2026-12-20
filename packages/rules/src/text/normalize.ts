// Normalising card text before it is read (docs/RULES-ENGINE.md section 3.2, step 1).
//
// Per line: plain quotes and dashes; reminder text set aside (not discarded: compile.ts uses it as
// the definition of a keyword it does not know); the typo dictionary; "enters the battlefield" to
// "enters"; the card's own name, short forms of it and "this creature" to "~" (CR 201.5); a
// flavour-name label before a dash dropped (CR 207.2c ability words have no rules meaning).
// The original line is kept beside the result for display (Span.text).
import type { TypoRule } from './typos.js';
import { TYPOS } from './typos.js';
import { KNOWN_SUBTYPES, RULES_WORDS } from './grammar/vocab.js';

export interface NormContext {
  name: string;
  /** Subtypes of the card's type line, which are never short self-names. */
  subtypes?: readonly string[];
  /** Typo rules added by the group's override file. */
  typos?: readonly TypoRule[];
}

export interface NormLine {
  /** 1-based line number in the card text. */
  line: number;
  raw: string;
  text: string;
  reminders: string[];
  /** A flavour name or ability word dropped from the front ("Label — When ..."). */
  label?: string;
  /** What normalising changed that a person may want to know: typos fixed. */
  notes: string[];
}

/** Curly quotes, dashes, minus signs, odd spaces. */
export function plainCharacters(s: string): string {
  return s
    .replace(/[\u{2018}\u{2019}\u{201B}\u{2032}]/gu, "'")
    .replace(/[\u{201C}\u{201D}\u{201E}\u{2033}]/gu, '"')
    .replace(/[\u{2013}\u{2014}\u{2015}\u{2012}]/gu, '—')
    .replace(/\s--\s/g, ' — ')
    .replace(/\u{2212}/gu, '-')
    .replace(/[\u{A0}\u{2009}\u{202F}\t]/gu, ' ')
    .replace(/[\u{B7}\u{2022}]/gu, '•');
}

/**
 * Takes reminder text out (CR 207.2a): innermost parentheses first, so nested ones go too (the
 * rule manaSources.ts cleanLine uses). An unclosed "(" runs to the end of the line.
 */
export function takeReminders(s: string): { text: string; reminders: string[] } {
  const found: string[][] = [];
  let out = s;
  for (let depth = 0; depth < 6; depth++) {
    const level: string[] = [];
    const next = out.replace(/\(([^()]*)\)/g, (_m, inner: string) => {
      level.push(inner.trim());
      return ' ';
    });
    if (next === out) break;
    found.push(level);
    out = next;
  }
  const open = out.indexOf('(');
  const tail: string[] = [];
  if (open >= 0) {
    tail.push(out.slice(open + 1).trim());
    out = out.slice(0, open);
  }
  // The outermost reminder is the one that explains the line; nested ones are inside it already.
  const outer = found.length > 0 ? (found[found.length - 1] as string[]) : [];
  return { text: out, reminders: [...outer, ...tail].filter((r) => r !== '') };
}

const escapeRe = (s: string): string => s.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&');
const wordRe = (phrase: string, flags = 'gi'): RegExp =>
  new RegExp("(?<![A-Za-z0-9'])" + escapeRe(phrase).replace(/\s+/g, '\\s+') + '(?![A-Za-z0-9])', flags);

/** Applies typo rules; gives the notes of those that changed something. */
export function applyTypos(s: string, rules: readonly TypoRule[]): { text: string; notes: string[] } {
  let out = s;
  const notes: string[] = [];
  for (const r of rules) {
    let rx: RegExp;
    try {
      rx = r.kind === 'word' ? wordRe(r.find) : new RegExp(r.find, 'gi');
    } catch {
      continue;
    }
    const next = out.replace(rx, r.replace);
    if (next !== out) {
      if (r.kind === 'word' && r.why === 'spelling') notes.push('read "' + r.find + '" as "' + r.replace + '"');
      out = next;
    }
  }
  return { text: out, notes };
}

/**
 * True when short is the name cut at a title break: "Copperwing" for "Copperwing_ Sky Courier",
 * "Jace" for "Jace, the Mind Sculptor". The same rule as manaSources.ts isNameCutAtTitleBreak.
 */
export function isNameCutAtTitleBreak(name: string, short: string): boolean {
  if (short === '' || !name.startsWith(short)) return false;
  return /^(?:[,_:;]|\s[—–-]\s)/.test(name.slice(short.length));
}

const OBJECT_WORDS = ['creature', 'artifact', 'enchantment', 'land', 'permanent', 'card', 'spell', 'equipment', 'aura',
  'vehicle', 'token', 'planeswalker', 'saga', 'battle', 'instant', 'sorcery', 'artifact creature', 'legendary creature']
  .sort((a, b) => b.length - a.length);
const NEVER_SHORT = new Set([...RULES_WORDS, ...KNOWN_SUBTYPES.map((s) => s.toLowerCase()), 'the', 'of', 'card', 'lord', 'king', 'queen', 'sir', 'lady']);

/** How a card's text may name the card: exact names, short forms, and the name's words. */
export interface SelfNames { exact: string[]; short: string[]; words: string[] }

/** The ways the text may name its own card: full names any case, short forms capitalised only. */
export function selfNames(rawName: string, subtypes: readonly string[] = []): SelfNames {
  const name = plainCharacters(rawName).replace(/\s+/g, ' ').trim();
  const exact = new Set<string>();
  const add = (s: string): void => { const t = s.trim(); if (t.length >= 2) exact.add(t); };
  add(name);
  // File names stand "_" in for ":" or ",".
  if (name.includes('_')) { add(name.replace(/\s*_\s*/g, ', ')); add(name.replace(/\s*_\s*/g, ': ')); }
  const noParen = name.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  add(noParen);
  for (const m of name.matchAll(/\(([^)]*)\)/g)) add(m[1] ?? '');
  const noDigit = noParen.replace(/\s+\d+$/, '');
  add(noDigit);
  add(noDigit.replace(/\s+card$/i, ''));
  const cut = /^(.+?)(?:[,_:;]|\s[—–-]\s)/.exec(noDigit);
  if (cut && isNameCutAtTitleBreak(noDigit, cut[1] as string)) add(cut[1] as string);
  if (/^the\s/i.test(noDigit)) add(noDigit.replace(/^the\s+/i, ''));
  const base = cut ? (cut[1] as string) : noDigit;
  // Leading words of a long name: "Darth Vader" for "Darth Vader Sith Lord".
  const bw = base.split(/\s+/);
  for (let k = 2; k < bw.length; k++) add(bw.slice(0, k).join(' '));
  const words = base.split(/\s+/).filter((x) => /^[A-Z][A-Za-z'-]+$/.test(x));
  const own = new Set(subtypes.map((s) => s.toLowerCase()));
  const short = new Set<string>();
  if (base.split(/\s+/).length >= 2) {
    for (const cand of [words[0], words[words.length - 1]]) {
      if (!cand || cand.length < 4) continue;
      const lower = cand.toLowerCase();
      if (NEVER_SHORT.has(lower) || own.has(lower) || exact.has(cand)) continue;
      short.add(cand);
    }
  }
  const byLength = (a: string, b: string): number => b.length - a.length;
  const nameWords = [...new Set(name.toLowerCase().split(/[^a-z0-9'-]+/).filter((x) => x.length >= 2 && !RULES_WORDS.has(x) || ['of', 'the'].includes(x)))];
  return { exact: [...exact].sort(byLength), short: [...short].sort(byLength), words: nameWords };
}

/** Words of the card's name standing next to "~" are part of the same reference. */
function absorbNameWords(s: string, words: readonly string[]): string {
  const isNameWord = (w: string): boolean => words.includes(w.toLowerCase());
  const toks = s.split(/(\s+|,(?=\s))/);
  for (let i = 0; i < toks.length; i++) {
    if (toks[i] !== '~') continue;
    // Forward: ", Child of the Force" or " Vader".
    let j = i + 1;
    let last = i;
    while (j < toks.length) {
      const t = toks[j] as string;
      if (t === '' || /^\s+$/.test(t) || t === ',') { j++; continue; }
      if (/^[A-Z][\w'-]*$/.test(t) && isNameWord(t) || (/^(?:of|the)$/.test(t) && isNameWord(t))) { last = j; j++; continue; }
      break;
    }
    // A comma is taken only when a name word follows it.
    for (let k = i + 1; k <= last; k++) toks[k] = '';
    // Backward: "Darth ~".
    let b = i - 1;
    while (b >= 0) {
      const t = toks[b] as string;
      if (t === '' || /^\s+$/.test(t)) { b--; continue; }
      if (/^[A-Z][\w'-]*$/.test(t) && isNameWord(t) && !/^(?:When|Whenever|At|If|As)$/.test(t)) { toks[b] = ''; b--; continue; }
      break;
    }
  }
  return toks.join('').replace(/\s{2,}/g, ' ');
}

/** Replaces self-references with "~" (CR 201.5): names, "this creature" and the like, pronouns. */
export function replaceSelf(s: string, names: SelfNames): string {
  let out = s;
  for (const n of names.exact) out = out.replace(wordRe(n), '~');
  // A short form at the very start followed by a colon is a keyword being defined ("Leech: When ~
  // ..." on a card named Leech Bat), not the card naming itself.
  for (const n of names.short) {
    out = out.replace(wordRe(n, 'g'), (hit: string, ...rest: unknown[]) => {
      const at = rest[rest.length - 2] as number;
      const src = rest[rest.length - 1] as string;
      const lineStart = at === 0 || src[at - 1] === '\n';
      if (lineStart && src[at + hit.length] === ':') return hit;
      // A line that is nothing but the word is a keyword line, not a sentence about the card.
      const lineEnd = at + hit.length === src.length || src[at + hit.length] === '\n';
      return lineStart && lineEnd ? hit : '~';
    });
  }
  for (const o of OBJECT_WORDS) out = out.replace(wordRe('this ' + o), '~');
  // What is left of a longer name next to "~" ("~ Vader", "Darth ~", "~, Child of ~") goes too.
  if (names.words.length > 0) out = absorbNameWords(out, names.words);
  // "the ~" and "~ ~" from a name used with its article or twice over.
  out = out.replace(/\bthe ~/gi, '~').replace(/~(?:\s*,?\s+~)+/g, '~');
  // Pronouns in a self-reference position (the group writes "him" and "her" for the card).
  out = out.replace(/\b(?:him|her)self\b/gi, 'itself').replace(/\bhis\b/gi, "~'s").replace(/\b(?:he|she)\b/gi, '~').replace(/\b(?:him|her)\b/gi, '~');
  return out;
}

const KEYWORD_WITH_DASH = /^(?:ward|equip|choose|suspend|kicker|escape|cycling|flashback|crew|enchant|protection|level|channel|bestow)\b/i;

/**
 * Drops a flavour name or ability word in front of a dash: "Mamba Mode — When ~ attacks, ..."
 * (CR 207.2c). Not "Choose one —" and not a keyword with its cost after a dash ("Ward—Pay 3 life").
 */
export function stripLabel(s: string): { text: string; label?: string } {
  const m = /^([^.:"{}—•]{1,60}?)\s*—\s*(\S.*)$/.exec(s) ?? /^([^.:"{}—•]{1,60}?)\s+-\s+(\S.*)$/.exec(s);
  if (!m) {
    // A label with no dash, before a trigger word: "Big Moment Whenever ~ attacks, ...".
    const t = /^((?:[A-Z0-9][\w'&-]*\s+){1,6})(?=(?:When|Whenever|At the beginning of)\b)(.*)$/.exec(s);
    if (t && !/^(?:When|Whenever|At)\b/.test(s)) return { text: t[2] as string, label: (t[1] as string).trim() };
    return { text: s };
  }
  const label = (m[1] as string).trim();
  if (label === '' || KEYWORD_WITH_DASH.test(label) || label.split(/\s+/).length > 8) return { text: s };
  if (/^(?:[+-]?\d+|~)$/.test(label)) return { text: s };
  return { text: m[2] as string, label };
}

/** Normalises one line. */
export function normalizeLine(raw: string, ctx: NormContext, line = 1): NormLine {
  const rules = [...TYPOS, ...(ctx.typos ?? [])];
  const plain = plainCharacters(raw);
  const { text: noReminder, reminders } = takeReminders(plain);
  const names = selfNames(ctx.name, ctx.subtypes ?? []);
  // Word typos first ("this creautre"), then the self-name, then the punctuation patterns that look for "~".
  const words = applyTypos(noReminder, rules.filter((r) => r.kind === 'word'));
  // A flavour label is cut before the self-name is replaced, since a label may share words with the
  // name ("Moonlit Feast — ..." on a card named "Moonlit Feast Keeper").
  const early = stripLabel(words.text.trim());
  const labelled = early.label !== undefined
    ? { text: replaceSelf(early.text, names).trim(), label: early.label }
    : stripLabel(replaceSelf(words.text, names).trim());
  let label = labelled.label;
  const pats = applyTypos(labelled.text, rules.filter((r) => r.kind === 'pattern'));
  const typo = { text: pats.text, notes: [...words.notes, ...pats.notes] };
  let text = typo.text;
  // A label after a loyalty or other cost: "+1: Name — Draw a card."
  const costLabel = /^([^:"]{1,40}:\s*)(.*)$/.exec(text);
  if (costLabel && label === undefined) {
    const inner = stripLabel((costLabel[2] as string).trim());
    if (inner.label !== undefined) { text = (costLabel[1] as string) + inner.text; label = inner.label; }
  }
  text = text.replace(/\s+/g, ' ').replace(/\s+([.,:;])/g, '$1').replace(/([.,;])(?=[A-Za-z~{])/g, '$1 ').trim();
  const out: NormLine = {
    line, raw, text,
    reminders: reminders.map((r) => applyTypos(replaceSelf(r, names), rules).text),
    notes: typo.notes,
  };
  if (label !== undefined) out.label = label;
  return out;
}

/** Normalises every line of a card's text. */
export function normalizeText(text: string, ctx: NormContext): NormLine[] {
  return text.split(/\r?\n/).map((raw, k) => normalizeLine(raw, ctx, k + 1));
}
