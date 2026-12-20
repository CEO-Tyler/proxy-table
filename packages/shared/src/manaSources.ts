// Mana source parser: what mana does one tap of this card produce?
// Pure string logic, browser-safe (no Node APIs).
//
// The custom sets are written by hand, so the wording of a mana ability varies:
// "{T}: Add {C}.", "{T} Add {R}, {W}, or {U}", "{T}Add {W}, {U}, {R}", "{T} for {B}",
// "{T}: add {B}", "{T}: Add {W}, {U}or {B}", "Add {R}{W}, {W}{U} or {U}{R}" and so on.
//
// What a profile promises. `known` lists mana that one plain tap really produces: every
// choice is available, none is invented. An extra ability that cannot be modelled (it costs
// mana or a sacrifice of another permanent, or restricts what the mana may pay for) is left
// out rather than guessed, so a known list may be short but is never too generous. A card
// whose only mana ability cannot be modelled is `unknown`, so the UI can say "check manually".

import type { Color } from './manaCost.js';
import type { Card } from './types.js';

/** Mana produced by one tap, e.g. `['W']` for {W} or `['C', 'C']` for {C}{C}. */
export type ManaChoice = (Color | 'C')[];

export type SourceProfile =
  /**
   * `partial`: the card has another mana ability that could not be modelled, so a tap may make more
   * than `choices` says. The listed mana is real; what is missing is only extra.
   */
  | { kind: 'known'; choices: ManaChoice[]; partial?: true }
  | { kind: 'unknown' }
  | { kind: 'none' };

type Mana = Color | 'C';

const ANY_COLOR: readonly Color[] = ['W', 'U', 'B', 'R', 'G'];

/** Basic land subtypes, and Wastes, which the sets treat the same way. */
const BASIC_LAND_MANA: Readonly<Record<string, Mana>> = {
  plains: 'W',
  island: 'U',
  swamp: 'B',
  mountain: 'R',
  forest: 'G',
  wastes: 'C',
};

/** A generic symbol such as {2} adds that many colorless mana; larger numbers are not credible. */
const MAX_GENERIC = 20;

// --- Cleaning the rules text -------------------------------------------------------------

/**
 * Drops text that is not this card's own ability: reminder text in parentheses (a Treasure's
 * "(It's an artifact with "{T}, Sacrifice this token: Add...")") and quoted abilities granted to
 * something else. An opening quote with no closing one runs to the end of the line.
 */
function cleanLine(line: string): string {
  let out = line;
  // Innermost parentheses first, so nested reminder text goes too. One pass per nesting level.
  for (let i = 0; i < 4; i++) {
    const next = out.replace(/\([^()]*\)/g, ' ');
    if (next === out) break;
    out = next;
  }
  out = out.replace(/[“"][^”"]*(?:[”"]|$)/g, ' ');
  // Modal bullets ("• {T} Add {R}") are ordinary abilities once the bullet is gone.
  out = out.replace(/^\s*(?:[•·*]|-(?=\s))\s*/, '');
  return out.trim();
}

// --- Reading the mana an ability adds ----------------------------------------------------

/** One brace symbol of an Add clause: {W}, {C}, or a generic {N}. Anything else is unreadable. */
function braceMana(content: string): Mana[] | null {
  const t = content.trim().toUpperCase();
  if (t === 'W' || t === 'U' || t === 'B' || t === 'R' || t === 'G' || t === 'C') return [t];
  if (/^\d{1,3}$/.test(t)) {
    const n = Number(t);
    if (n >= 1 && n <= MAX_GENERIC) return Array.from({ length: n }, (): Mana => 'C');
  }
  return null;
}

function isBareManaLetter(ch: string): ch is Mana {
  return ch === 'W' || ch === 'U' || ch === 'B' || ch === 'R' || ch === 'G' || ch === 'C';
}

/**
 * Reads a list such as `{W}, {U}or {B}`, `{R}{W}, {W}{U} or {U}{R}`, `{W} and {U}` or `G or W`
 * into choices. Comma, "or" and "/" separate alternatives; "and" and adjacency join the mana of
 * one alternative. Mixing "and" with alternatives is ambiguous, so it is refused. Anything the
 * reader does not recognise (extra words, hybrid or snow symbols) makes the whole clause null.
 */
function parseSymbolList(body: string): ManaChoice[] | null {
  const options: ManaChoice[] = [];
  let current: Mana[] = [];
  let sawAnd = false;
  let sawSymbol = false;
  const flush = (): void => {
    if (current.length > 0) {
      options.push(current);
      current = [];
    }
  };

  let i = 0;
  while (i < body.length) {
    const ch = body.charAt(i);
    if (/\s/.test(ch)) {
      i += 1;
    } else if (ch === '{') {
      const end = body.indexOf('}', i);
      if (end < 0) return null;
      const mana = braceMana(body.slice(i + 1, end));
      if (!mana) return null;
      current.push(...mana);
      sawSymbol = true;
      i = end + 1;
    } else if (ch === ',' || ch === '/') {
      flush();
      i += 1;
    } else if (/^or\b/i.test(body.slice(i, i + 3))) {
      flush();
      i += 2;
    } else if (/^and\b/i.test(body.slice(i, i + 4))) {
      sawAnd = true;
      i += 3;
    } else if (isBareManaLetter(ch) && !/[A-Za-z]/.test(body.charAt(i + 1))) {
      current.push(ch);
      sawSymbol = true;
      i += 1;
    } else {
      return null;
    }
  }
  flush();
  if (!sawSymbol || options.length === 0) return null;
  if (sawAnd && options.length > 1) return null;
  return options;
}

const COUNT_WORDS: Readonly<Record<string, number>> = { one: 1, two: 2, three: 3 };

/**
 * "one mana of any color", "mana of any color", "two mana of any one color", and "one mana of any
 * color in your commander's color identity" (Command Tower, Arcane Signet). The last one needs
 * the identity; without it the clause stays unreadable.
 */
function parseAnyColor(body: string, identity: readonly Color[] | undefined): ManaChoice[] | null {
  const m = /^(?:(one|a single|two|three)\s+)?mana\s+of\s+any\s+(one\s+)?colou?r(\s+in\s+your\s+commanders?(?:['’]s?)?\s+colou?r\s+identity)?$/i.exec(body.trim());
  if (!m) return null;
  const colors = m[3] ? identity : ANY_COLOR;
  if (!colors) return null;
  const word = (m[1] ?? 'one').toLowerCase();
  const count = word === 'a single' ? 1 : (COUNT_WORDS[word] ?? 1);
  // "two mana of any color" would be any mix of colors; only "any one color" is a clean choice.
  if (count > 1 && !m[2]) return null;
  return colors.map((c): ManaChoice => Array.from({ length: count }, () => c));
}

/**
 * What follows "Add": the mana, with filler words people write around it ("one {G}", "{G} mana",
 * "... to your mana pool"). Null when unreadable.
 */
function parseAddClause(clause: string, identity: readonly Color[] | undefined): ManaChoice[] | null {
  const body = clause
    .replace(/\s+to your (?:mana )?pool\s*$/i, '')
    .replace(/^(?:one|a|an)\s+(?=\{)/i, '')
    .replace(/(?<=[}\w])\s+mana\s*$/i, '')
    .trim();
  if (body === '') return null;
  return parseAnyColor(body, identity) ?? parseSymbolList(body);
}

// --- Reading one ability line ------------------------------------------------------------

/**
 * Ways an Add clause can be limited or changed by the sentences after it: a conditional upgrade
 * ("... add {C}{C} instead"), a restriction on what the mana may pay for ("Spend this mana only
 * to cast...", "This mana can't be spent to cast creature spells") or on when the ability may be
 * used ("Activate only if you control a Mountain", "Activate only during your turn"). Any
 * "only" or "activate" after the mana counts: unsure means unknown, not a too-generous source.
 */
const CHANGED_BY_CONDITION = /\binstead\b/i;
const RESTRICTED_MANA = /\bonly\b|\bactivate\b|\bcan(?:\s?not|['’]?t) be (?:spent|used|paid)\b/i;

/** A line that talks about adding mana (not "add a counter", not "mana value"). */
const ADDS_MANA = /\badd\b[^\n]*(?:\{[^}]*\}|\bmana\b(?!\s+(?:value|cost|abilit))|\bany colou?r\b)/i;
/** The same with bare capital letters ("Add G or W"); case matters so "Add a counter" stays out. */
const ADDS_BARE_MANA = /\b[Aa]dd\s+[WUBRGC]\b/;

function mentionsAddedMana(text: string): boolean {
  return ADDS_MANA.test(text) || ADDS_BARE_MANA.test(text);
}

/** "{T}", "T", "Tap", or "Tap this land". */
const TAP_COST = /^(?:\{t\}|t|tap(?:\s+(?:(?:this|it|itself)\b.*|~.*))?)$/i;

/**
 * True when `short` is the card name cut at a title break: "Grand Canyon" for "Grand Canyon_ Sunset
 * Awakened", "Jace" for "Jace, the Mind Sculptor". Cutting at a plain space ("Food" for "Food Chain")
 * is not a name, it is another object.
 */
function isNameCutAtTitleBreak(name: string, short: string): boolean {
  if (short === '' || !name.startsWith(short)) return false;
  return /^(?:[,_:;]|\s[—–-]\s)/.test(name.slice(short.length));
}

/**
 * Is the object of "Sacrifice ..." the card itself? Only "this <thing>", "~", "it" and the card's own
 * name count (custom names are long, "Grand Canyon_ Sunset Awakened", and the text shortens them
 * to "Grand Canyon"). "this artifact and a creature" is two things. Everything else ("enchanted land", "creatures you control", "Treasures")
 * may be another permanent, so the ability is not a plain tap.
 */
function sacrificesSelf(object: string, name: string): boolean {
  const o = object.trim().toLowerCase().replace(/\.+$/, '');
  if (o === '') return false;
  if (/^(?:~|it|itself)$/.test(o)) return true;
  // "this land", "this artifact": one thing, with no second object joined on.
  if (/^this\b/.test(o)) return !/[,&]|\b(?:and|or|and\/or|plus|another|other|with)\b/.test(o);
  const n = name.trim().toLowerCase();
  return o === n || isNameCutAtTitleBreak(n, o);
}

/**
 * True when the cost is only tapping, optionally with sacrificing the card itself (a Treasure's
 * "{T}, Sacrifice this artifact"). Mana, life, discards or other permanents make it not plain.
 */
function isPlainCost(cost: string, name: string): boolean {
  const parts = cost
    .split(',')
    .map((p) => p.trim())
    .filter((p) => p !== '');
  if (parts.length === 0) return false;
  for (const part of parts) {
    if (TAP_COST.test(part)) continue;
    const sac = /^sacrifice\s+(.+)$/i.exec(part);
    if (sac && sacrificesSelf(sac[1] ?? '', name)) continue;
    return false;
  }
  return true;
}

/** "Add" / "for" followed by the mana: `Add {R}`, and the "{T} for {B}" shorthand. */
const ADD_OR_FOR = String.raw`(?:add\b|for(?=\s*\{))`;
const STARTS_WITH_ADD = new RegExp(String.raw`^(${ADD_OR_FOR}.*)$`, 'i');
/** An ability with no colon: "{T} Add {R}", "{T}Add {W}", "{T} for {B}", "Tap this land for {G}". */
const COLONLESS_TAP_ADD = new RegExp(
  String.raw`^(?:\{t\}|tap(?:\s+(?:(?:this|it)(?:\s+\w+)?|~))?)[\s,—–-]*(?:to\s+)?(${ADD_OR_FOR}.*)$`,
  'i',
);

/** Text that starts at "Add"/"for": is it about mana, rather than "Add X +1 +1 counters"? */
function addsMana(addText: string): boolean {
  return /^for\b/i.test(addText) || mentionsAddedMana(addText);
}

type LineResult =
  /** A tap ability that reliably produces these choices. */
  | { kind: 'plain'; choices: ManaChoice[] }
  /** A mana ability, but one this parser cannot model. */
  | { kind: 'unmodelled' }
  /** Nothing about mana sources. */
  | { kind: 'none' };

const NONE_LINE: LineResult = { kind: 'none' };
const UNMODELLED_LINE: LineResult = { kind: 'unmodelled' };

/** `addText` starts at "Add" (or "for"): read the mana, then check the sentences after it. */
function readAdd(addText: string, costIsPlain: boolean, identity: readonly Color[] | undefined): LineResult {
  if (!addsMana(addText)) return NONE_LINE;
  const rest = addText.replace(/^(?:add|for)\s*/i, '');
  const stop = rest.search(/[.;]/);
  const clause = stop < 0 ? rest : rest.slice(0, stop);
  const after = stop < 0 ? '' : rest.slice(stop + 1);

  const choices = parseAddClause(clause, identity);
  if (!choices) return UNMODELLED_LINE;
  // "If you control a Command Mine, add two ... instead" only ever adds to the commander's mana.
  const onlyUpgrades = /commander/i.test(clause) && /\badd two mana of any color in your commander/i.test(after);
  if ((CHANGED_BY_CONDITION.test(after) && !onlyUpgrades) || RESTRICTED_MANA.test(after)) return UNMODELLED_LINE;
  if (!costIsPlain) return UNMODELLED_LINE;
  return { kind: 'plain', choices };
}

function analyseLine(rawLine: string, name: string, isLand: boolean, isSpell: boolean, identity: readonly Color[] | undefined): LineResult {
  const line = cleanLine(rawLine);
  if (line === '') return NONE_LINE;

  const colon = line.indexOf(':');
  if (colon >= 0) {
    // An activated ability: "cost: effect".
    const cost = line.slice(0, colon);
    const effect = line.slice(colon + 1).trim();
    const lead = STARTS_WITH_ADD.exec(effect);
    if (lead) return readAdd(lead[1] ?? '', isPlainCost(cost, name), identity);
    // The mana is buried in a longer effect ("Pay 2 life. Add {W} or {U}", "...and add {B}{B}").
    return mentionsAddedMana(effect) ? UNMODELLED_LINE : NONE_LINE;
  }

  const colonless = COLONLESS_TAP_ADD.exec(line);
  if (colonless) return readAdd(colonless[1] ?? '', true, identity);

  if (!mentionsAddedMana(line)) return NONE_LINE;
  // Mana added by a trigger or a saga chapter. Not a tap source, so it only matters on a land
  // (where the user expects a mana source) or as a bare "Add {X}" line on a permanent.
  if (/^add\b/i.test(line)) return isSpell ? NONE_LINE : UNMODELLED_LINE;
  return isLand ? UNMODELLED_LINE : NONE_LINE;
}

// --- The card ---------------------------------------------------------------------------

function dedupeKey(choice: ManaChoice): string {
  return [...choice].sort().join('');
}

function basicLandMana(typeLine: string): Mana[] {
  const found: Mana[] = [];
  for (const m of typeLine.matchAll(/\b(plains|island|swamp|mountain|forest|wastes)\b/gi)) {
    const mana = BASIC_LAND_MANA[(m[1] ?? '').toLowerCase()];
    if (mana) found.push(mana);
  }
  return found;
}

/**
 * What one tap of this card produces. Lines are read independently and their choices merged.
 * Basic land types (Forest, Plains, ...) add their color to whatever the text gives.
 */
export function parseManaSource(card: Card, commanderIdentity?: readonly Color[]): SourceProfile {
  const isLand = /\blands?\b/i.test(card.typeLine);
  const isSpell = /\b(?:instant|sorcery)\b/i.test(card.typeLine);

  const choices: ManaChoice[] = [];
  const seen = new Set<string>();
  const add = (choice: ManaChoice): void => {
    const key = dedupeKey(choice);
    if (seen.has(key)) return;
    seen.add(key);
    choices.push(choice);
  };

  let unmodelled = false;
  for (const line of card.text.split(/\r?\n/)) {
    const result = analyseLine(line, card.name, isLand, isSpell, commanderIdentity);
    if (result.kind === 'plain') {
      for (const choice of result.choices) add(choice);
    } else if (result.kind === 'unmodelled') {
      unmodelled = true;
    }
  }

  if (isLand) for (const mana of basicLandMana(card.typeLine)) add([mana]);

  if (choices.length > 0) return unmodelled ? { kind: 'known', choices, partial: true } : { kind: 'known', choices };
  return unmodelled ? { kind: 'unknown' } : { kind: 'none' };
}
