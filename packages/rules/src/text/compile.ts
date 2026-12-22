// The card-text compiler (docs/RULES-ENGINE.md section 3.2, step 6): card text to ability IR.
//
// compileCard is pure and versioned. Each ability's confidence is computed from what was read,
// never assumed (section 3.1): a manual step or an unread cost part makes it 'partial'; a target
// phrase that was not understood makes it 'none' (targets are never guessed); a line nothing
// reads is an 'unread' ability with its words kept.
import type { Card } from '@proxytable/shared';
import type { AbilityIR, CompiledCard, CompiledFace, Confidence, CostIR, CostPart, EffectIR, PlayerRef, Ref, Span, StepIR } from '../ir.js';
import { minConfidence } from '../ir.js';
import { defKey } from '../library.js';
import type { Seat } from '../state.js';
import { parseTypeLine } from '../typeLine.js';
import type { CardOverride, LineOverride, OverrideFile } from '../overrides.js';
import { applyCharOverrides, cardOverride } from '../overrides.js';
import type { Token } from './lexer.js';
import { lex, sliceText } from './lexer.js';
import type { NormContext } from './normalize.js';
import { normalizeLine, normalizeText, stripLabel } from './normalize.js';
import type { Piece } from './split.js';
import { BULLET, splitAbilities, splitKeywordList } from './split.js';
import type { TypoRule } from './typos.js';
import type { ParseCtx } from './grammar/kit.js';
import { alt, lit, many, map, opt, punct, seq, whole, word } from './grammar/kit.js';
import { cost as wholeCost, costPart, buildCost } from './grammar/cost.js';
import { condition, ifCond } from './grammar/condition.js';
import { effectBody } from './grammar/effect.js';
import { RULES_WORDS } from './grammar/vocab.js';
import { effectText } from './explain.js';
import type { KeywordRead } from './grammar/keyword.js';
import { keywordRead } from './grammar/keyword.js';
import { entersReplacement, entersTappedUnless, spellRule, staticAbility } from './grammar/static.js';
import { trigger } from './grammar/trigger.js';
import { KEYWORD_IDS } from '../ir.js';
import { KEYWORDS } from '../keywords.js';
import type { AbilityBody } from './templates/table.js';
import { COMPILED_TEMPLATES } from './templates/table.js';

/** Bumped whenever the same text may compile differently. */
export const COMPILER_VERSION = 2;

/**
 * Definitions of keywords the engine does not know, learned from reminder text on the cards
 * (the group explains its invented keywords on the card) or given in the override file.
 * Keys are lower case; values are the definition in card English, "~" for the card.
 */
export type KeywordBook = Record<string, string>;

/**
 * A book made by learnKeywords also carries, as a property that is not enumerable (so it is no
 * keyword, and is left out of JSON and of copies), the subtypes seen on the type lines of the
 * cards it was learned from: a word that is a creature type somewhere in the same card pool reads
 * as one in lower case too ("a clockwork"). CompileOptions.subtypes gives them explicitly.
 */
const BOOK_SUBTYPES = ' subtypes';
function poolSubtypes(book: KeywordBook | undefined): string[] {
  const hidden = book === undefined ? undefined : (book as Record<string, unknown>)[BOOK_SUBTYPES];
  return typeof hidden === 'string' ? hidden.split(',').filter((s) => s !== '') : [];
}

/**
 * The same for the names of the cards the book was learned from (one to a line: names have commas),
 * so text may speak of another card of the pool by its name. CompileOptions.names gives them explicitly.
 */
const BOOK_NAMES = ' names';
let lastNames: { joined: string; list: readonly string[] } = { joined: '', list: [] };
function poolNames(book: KeywordBook | undefined): readonly string[] {
  const hidden = book === undefined ? undefined : (book as Record<string, unknown>)[BOOK_NAMES];
  if (typeof hidden !== 'string' || hidden === '') return [];
  // One list for one pool, however many cards are read with it (grammar/named.ts indexes it once).
  if (hidden !== lastNames.joined) lastNames = { joined: hidden, list: hidden.split('\n').filter((s) => s !== '') };
  return lastNames.list;
}

/** The names of these cards (CR 201.2), for CompileOptions.names. */
export function learnNames(cards: readonly Card[]): string[] {
  return [...new Set(cards.map((c) => c.name.trim()).filter((n) => n !== '' && !n.includes('\n')))].sort();
}

/** The subtypes on the type lines of these cards (CR 205.3), for CompileOptions.subtypes. */
export function learnSubtypes(cards: readonly Card[]): string[] {
  const seen = new Set<string>();
  for (const card of cards) for (const s of parseTypeLine(card.typeLine, card.mainType).subtypes) if (/^[A-Z][A-Za-z'-]+$/.test(s)) seen.add(s);
  return [...seen].sort();
}

export interface CompileOptions {
  /** Whose card this is (DefKey); 'builtin' when absent. */
  owner?: Seat | 'builtin';
  /** Invented keywords known from other cards (learnKeywords). */
  keywords?: KeywordBook;
  /** Subtypes used in the same card pool (learnSubtypes); a book from learnKeywords brings its own. */
  subtypes?: readonly string[];
  /** Names of the cards of the same pool (learnNames); a book from learnKeywords brings its own. */
  names?: readonly string[];
}

/** What one face is read with. */
interface FaceCtx {
  name: string;
  isSpell: boolean;
  subtypes: string[];
  /** Subtypes of the whole card pool, which read as subtypes in lower case too. */
  pool: readonly string[];
  /** Names of the cards of the whole pool, which text may speak of. */
  names: readonly string[];
  book: KeywordBook;
  typos: TypoRule[];
  notes: string[];
  depth: number;
}

const strip = (s: string): string => s.replace(/[.;]\s*$/, '').trim();

// ---------------------------------------------------------------------------------------------
// Keywords, known and invented
// ---------------------------------------------------------------------------------------------

/** A keyword the engine knows, read whole ("Ward {2}"), or null. */
function readKnownKeyword(text: string, ctx: ParseCtx): KeywordRead | null {
  return whole(keywordRead)(lex(strip(text)), 0, ctx)?.v ?? null;
}

const KEYWORD_NAMES = KEYWORD_IDS.map((id) => KEYWORDS[id].name.toLowerCase());

/** Levenshtein distance, small strings only. */
function distance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_v, k) => k);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0] as number;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = row[j] as number;
      row[j] = Math.min((row[j] as number) + 1, (row[j - 1] as number) + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return row[b.length] as number;
}

/** A misspelled keyword name ("indestrucible"), by edit distance; long names only. */
export function fuzzyKeyword(text: string): string | null {
  const t = strip(text).toLowerCase();
  if (t.length < 6 || !/^[a-z ]+$/.test(t)) return null;
  let best: string | null = null;
  for (const name of KEYWORD_NAMES) {
    if (name.length < 6) continue;
    const d = distance(t, name);
    if (d > 0 && d <= (name.length >= 10 ? 2 : 1) && best === null) best = name;
  }
  return best;
}

/** "Gloomstep", "Night Watch", "Rally 2", "Toll {2}": a line that looks like one keyword with a parameter. */
const KEYWORD_SHAPE = /^([A-Za-z][A-Za-z'-]*(?: [A-Za-z][A-Za-z'-]*){0,2})(?:\s+(\d+|X|(?:\{[^}]+\})+))?\.?$/;
const NOT_A_KEYWORD = /\b(?:you|your|target|each|draw|add|create|deal|deals|gain|gains|lose|loses|get|gets|has|have|the|a|an|of|to|from|when|whenever|at|if|may|can't|cast|tap|untap|destroy|exile|return|put|sacrifice|discard|scry|surveil|mill|investigate|proliferate|explore|connive|amass|populate|transform|choose|flip|equipped|enchanted)\b/i;

/**
 * CR 702 keywords the IR has no KeywordId for yet (see gaps.ts). A list naming one of them is
 * still a keyword list: the others are read, this one is left by hand.
 */
export const OTHER_KEYWORDS: readonly string[] = [
  'riot', 'melee', 'storm', 'kicker', 'multikicker', 'suspend', 'convoke',
  'escape', 'spectacle', 'renown', 'ascend', 'vanishing', 'fading', 'rampage', 'bushido', 'afflict', 'annihilator',
  'banding', 'flanking', 'evolve', 'extort', 'dethrone',
  'mentor', 'training', 'myriad', 'battle cry', 'provoke', 'ninjutsu', 'bestow', 'dash', 'echo', 'emerge', 'entwine', 'evoke',
  'madness', 'morph', 'overload', 'prowl', 'replicate', 'retrace', 'splice', 'surge', 'transmute', 'unearth', 'buyback',
  'champion', 'changeling', 'delve', 'affinity', 'bloodthirst', 'cipher', 'conspire', 'cumulative upkeep', 'decayed', 'disturb',
  'encore', 'enlist', 'foretell', 'haunt', 'hideaway', 'improvise', 'jump-start', 'living weapon', 'modular', 'mutate',
  'outlast', 'phasing', 'poisonous', 'rebound', 'reconfigure', 'ripple', 'scavenge', 'soulbond', 'split second', 'sunburst',
  'tribute', 'undaunted', 'backup', 'bargain', 'blitz', 'boast', 'casualty', 'cleave', 'craft', 'daybound', 'disguise',
  'exploit', 'fabricate', 'frenzy', 'graft', 'read ahead', 'ravenous', 'squad', 'compleated', 'mobilize', 'islandwalk',
  'swampwalk', 'forestwalk', 'mountainwalk', 'plainswalk', 'landwalk', 'level up', 'aftermath', 'embalm', 'eternalize',
  'partner with', 'hexproof from', 'offspring', 'gift', 'impending', 'saddle', 'plot', 'freerunning', 'discover',
];

/** A CR keyword without a KeywordId: its name, or null. */
export function otherKeyword(text: string): string | null {
  const t = strip(text).toLowerCase();
  for (const k of OTHER_KEYWORDS) if (t === k || t.startsWith(k + ' ') || t.startsWith(k + '—') || t.startsWith(k + '-')) return k;
  return null;
}

/** The name of an invented keyword on this line, or null. */
export function inventedKeywordName(text: string): { name: string; param?: string } | null {
  const m = KEYWORD_SHAPE.exec(strip(text));
  if (!m || NOT_A_KEYWORD.test(m[1] as string)) return null;
  const name = (m[1] as string).toLowerCase();
  if (KEYWORD_NAMES.includes(name)) return null;
  return m[2] !== undefined ? { name, param: m[2] } : { name };
}

/** "Leech: When ~ ..." : an invented keyword followed by its definition, or null. */
export function definitionLine(text: string): { name: string; def: string } | null {
  const m = /^([A-Za-z][A-Za-z'-]*(?: [A-Za-z][A-Za-z'-]*)?):\s*(\S.*)$/.exec(text);
  if (!m) return null;
  const head = inventedKeywordName(m[1] as string);
  if (!head || head.param !== undefined) return null;
  return { name: head.name, def: m[2] as string };
}

/** Learns invented keywords from the reminder text of every card given (CR 207.2a). */
export function learnKeywords(cards: readonly Card[], base: KeywordBook = {}): KeywordBook {
  const book: KeywordBook = { ...base };
  const seen = new Set<string>([...poolSubtypes(base), ...learnSubtypes(cards)]);
  for (const card of cards) {
    const tl = parseTypeLine(card.typeLine, card.mainType);
    const ctx: NormContext = { name: card.name, subtypes: tl.subtypes };
    for (const piece of splitAbilities(normalizeText(card.text, ctx)).pieces) {
      const dl = definitionLine(piece.text);
      if (dl && !Object.hasOwn(book, dl.name)) { book[dl.name] = dl.def; continue; }
      if (piece.reminders.length === 0) continue;
      // An action word explained where it is used: "..., loot. (Draw a card, then discard a card. ...)".
      const action = explainedAction(piece.text, piece.reminders, book);
      if (action) { book[action.word] = action.def; continue; }
      const kw = inventedKeywordName(piece.text);
      if (kw && !Object.hasOwn(book, kw.name) && readKnownKeyword(piece.text, PLAIN_CTX_FOR_LEARNING) === null) {
        book[kw.name] = piece.reminders.join(' ');
      }
    }
  }
  Object.defineProperty(book, BOOK_SUBTYPES, { value: [...seen].sort().join(','), enumerable: false, writable: true, configurable: true });
  Object.defineProperty(book, BOOK_NAMES, { value: [...new Set([...poolNames(base), ...learnNames(cards)])].sort().join('\n'), enumerable: false, writable: true, configurable: true });
  return book;
}

const PLAIN_CTX_FOR_LEARNING: ParseCtx = { ownSubtypes: [], compileQuoted: () => [] };

// ---------------------------------------------------------------------------------------------
// Confidence (docs section 3.1)
// ---------------------------------------------------------------------------------------------

const TARGET_WORD = /\btargets?\b/i;

/** Every manual text under an ability, for the why and for coverage. */
export function manualTexts(a: AbilityIR): string[] {
  const out: string[] = [];
  const steps = (e: EffectIR): void => { for (const s of e.steps) step(s); };
  const step = (s: StepIR): void => {
    if (s.op === 'manual') out.push(s.text);
    else if (s.op === 'may') { steps(s.body); if (s.ifYouDo) steps(s.ifYouDo); if (s.whenYouDo) steps(s.whenYouDo); if (s.ifYouDont) steps(s.ifYouDont); }
    else if (s.op === 'flip') { if (s.win) steps(s.win); if (s.lose) steps(s.lose); }
    else if (s.op === 'modal') for (const m of s.modes) steps(m);
    else if (s.op === 'delayed') steps(s.body);
    else if (s.op === 'pay') { if (s.then) steps(s.then); if (s.otherwise) steps(s.otherwise); for (const p of s.cost.parts) if (p.k === 'unread') out.push(p.text); }
    else if (s.op === 'if') { if (s.cond.c === 'manual') out.push(s.cond.text); steps(s.then); if (s.otherwise) steps(s.otherwise); }
    else if (s.op === 'grant') for (const n of s.abilities) out.push(...manualTexts(n));
    else if (s.op === 'token') for (const n of s.spec.abilities) out.push(...manualTexts(n));
    else if (s.op === 'addMana' && s.restriction?.k === 'manual') out.push(s.restriction.text);
  };
  const cost = (c: CostIR): void => { for (const p of c.parts) if (p.k === 'unread') out.push(p.text); };
  switch (a.kind) {
    case 'unread': out.push(a.text); break;
    case 'spell': steps(a.effect); break;
    case 'activated': cost(a.cost); steps(a.effect); break;
    case 'triggered': if (a.ifCond?.c === 'manual') out.push(a.ifCond.text); steps(a.effect); break;
    case 'static':
      if (a.cond?.c === 'manual') out.push(a.cond.text);
      for (const m of a.mods) {
        if ('rule' in m) { if (m.rule.k === 'manual') out.push(m.rule.text); }
        else if (m.modify.k === 'addAbilities') for (const n of m.modify.abilities) out.push(...manualTexts(n));
      }
      break;
    case 'replacement': if (a.rep.apply.k === 'manual') out.push(a.rep.apply.text); break;
    case 'keyword': if (a.cost) cost(a.cost); break;
    default: break;
  }
  return out;
}

/** The confidence of an ability, from its nodes. */
export function confidenceOf(a: AbilityIR): Confidence {
  if (a.kind === 'unread') return 'none';
  const manual = manualTexts(a);
  let conf: Confidence = manual.length === 0 ? 'understood' : 'partial';
  if (manual.some((m) => TARGET_WORD.test(m))) conf = 'none';
  const nested = (abs: readonly AbilityIR[]): void => { for (const n of abs) conf = minConfidence(conf, n.conf); };
  const walk = (e: EffectIR): void => {
    for (const s of e.steps) {
      if (s.op === 'grant') nested(s.abilities);
      else if (s.op === 'token') nested(s.spec.abilities);
      else if (s.op === 'may') { walk(s.body); if (s.ifYouDo) walk(s.ifYouDo); if (s.whenYouDo) walk(s.whenYouDo); if (s.ifYouDont) walk(s.ifYouDont); }
      else if (s.op === 'flip') { if (s.win) walk(s.win); if (s.lose) walk(s.lose); }
      else if (s.op === 'modal') s.modes.forEach(walk);
      else if (s.op === 'delayed') walk(s.body);
      else if (s.op === 'pay' || s.op === 'if') { if (s.then) walk(s.then); if (s.otherwise) walk(s.otherwise); }
    }
  };
  if (a.kind === 'spell' || a.kind === 'activated' || a.kind === 'triggered') walk(a.effect);
  if (a.kind === 'static') for (const m of a.mods) if (!('rule' in m) && m.modify.k === 'addAbilities') nested(m.modify.abilities);
  return conf;
}

/** Numbers the targets of an ability in reading order (Ref target i, CR 115.1). */
function numberTargets(body: AbilityBody): AbilityBody {
  if (body.kind === 'spell' || body.kind === 'activated' || body.kind === 'triggered') return { ...body, effect: numberEffect(body.effect) };
  return body;
}

/**
 * The targets of one effect, numbered from 0. What the effect sets up for later, a reflexive
 * "when you do" (CR 603.12) or a delayed trigger (CR 603.7), is a triggered ability of its own
 * whose targets are chosen when it is put on the stack (CR 603.3d): numbered from 0 again.
 */
function numberEffect(effect: EffectIR): EffectIR {
  let next = 0;
  const later = (e: EffectIR | undefined): EffectIR | undefined => (e === undefined ? undefined : numberEffect(e));
  const ref = (r: Ref): Ref => (r.t === 'target' ? { ...r, i: next++ } : r);
  const steps = (e: EffectIR): EffectIR => ({ steps: e.steps.map(step) });
  const opt = (e: EffectIR | undefined): EffectIR | undefined => (e === undefined ? undefined : steps(e));
  // "Target player draws ...", "target opponent discards ...": the player is a target like any
  // other (CR 115.1). One phrase, one target: later steps about "target player" mean the same one.
  let playerTarget: Ref | null = null;
  const who = <T extends { who: PlayerRef; whoRef?: Ref }>(s: T): T => {
    if (s.whoRef) return { ...s, whoRef: ref(s.whoRef) };
    if (s.who !== 'targetPlayer' && s.who !== 'targetOpponent') return s;
    if (playerTarget === null) {
      const opponent = s.who === 'targetOpponent';
      playerTarget = { t: 'target', i: next++, req: { what: 'player', players: opponent ? 'opponent' : 'any', min: 1, max: 1, text: opponent ? 'target opponent' : 'target player' } };
    }
    return { ...s, whoRef: playerTarget };
  };
  const drop = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
  const step = (s: StepIR): StepIR => {
    switch (s.op) {
      case 'draw': case 'discard': case 'mill': case 'scry': case 'surveil': case 'gainLife': case 'loseLife': case 'playerSacrifices': return who(s);
      case 'pay': { const w = who(s); return drop({ ...w, then: opt(s.then), otherwise: opt(s.otherwise) }); }
      case 'if': return drop({ ...s, then: steps(s.then), otherwise: opt(s.otherwise) });
      case 'rule': case 'transform': return { ...s, what: ref(s.what) };
      case 'prevent': return s.what ? { ...s, what: ref(s.what) } : s;
      case 'damage': return s.from ? { ...s, from: ref(s.from), to: ref(s.to) } : { ...s, to: ref(s.to) };
      case 'destroy': case 'exile': case 'tap': case 'untap': case 'sacrifice': case 'returnToHand': case 'counter': case 'goad': case 'control':
        return { ...s, what: ref(s.what) };
      case 'pump': case 'grant': case 'move': return { ...s, what: ref(s.what) };
      case 'counters': return { ...s, on: ref(s.on) };
      case 'fight': { const a = ref(s.a); return { ...s, a, b: ref(s.b) }; }
      case 'attach': { const what = ref(s.what); return { ...s, what, to: ref(s.to) }; }
      case 'token': {
        const copied = s.spec.copyOf ? { ...s, spec: { ...s.spec, copyOf: ref(s.spec.copyOf) } } : s;
        if (copied.under !== 'targetPlayer' && copied.under !== 'targetOpponent') return copied;
        const w = who<{ who: PlayerRef; whoRef?: Ref }>({ who: copied.under });
        return w.whoRef ? { ...copied, underRef: w.whoRef } : copied;
      }
      case 'may': return drop({ ...s, body: steps(s.body), ifYouDo: opt(s.ifYouDo), whenYouDo: later(s.whenYouDo), ifYouDont: opt(s.ifYouDont) });
      case 'chooses': return who(s);
      case 'flip': return drop({ ...s, win: opt(s.win), lose: opt(s.lose) });
      case 'modal': return { ...s, modes: s.modes.map(steps) };
      case 'delayed': return { ...s, body: later(s.body) as EffectIR };
      default: return s;
    }
  };
  return steps(effect);
}

/**
 * A step without the abilities it hands to something else (a token's, or what "gains ..." grants,
 * CR 113.3): those are read on their own, and their words ("that player", "target", X) say
 * nothing about the effect that hands them out.
 */
function ownWords(s: StepIR): string {
  if (s.op === 'grant') return JSON.stringify({ ...s, abilities: [] });
  if (s.op === 'token') return JSON.stringify({ ...s, spec: { ...s.spec, abilities: [] } });
  return JSON.stringify(s);
}

/** True when an effect names a target anywhere (a mana ability has none, CR 605.1a). */
function hasTarget(e: EffectIR): boolean {
  return JSON.stringify(e).includes('"t":"target"');
}

/** Trigger events that say which player "that player" is (triggers.ts binds it). */
const NAMES_A_PLAYER: readonly string[] = ['cast', 'draws', 'gainsLife', 'step', 'mills'];

/**
 * "That player" must be somebody: the player of the trigger event, or a player an earlier
 * instruction targeted. After "return ... to its owner's hand" it is that owner. Anything else is
 * not guessed: the instruction is left to the players.
 */
function settleThatPlayer(body: AbilityBody): AbilityBody {
  if (body.kind !== 'spell' && body.kind !== 'activated' && body.kind !== 'triggered') return body;
  if (!JSON.stringify(body.effect).includes('"thatPlayer"')) return body;
  // (A quick way out only: quoted abilities are left out step by step below.)
  if (body.kind === 'triggered') {
    const w = body.when;
    if (NAMES_A_PLAYER.includes(w.ev) || (w.ev === 'dealsDamage' && !w.victim && w.whose !== undefined)) return body;
  }
  // "Whenever a creature an opponent controls dies, that player ...": that opponent, its controller.
  const theirs = body.kind === 'triggered' && body.when.filter?.controller === 'opponent' && !body.when.oneOrMore;
  const st: { named: boolean; prev?: StepIR } = { named: false };
  const eff = (e: EffectIR | undefined): EffectIR | undefined => (e === undefined ? undefined : { steps: fix(e.steps) });
  const fix = (steps: readonly StepIR[]): StepIR[] => steps.map((s): StepIR => {
    let out: StepIR = s;
    switch (s.op) {
      case 'may': out = { ...s, body: eff(s.body) as EffectIR, ...(s.ifYouDo ? { ifYouDo: eff(s.ifYouDo) as EffectIR } : {}), ...(s.whenYouDo ? { whenYouDo: eff(s.whenYouDo) as EffectIR } : {}), ...(s.ifYouDont ? { ifYouDont: eff(s.ifYouDont) as EffectIR } : {}) }; break;
      case 'flip': out = { ...s, ...(s.win ? { win: eff(s.win) as EffectIR } : {}), ...(s.lose ? { lose: eff(s.lose) as EffectIR } : {}) }; break;
      case 'if': case 'pay':
        if (s.op === 'pay' && s.who === 'thatPlayer' && !st.named) { out = { op: 'manual', text: cap(effectText({ steps: [s] })) }; break; }
        out = { ...s, ...(s.then ? { then: eff(s.then) as EffectIR } : {}), ...(s.otherwise ? { otherwise: eff(s.otherwise) as EffectIR } : {}) } as StepIR; break;
      case 'modal': out = { ...s, modes: s.modes.map((m) => eff(m) as EffectIR) }; break;
      case 'delayed': out = { ...s, body: eff(s.body) as EffectIR }; break;
      default: {
        const own = ownWords(s);
        // "Choose an opponent. That player ...": the player chosen as the effect resolves.
        if (s.op === 'choosePlayer') st.named = true;
        if (!st.named && own.includes('"thatPlayer"')) {
          const plain = 'who' in s && s.who === 'thatPlayer' && !own.includes('"controller":"thatPlayer"');
          if (plain && st.prev?.op === 'returnToHand') out = { ...s, who: 'ownerOfIt' } as StepIR;
          else if (plain && theirs && st.prev === undefined) out = { ...s, who: 'controllerOfIt' } as StepIR;
          else out = { op: 'manual', text: cap(effectText({ steps: [s] })) };
        }
        if ('who' in s && (s.who === 'targetPlayer' || s.who === 'targetOpponent')) st.named = true;
      }
    }
    st.prev = out;
    return out;
  });
  return { ...body, effect: { steps: fix(body.effect.steps) } } as AbilityBody;
}
const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function finish(unsettled: AbilityBody, span: Span, extraWhy?: string): AbilityIR {
  const body = settleThatPlayer(unsettled);
  const numbered = numberTargets(body);
  const draft = { ...numbered, conf: 'understood', span } as AbilityIR;
  const conf = confidenceOf(draft);
  const manual = manualTexts(draft);
  const why = [extraWhy, ...(conf === 'understood' ? [] : manual.map((m) => (TARGET_WORD.test(m) && conf === 'none' ? 'target not understood: ' : 'not read: ') + m))]
    .filter((x): x is string => x !== undefined && x !== '');
  const out = { ...numbered, conf, span } as AbilityIR;
  return why.length > 0 ? { ...out, why: why.join('; ') } : out;
}

function unread(text: string, span: Span, why?: string): AbilityIR {
  return why === undefined ? { kind: 'unread', text, conf: 'none', span } : { kind: 'unread', text, conf: 'none', span, why };
}

// ---------------------------------------------------------------------------------------------
// One ability
// ---------------------------------------------------------------------------------------------

const MODAL = /^(?:(.*?)[,.]?\s+)?choose (one|two|three|one or both|one or more|any number)(?: of them)?\s*[—:.-]?\s*$/i;
/** "Choose one and pay the additional cost. If <condition>, cast it without paying the additional cost." (the modes carry the costs). */
const PAID_MODES = /^choose (one|two|three|one or both|one or more|any number) and pay the additional cost\.?(?:\s*if (.+?)[,.]\s*cast (?:it|~|this spell) without paying the additional cost)?\.?$/i;
/** "• Name — {1} — Draw a card.": a mode's flavour name, its additional cost, its text. */
const MODE_COST = /^(?:[^{}—:]{1,40}?\s*—\s*)?((?:\{[^}]+\})+)\s*—\s*(\S.*)$/;
const MODE_LABEL = /^[A-Z][\w' -]{1,40}?:\s+(?=[A-Z~])/;

function howMany(how: string, n: number): [number, number] {
  return how === 'one' ? [1, 1] : how === 'two' ? [2, 2] : how === 'three' ? [3, 3] : how === 'one or both' ? [1, 2] : how === 'one or more' ? [1, n] : [0, n];
}

/** A mode's text without a flavour name in front ("Name — ...", "Name: ..."; CR 207.2c). */
function modeText(t: string): string {
  const dash = stripLabel(t);
  if (dash.label !== undefined) return dash.text;
  return MODE_LABEL.test(t) ? t.replace(MODE_LABEL, '') : t;
}

function modalStep(head: string, modes: readonly string[], c: ParseCtx): StepIR {
  const m = MODAL.exec(head);
  const [min, max] = howMany((m?.[2] ?? 'one').toLowerCase(), modes.length);
  return { op: 'modal', min, max, modes: modes.map((raw) => { const t = modeText(raw); const toks = lex(t); return { steps: effectBody(t, toks, c).steps }; }) };
}

/** A modal spell whose modes each have an additional cost (CR 601.2b, 700.2); null when the head or a cost does not read. */
function paidModalStep(head: string, modes: readonly string[], c: ParseCtx): StepIR | null {
  const m = PAID_MODES.exec(head.trim());
  if (!m || modes.length === 0) return null;
  const [min, max] = howMany((m[1] as string).toLowerCase(), modes.length);
  const freeIf = m[2] === undefined ? undefined : whole(condition)(lex(m[2]), 0, c)?.v;
  if (m[2] !== undefined && freeIf === undefined) return null;
  const effects: EffectIR[] = [];
  const costs: (CostIR | null)[] = [];
  for (const raw of modes) {
    const mc = MODE_COST.exec(raw);
    if (!mc) return null;
    const read = whole(wholeCost)(lex(mc[1] as string), 0, c)?.v;
    if (!read) return null;
    costs.push((read.mana ?? []).length === 0 && read.parts.length === 0 && !read.tap && !read.untap ? null : read);
    const t = mc[2] as string;
    effects.push({ steps: effectBody(t, lex(t), c).steps });
  }
  return { op: 'modal', min, max, modes: effects, costs, ...(freeIf ? { freeIf } : {}) };
}

/** The index of the first top-level ":" (an activated ability's cost ends there). */
function colonAt(toks: readonly Token[]): number {
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i] as Token;
    if (tk.k === 'punct' && tk.p === ':') return i;
    if (tk.k === 'punct' && tk.p === '.') return -1;
  }
  return -1;
}

/** Reads "cost: effect". null when the part before the colon is not a cost. */
function readActivated(text: string, toks: readonly Token[], colon: number, c: ParseCtx, modes: readonly string[]): AbilityBody | null {
  const before = toks.slice(0, colon);
  const first = before[0];
  // A loyalty ability: "+1:", "-2:", "0:" (CR 606.4).
  let loyalty: number | undefined;
  let pieces: ReturnType<typeof buildCost> = { parts: [] };
  let loyaltyX: '+' | '-' | undefined;
  const second = before[1];
  if (before.length === 1 && first && first.k === 'num') {
    loyalty = first.sign === '-' ? -first.n : first.n;
  } else if (before.length === 2 && first && first.k === 'punct' && first.p === '-' && second?.k === 'num') {
    loyalty = -second.n;
  } else if (before.length === 2 && first && first.k === 'punct' && (first.p === '-' || first.p === '+') && second?.k === 'word' && second.w === 'x') {
    // "-X:" and "+X:" (CR 606.4, 107.3): X is announced as the ability is activated.
    loyalty = 0;
    loyaltyX = first.p;
  } else {
    // Parts split at top-level commas (", and" too).
    const parts: [number, number][] = [];
    let start = 0;
    for (let i = 0; i <= before.length; i++) {
      const tk = before[i];
      if (i === before.length || (tk && tk.k === 'punct' && tk.p === ',')) {
        if (i > start) parts.push([start, i]);
        start = i + 1;
      }
    }
    const read: Parameters<typeof buildCost>[0][number][] = [];
    const unreadParts: CostPart[] = [];
    let any = false;
    for (const [s, e] of parts) {
      const slice = before.slice(s, e);
      const r = whole(seq(opt(word('and')), many(costPart, undefined, 1)))(slice, 0, c);
      if (r) { read.push(...r.v[1]); any = true; } else unreadParts.push({ k: 'unread', text: sliceText(text, toks, s, e) });
    }
    if (!any && !before.some((tk) => tk.k === 'sym')) return null;
    pieces = buildCost(read);
    pieces = { ...pieces, parts: [...pieces.parts, ...unreadParts] };
  }
  const eff = effectBody(text, toks, c, colon + 1);
  const steps = modes.length > 0 ? [...eff.steps.filter((s) => !(s.op === 'manual' && MODAL.test(s.text))), modalStep('choose one', modes, c)] : eff.steps;
  const effect: EffectIR = { steps };
  const mana = loyalty === undefined && steps.length > 0 && steps.every((s) => s.op === 'addMana') && !hasTarget(effect);
  const body: AbilityBody = { kind: 'activated', cost: pieces, effect, mana, timing: loyalty !== undefined || eff.sorcery ? 'sorcery' : 'instant' };
  if (loyalty !== undefined) return { ...body, loyalty, ...(loyaltyX ? { loyaltyX } : {}), limit: 'oncePerTurn' };
  const limited: AbilityBody = eff.oncePerTurn ? { ...body, limit: 'oncePerTurn' } : body;
  return eff.cond ? { ...limited, cond: eff.cond } : limited;
}

/** "... during your turn": the event counts only then; read as the condition "if it's your turn" (CR 603.4). */
const duringTurn = alt(
  map(lit('during your turn'), () => ({ c: 'yourTurn' as const })),
  map(alt(lit("during an opponent's turn"), lit("during each opponent's turn"), lit("during your opponents' turns")), () => ({ c: 'not' as const, cond: { c: 'yourTurn' as const } })),
);
const triggerHead = map(seq(trigger, opt(duringTurn), opt(punct(',')), opt(seq(ifCond, opt(punct(','))))), ([when, during, comma, cond]) => {
  if (during && cond) return null;
  return [when, comma, during ? [during, undefined] as [typeof during, undefined] : cond] as const;
});

/** Reads one ability's text (no reminder text) into IR bodies. Never throws. */
function readAbility(text: string, modes: readonly string[], f: FaceCtx, c: ParseCtx): { bodies: AbilityBody[]; why?: string } | null {
  const toks = lex(text);
  if (toks.length === 0) return null;
  // Rules about casting the card itself (additional costs, CR 601.2b; "can't be countered"): read
  // whole or not at all, so a cost is never mistaken for an effect.
  const casting = whole(spellRule)(toks, 0, c);
  if (casting) return { bodies: [{ kind: 'static', mods: casting.v.mods }] };
  if (/^(?:as an additional cost to cast|~ can't be countered|this spell can't be countered)/i.test(text)) return null;
  // "Whenever ~ enters or attacks", "attacks or blocks", "blocks or becomes blocked": two events, so
  // two abilities with the same effect (CR 603.2).
  const two = /^(when(?:ever)? [^,.]+?) (enters|attacks|blocks|dies|becomes blocked) or (attacks|blocks|dies|becomes blocked|leaves the battlefield)\b(.*)$/is.exec(text);
  if (two) {
    const a = readAbility(two[1] + ' ' + two[2] + two[4], modes, f, c);
    const b = readAbility(two[1] + ' ' + two[3] + two[4], modes, f, c);
    if (a && b && a.bodies.length === 1 && b.bodies.length === 1 && a.bodies[0]?.kind === 'triggered' && b.bodies[0]?.kind === 'triggered') return { bodies: [a.bodies[0], b.bodies[0]] };
  }
  // Fixed idioms first.
  for (const tpl of COMPILED_TEMPLATES) {
    const r = whole(tpl.p)(toks, 0, c);
    if (r) {
      const body = tpl.t.build(r.v);
      if (body) return { bodies: [body] };
    }
  }
  // Triggered (CR 603).
  const th = triggerHead(toks, 0, c);
  if (th) {
    const [when, , cond] = th.v;
    const eff = effectBody(text, toks, c, th.i);
    let steps = eff.steps;
    if (modes.length > 0) steps = [...steps.filter((s) => !(s.op === 'manual' && MODAL.test(s.text))), modalStep('choose one', modes, c)];
    const optional = steps.length === 1 && steps[0]?.op === 'may' && steps[0].who === 'you';
    const plain: AbilityBody = { kind: 'triggered', when, optional, effect: { steps } };
    const body: AbilityBody = eff.oncePerTurn ? { ...plain, limit: 'oncePerTurn' } : plain;
    return { bodies: [cond ? { ...body, ifCond: cond[0] } : body] };
  }
  // Activated (CR 602).
  const colon = colonAt(toks);
  if (colon > 0) {
    const act = readActivated(text, toks, colon, c, modes);
    if (act) return { bodies: [act] };
  }
  // Instant and sorcery bodies (CR 113.3a).
  if (f.isSpell) {
    const paid = paidModalStep(text, modes, c);
    if (paid) return { bodies: [{ kind: 'spell', effect: { steps: [paid] } }] };
    const m = MODAL.exec(text);
    if (modes.length > 0 && m) {
      const head = m[1] ? effectBody(m[1], lex(m[1]), c).steps : [];
      return { bodies: [{ kind: 'spell', effect: { steps: [...head, modalStep(text, modes, c)] } }] };
    }
    const eff = effectBody(text, toks, c);
    if (eff.steps.length > 0 && !eff.steps.every((s) => s.op === 'manual')) return { bodies: [{ kind: 'spell', effect: { steps: eff.steps } }] };
    return null;
  }
  // Replacement: enters tapped / with counters (CR 614.1c).
  const rep = whole(entersReplacement)(toks, 0, c);
  if (rep) return { bodies: rep.v.map((r) => ({ kind: 'replacement' as const, rep: r })) };
  if (entersTappedUnless(toks, 0, c)) {
    return { bodies: [{ kind: 'replacement', rep: { event: 'enter', match: { what: 'self' }, apply: { k: 'manual', text: strip(text) } } }],
      why: 'a condition on a replacement effect has no place in the IR yet' };
  }
  // Static (CR 604).
  const st = whole(staticAbility)(toks, 0, c);
  if (st) return { bodies: [st.v.cond ? { kind: 'static', mods: st.v.mods, cond: st.v.cond } : { kind: 'static', mods: st.v.mods }] };
  return null;
}

function spanOf(p: Piece): Span {
  return { line: p.line, from: 0, to: p.raw.length, text: p.raw };
}

/** All the abilities of one piece of text. */
function compilePiece(p: Piece, f: FaceCtx, override?: LineOverride): AbilityIR[] {
  const span = spanOf(p);
  if (override && 'manual' in override) return [unread(p.text, span, 'marked by hand in the override file')];
  if (override && 'ir' in override) return override.ir.map((a) => ({ ...a, span }));
  let piece = p;
  if (override && 'as' in override) {
    const norm = normalizeLine(override.as, { name: f.name, subtypes: f.subtypes, typos: f.typos }, p.line);
    piece = { ...p, text: norm.text, reminders: norm.reminders, modes: [] };
    const split = splitAbilities([norm]).pieces;
    if (split.length > 1) return split.flatMap((q) => compilePiece({ ...q, raw: p.raw, line: p.line }, f));
  }
  const told = explainedAction(piece.text, piece.reminders, f.book);
  if (told) f.book[told.word] = told.def;
  const c = parseCtxFor(f);
  // One keyword with its parameter, read whole first: "Partner with Name, Title" has a comma.
  const single = readKnownKeyword(piece.text, c);
  if (single) return [{ kind: 'keyword', ...single, conf: 'understood', span }];
  // A keyword line, or a list of them (CR 702.1).
  const inBook = (item: string): boolean => { const k = inventedKeywordName(item); return k !== null && Object.hasOwn(f.book, k.name); };
  const listed = piece.reminders.length === 0 || splitKeywordList(piece.text, (item) => readKnownKeyword(item, c) !== null) !== null;
  const items = listed ? splitKeywordList(piece.text, (item) => readKnownKeyword(item, c) !== null || inBook(item) || fuzzyKeyword(item) !== null || otherKeyword(item) !== null) : null;
  if (items && !(items.length === 1 && otherKeyword(items[0] as string) !== null && piece.reminders.length > 0)) {
    const out: AbilityIR[] = [];
    for (const item of items) {
      const known = readKnownKeyword(item, c);
      if (known) { out.push({ kind: 'keyword', ...known, conf: 'understood', span }); continue; }
      const other = otherKeyword(item);
      if (other && !inBook(item)) { out.push(unread(strip(item), span, 'the keyword ' + other + ' is not in the engine yet')); continue; }
      const fuzzy = fuzzyKeyword(item);
      if (fuzzy) {
        const k = readKnownKeyword(fuzzy, c);
        if (k) { f.notes.push('read "' + item + '" as "' + fuzzy + '"'); out.push({ kind: 'keyword', ...k, conf: 'understood', span }); continue; }
      }
      const inv = inventedKeywordName(item);
      if (inv && Object.hasOwn(f.book, inv.name)) out.push(...compileDefinition(inv.name, f.book[inv.name] as string, span, f, items.length === 1 ? piece.modes : []));
    }
    if (out.length > 0) return out;
  }
  // "Word: definition", the other way the group explains a keyword it made up.
  const defLine = definitionLine(piece.text);
  if (defLine) {
    if (!Object.hasOwn(f.book, defLine.name)) f.book[defLine.name] = defLine.def;
    return compileDefinition(defLine.name, defLine.def, span, f);
  }
  // A keyword the engine does not know, explained by its reminder text: the reminder is the ability.
  const inv = inventedKeywordName(piece.text);
  if (inv && readKnownKeyword(piece.text, c) === null) {
    const def = piece.reminders.length > 0 ? piece.reminders.join(' ') : Object.hasOwn(f.book, inv.name) ? f.book[inv.name] : undefined;
    if (def !== undefined) {
      if (!Object.hasOwn(f.book, inv.name)) f.book[inv.name] = def;
      return compileDefinition(inv.name, def, span, f, piece.modes);
    }
  }
  // A Saga's chapter: "I, II — effect" (CR 714.2). The numerals arrive as the line's label.
  const chapters = chapterNumbers(piece.label);
  if (chapters && piece.modes.length === 0) {
    const steps = effectBody(piece.text, lex(piece.text), c).steps;
    if (steps.length === 0) return [unread(piece.text, span)];
    return [finish({ kind: 'triggered', when: { ev: 'chapter', chapters }, optional: false, effect: { steps } }, span)];
  }
  const read = readAbility(piece.text, piece.modes, f, c);
  if (!read) return [unread(piece.modes.length > 0 ? [piece.text, ...piece.modes.map((m) => '• ' + m)].join('\n') : piece.text, span)];
  const written = piece.modes.length > 0 ? writtenModes(piece) : [];
  return read.bodies.map((b) => finish(withModeTexts(b, written), span, read.why));
}

/** The bullet lines of a piece as the card writes them (reminder text and all), one per mode; [] when they do not line up. */
function writtenModes(piece: Piece): string[] {
  const lines = piece.raw.split('\n').filter((l) => BULLET.test(l)).map((l) => l.replace(BULLET, '').trim());
  return lines.length === piece.modes.length ? lines : [];
}

/** Gives the modal instruction of an ability the words of its modes (StepIR modal.texts): what the prompt shows. */
function withModeTexts(body: AbilityBody, written: readonly string[]): AbilityBody {
  if (written.length === 0 || (body.kind !== 'spell' && body.kind !== 'activated' && body.kind !== 'triggered')) return body;
  const steps = body.effect.steps.map((s): StepIR => {
    if (s.op !== 'modal' || s.modes.length !== written.length) return s;
    // Without the flavour name, and without the additional cost the prompt speaks of itself.
    return { ...s, texts: written.map((w) => (s.costs ? MODE_COST.exec(w)?.[2] ?? modeText(w) : modeText(w))) };
  });
  return { ...body, effect: { steps } } as AbilityBody;
}

const ROMAN: Readonly<Record<string, number>> = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6 };

/** "I", "II, III": the chapter numbers a Saga line starts with (CR 714.2); null for any other label. */
function chapterNumbers(label: string | undefined): number[] | null {
  if (label === undefined) return null;
  const parts = label.split(/\s*,\s*/);
  return parts.every((p) => Object.hasOwn(ROMAN, p)) ? parts.map((p) => ROMAN[p] as number) : null;
}

/** An invented keyword's abilities, read from its definition (for every card that uses the word). */
function compileDefinition(name: string, def: string, span: Span, f: FaceCtx, modes: readonly string[] = []): AbilityIR[] {
  if (f.depth > 2) return [unread(name, span, 'keyword definitions refer to each other')];
  f.notes.push('read the keyword "' + name + '" from its explanation');
  const inner: FaceCtx = { ...f, depth: f.depth + 1 };
  const lines = normalizeText(def, { name: f.name, subtypes: f.subtypes, typos: f.typos });
  const pieces = splitAbilities(lines).pieces;
  // Bullet lines under the keyword are the modes its definition speaks of ("Choose one ...").
  const out = pieces.flatMap((p, k) => compilePiece({ ...p, reminders: [], modes: k === 0 && modes.length > 0 ? [...modes] : p.modes }, inner));
  return out.map((a) => ({ ...a, span, why: a.why ? 'keyword ' + name + ': ' + a.why : 'keyword ' + name }));
}

/**
 * An action word a line explains as it uses it: "When ~ enters, loot. (Draw a card, then discard a
 * card. ...)" or "(To loot, draw a card ...)". Only a word the engine has no reading for, and only
 * when its explanation reads whole.
 */
function explainedAction(text: string, reminders: readonly string[], book: KeywordBook): { word: string; def: string } | null {
  if (reminders.length === 0 || text.trim().split(/\s+/).length < 2) return null;
  const said = /^to ([a-z][a-z'-]+),/i.exec(reminders[0] ?? '')?.[1] ?? /([A-Za-z][A-Za-z'-]{2,})[.,]?\s*$/.exec(text)?.[1];
  const word = said?.toLowerCase();
  if (word === undefined || Object.hasOwn(book, word) || KEYWORD_NAMES.includes(word) || RULES_WORDS.has(word)) return null;
  const def = reminders.join(' ');
  if (!effectBody(word, lex(word), PLAIN_CTX_FOR_LEARNING).steps.every((s) => s.op === 'manual')) return null;
  return readAction(def, word, PLAIN_CTX_FOR_LEARNING) === null ? null : { word, def };
}

/** The instructions of each invented keyword action, by book: read once, null when the explanation is no plain effect. */
const ACTIONS = new WeakMap<KeywordBook, Map<string, StepIR[] | null>>();

/** What an action word's explanation says to do ("Draw a card, then discard a card. If ..."); null when it does not read whole. */
function readAction(def: string, word: string, c: ParseCtx): StepIR[] | null {
  const own = def.replace(new RegExp('^to ' + word + ',\\s*', 'i'), '');
  const text = splitAbilities(normalizeText(own, { name: '', subtypes: [] })).pieces.map((p) => p.text.replace(/[.,;]?\s*$/, '.')).join(' ');
  const steps = effectBody(text, lex(text), c).steps;
  return steps.length === 0 || JSON.stringify(steps).includes('"op":"manual"') ? null : steps;
}

function actionSteps(f: FaceCtx, word: string): StepIR[] | null {
  if (f.depth > 2 || !Object.hasOwn(f.book, word)) return null;
  let known = ACTIONS.get(f.book);
  if (!known) { known = new Map(); ACTIONS.set(f.book, known); }
  if (!known.has(word)) {
    // Set first: an explanation that uses its own word reads as nothing.
    known.set(word, null);
    known.set(word, readAction(f.book[word] as string, word, { ownSubtypes: f.pool, compileQuoted: () => [] }));
  }
  return known.get(word) ?? null;
}

function parseCtxFor(f: FaceCtx): ParseCtx {
  return {
    ownSubtypes: [...f.subtypes, ...f.pool],
    names: f.names,
    action: (word: string): StepIR[] | null => actionSteps(f, word),
    compileQuoted: (text: string): AbilityIR[] => {
      if (f.depth > 2) return [];
      const inner: FaceCtx = { ...f, depth: f.depth + 1, isSpell: false };
      const lines = normalizeText(text, { name: f.name, subtypes: f.subtypes, typos: f.typos });
      return splitAbilities(lines).pieces.flatMap((p) => compilePiece(p, inner)).map((a) => ({ ...a, span: { line: 0, from: 0, to: text.length, text } }));
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------------------------

function typosFrom(file: OverrideFile | null | undefined): TypoRule[] {
  return Object.entries(file?.typos ?? {}).map(([find, replace]) => ({ kind: 'word' as const, find, replace, why: 'override' }));
}

/** One face of a card, read. */
export function compileFace(printed: Card, file?: OverrideFile | null, opts: CompileOptions = {}): CompiledFace & { notes: string[] } {
  // A corrected type line changes how the text reads (a spell's text is its effect), CR 205.
  const card = applyCharOverrides(printed, file);
  const tl = parseTypeLine(card.typeLine, card.mainType);
  const book: KeywordBook = { ...lowerKeys(file?.keywords ?? {}), ...(opts.keywords ?? {}) };
  const f: FaceCtx = {
    name: card.name, isSpell: tl.types.includes('instant') || tl.types.includes('sorcery'), subtypes: tl.subtypes,
    pool: opts.subtypes ?? poolSubtypes(opts.keywords),
    names: opts.names ?? poolNames(opts.keywords),
    book, typos: typosFrom(file), notes: [], depth: 0,
  };
  const over: CardOverride | undefined = cardOverride(file, card.name);
  const lines = normalizeText(card.text, { name: card.name, subtypes: tl.subtypes, typos: f.typos });
  const ignored = new Set(over?.ignore ?? []);
  const kept = lines.filter((l) => !ignored.has(l.line));
  const { pieces, flavour } = splitAbilities(kept);
  for (const l of lines) f.notes.push(...l.notes);
  if (flavour.length > 0) f.notes.push('flavour text on line ' + flavour.join(', ') + ' left out');
  const abilities: AbilityIR[] = [];
  const rewritten = new Set<number>();
  for (const p of pieces) {
    const lo = over?.lines?.[String(p.line)];
    // A line the override rewrites is read once, however many abilities the printed line held.
    if (lo) {
      if (rewritten.has(p.line)) continue;
      rewritten.add(p.line);
    }
    try {
      abilities.push(...compilePiece(p, f, lo));
    } catch (e) {
      // The compiler must never take a card down with it: anything unexpected is read by hand.
      abilities.push(unread(p.text, spanOf(p), 'compiler error: ' + (e instanceof Error ? e.message : String(e))));
    }
  }
  const summary = abilities.reduce<Confidence>((acc, a) => minConfidence(acc, a.conf), 'understood');
  return { abilities, summary, notes: [...new Set(f.notes)] };
}

function lowerKeys(r: Record<string, string>): KeywordBook {
  const out: KeywordBook = {};
  for (const [k, v] of Object.entries(r)) out[k.trim().toLowerCase()] = v;
  return out;
}

/**
 * Compiles a card (its front face; a Cockatrice back face is its own card entry, pass it as back
 * to read both). Pure: the same card, overrides and options give the same result.
 */
export function compileCard(card: Card, overrides?: OverrideFile | null, opts: CompileOptions & { back?: Card } = {}): CompiledCard {
  const faces = [compileFace(card, overrides, opts)];
  if (opts.back) faces.push(compileFace(opts.back, overrides, opts));
  return {
    def: defKey(opts.owner ?? 'builtin', card.name),
    compilerVersion: COMPILER_VERSION,
    faces: faces.map(({ abilities, summary }) => ({ abilities, summary })),
    notes: [...new Set(faces.flatMap((x) => x.notes))],
  };
}

/** Compiles many cards, learning invented keywords from all of them first. */
export function compileCards(cards: readonly Card[], overrides?: OverrideFile | null, opts: CompileOptions = {}): CompiledCard[] {
  const book = learnKeywords(cards, { ...lowerKeys(overrides?.keywords ?? {}), ...(opts.keywords ?? {}) });
  return cards.map((card) => compileCard(card, overrides, { ...opts, keywords: book, subtypes: opts.subtypes ?? learnSubtypes(cards), names: opts.names ?? learnNames(cards) }));
}

/** Reads text alone, as abilities of a nameless permanent ("~" is the card): tests and explain. */
export function compileText(text: string, opts: { isSpell?: boolean; subtypes?: string[]; keywords?: KeywordBook; names?: readonly string[] } = {}): AbilityIR[] {
  const card: Card = {
    name: '~', text, typeLine: opts.isSpell ? 'Instant' : 'Creature' + (opts.subtypes?.length ? ' — ' + opts.subtypes.join(' ') : ''),
    mainType: opts.isSpell ? 'Instant' : 'Creature', manaCost: '', cmc: 0, colors: [], colorIdentity: [], layout: 'normal',
    side: 'front', isToken: false, related: [], printings: [],
  };
  return compileFace(card, null, { ...(opts.keywords ? { keywords: opts.keywords } : {}), ...(opts.names ? { names: opts.names } : {}) }).abilities;
}

