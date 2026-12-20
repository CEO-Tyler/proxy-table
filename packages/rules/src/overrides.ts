// Per-card overrides of how the engine reads card text (docs/RULES-ENGINE.md section 3.3).
//
// A versioned JSON file a group keeps beside its cards and shares like a deck:
//
//   { "version": 1,
//     "cards":    { "<exact card name>": { "lines": { "2": { "as": "When ~ enters, draw a card." }, "3": { "manual": true } },
//                                          "chars": { "pt": "3/3" }, "ignore": [4] } },
//     "keywords": { "<group keyword>": "When ~ dies, create a Treasure token." },
//     "typos":    { "permanant": "permanent" } }
//
// Line numbers count the card text's lines from 1. "as" rewrites a line in engine English and the
// compiler rereads it; "manual" forces "by hand"; "ir" gives the ability IR as JSON (advanced);
// "ignore" drops flavour lines. "keywords" defines invented keywords once for every card; "typos"
// adds whole-word fixes to the compiler's typo dictionary. Overrides travel with their owner's
// card data and apply only to that owner's cards, so two players' files never clash.
import type { Card } from '@proxytable/shared';
import type { AbilityIR } from './ir.js';

export const OVERRIDE_VERSION = 1;

export type LineOverride = { as: string } | { manual: true } | { ir: AbilityIR[] };

/** Printed characteristics to read differently (the text box aside). */
export interface CharOverride { pt?: string; typeLine?: string; manaCost?: string; loyalty?: string }

export interface CardOverride {
  lines?: Record<string, LineOverride>;
  chars?: CharOverride;
  ignore?: number[];
}

export interface OverrideFile {
  version: 1;
  cards?: Record<string, CardOverride>;
  keywords?: Record<string, string>;
  typos?: Record<string, string>;
}

/** Size limits: a friend group's file, never a dump. */
export const OVERRIDE_LIMITS = { cards: 5000, linesPerCard: 40, textLength: 1000, keywords: 500, typos: 2000 } as const;

export type Validation = { ok: true; value: OverrideFile; warnings: string[] } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Keys that would reach an object's prototype when assigned: never taken from a file. */
const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ABILITY_KINDS = ['keyword', 'spell', 'activated', 'triggered', 'static', 'replacement', 'deckRule', 'unread'];

/** Checks a parsed JSON value; unknown fields are reported as warnings and dropped. */
export function validateOverrides(json: unknown): Validation {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isObj(json)) return { ok: false, errors: ['the file is not a JSON object'] };
  if (json.version !== OVERRIDE_VERSION) return { ok: false, errors: ['version must be ' + OVERRIDE_VERSION + ', got ' + JSON.stringify(json.version)] };
  for (const k of Object.keys(json)) if (!['version', 'cards', 'keywords', 'typos'].includes(k)) warnings.push('unknown field "' + k + '" ignored');
  const out: OverrideFile = { version: 1 };
  const text = (v: unknown, where: string): string | null => {
    if (typeof v !== 'string') { errors.push(where + ' must be text'); return null; }
    if (v.length > OVERRIDE_LIMITS.textLength) { errors.push(where + ' is longer than ' + OVERRIDE_LIMITS.textLength + ' characters'); return null; }
    return v;
  };
  const strings = (v: unknown, where: string, limit: number): Record<string, string> | undefined => {
    if (v === undefined) return undefined;
    if (!isObj(v)) { errors.push(where + ' must be an object'); return undefined; }
    const entries = Object.entries(v);
    if (entries.length > limit) { errors.push(where + ' has more than ' + limit + ' entries'); return undefined; }
    const r: Record<string, string> = {};
    for (const [k, val] of entries) {
      if (UNSAFE_KEYS.has(k)) { warnings.push(where + ' "' + k + '" ignored'); continue; }
      const t = text(val, where + ' "' + k + '"');
      if (t !== null && k.trim() !== '') r[k] = t;
    }
    return r;
  };
  const kw = strings(json.keywords, 'keywords', OVERRIDE_LIMITS.keywords);
  if (kw) out.keywords = kw;
  const ty = strings(json.typos, 'typos', OVERRIDE_LIMITS.typos);
  if (ty) out.typos = ty;
  if (json.cards !== undefined) {
    if (!isObj(json.cards)) errors.push('cards must be an object');
    else {
      const entries = Object.entries(json.cards);
      if (entries.length > OVERRIDE_LIMITS.cards) errors.push('cards has more than ' + OVERRIDE_LIMITS.cards + ' entries');
      const cards: Record<string, CardOverride> = {};
      for (const [name, raw] of entries.slice(0, OVERRIDE_LIMITS.cards)) {
        const where = 'card "' + name + '"';
        if (UNSAFE_KEYS.has(name)) { warnings.push(where + ' ignored'); continue; }
        if (!isObj(raw)) { errors.push(where + ' must be an object'); continue; }
        const co: CardOverride = {};
        for (const k of Object.keys(raw)) if (!['lines', 'chars', 'ignore'].includes(k)) warnings.push(where + ': unknown field "' + k + '" ignored');
        if (raw.lines !== undefined) {
          if (!isObj(raw.lines)) errors.push(where + ': lines must be an object');
          else {
            const lines: Record<string, LineOverride> = {};
            const le = Object.entries(raw.lines);
            if (le.length > OVERRIDE_LIMITS.linesPerCard) errors.push(where + ': too many lines');
            for (const [n, lo] of le) {
              const lw = where + ' line ' + n;
              if (!/^[1-9]\d{0,2}$/.test(n)) { errors.push(lw + ': a line number counts from 1'); continue; }
              if (!isObj(lo)) { errors.push(lw + ' must be an object'); continue; }
              const keys = Object.keys(lo);
              if (keys.length !== 1) { errors.push(lw + ' must have exactly one of "as", "manual", "ir"'); continue; }
              if ('as' in lo) { const t = text(lo.as, lw + ' "as"'); if (t !== null) lines[n] = { as: t }; }
              else if ('manual' in lo) { if (lo.manual === true) lines[n] = { manual: true }; else errors.push(lw + ': manual must be true'); }
              else if ('ir' in lo) {
                const ir = lo.ir;
                if (!Array.isArray(ir) || !ir.every((a) => isObj(a) && typeof a.kind === 'string' && ABILITY_KINDS.includes(a.kind))) errors.push(lw + ': ir must be a list of abilities');
                else if (JSON.stringify(ir).length > 20000) errors.push(lw + ': ir is too large');
                else lines[n] = { ir: (ir as AbilityIR[]).map((a) => ({ ...a, conf: a.conf ?? 'understood' })) as AbilityIR[] };
              } else errors.push(lw + ' must have exactly one of "as", "manual", "ir"');
            }
            co.lines = lines;
          }
        }
        if (raw.chars !== undefined) {
          if (!isObj(raw.chars)) errors.push(where + ': chars must be an object');
          else {
            const ch: CharOverride = {};
            for (const [k, v] of Object.entries(raw.chars)) {
              if (!['pt', 'typeLine', 'manaCost', 'loyalty'].includes(k)) { warnings.push(where + ': unknown characteristic "' + k + '" ignored'); continue; }
              const t = text(v, where + ' ' + k);
              if (t !== null) ch[k as keyof CharOverride] = t;
            }
            co.chars = ch;
          }
        }
        if (raw.ignore !== undefined) {
          if (!Array.isArray(raw.ignore) || !raw.ignore.every((n) => Number.isInteger(n) && (n as number) >= 1 && (n as number) < 1000)) errors.push(where + ': ignore must be a list of line numbers from 1');
          else co.ignore = [...new Set(raw.ignore as number[])].sort((a, b) => a - b);
        }
        cards[name] = co;
      }
      out.cards = cards;
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, value: out, warnings };
}

/** Reads override JSON text. */
export function parseOverrides(text: string): Validation {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    return { ok: false, errors: ['not valid JSON: ' + (e instanceof Error ? e.message : String(e))] };
  }
  return validateOverrides(json);
}

/** The overrides for one card by its exact name, or undefined. */
export function cardOverride(file: OverrideFile | null | undefined, name: string): CardOverride | undefined {
  const cards = file?.cards;
  return cards && Object.hasOwn(cards, name) ? cards[name] : undefined;
}

/** An empty file. */
export function emptyOverrides(): OverrideFile {
  return { version: 1 };
}

/**
 * Two files into one; on a clash the second wins (per line, per characteristic, per keyword,
 * per typo). Ignored lines are joined. Neither input is changed.
 */
export function mergeOverrides(a: OverrideFile, b: OverrideFile): OverrideFile {
  const out: OverrideFile = { version: 1 };
  const kw = { ...(a.keywords ?? {}), ...(b.keywords ?? {}) };
  if (Object.keys(kw).length > 0) out.keywords = kw;
  const ty = { ...(a.typos ?? {}), ...(b.typos ?? {}) };
  if (Object.keys(ty).length > 0) out.typos = ty;
  const names = [...new Set([...Object.keys(a.cards ?? {}), ...Object.keys(b.cards ?? {})])];
  if (names.length > 0) {
    out.cards = {};
    for (const name of names) {
      const x = a.cards?.[name] ?? {};
      const y = b.cards?.[name] ?? {};
      const co: CardOverride = {};
      const lines = { ...(x.lines ?? {}), ...(y.lines ?? {}) };
      if (Object.keys(lines).length > 0) co.lines = lines;
      const chars = { ...(x.chars ?? {}), ...(y.chars ?? {}) };
      if (Object.keys(chars).length > 0) co.chars = chars;
      const ignore = [...new Set([...(x.ignore ?? []), ...(y.ignore ?? [])])].sort((p, q) => p - q);
      if (ignore.length > 0) co.ignore = ignore;
      out.cards[name] = co;
    }
  }
  return out;
}

/** The card with its characteristic overrides applied (the text is overridden line by line at compile time). */
export function applyCharOverrides(card: Card, file: OverrideFile | null | undefined): Card {
  const ch = cardOverride(file, card.name)?.chars;
  if (!ch) return card;
  return { ...card, ...(ch.pt !== undefined ? { pt: ch.pt } : {}), ...(ch.typeLine !== undefined ? { typeLine: ch.typeLine } : {}),
    ...(ch.manaCost !== undefined ? { manaCost: ch.manaCost } : {}), ...(ch.loyalty !== undefined ? { loyalty: ch.loyalty } : {}) };
}
