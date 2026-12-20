// Effect clauses: what a spell or ability does (CR 608.2c, 701). A sentence is a chain of
// clauses joined by ", then", "and", "," and the full stop; effectBody reads a whole effect and
// keeps every part it cannot read as a manual step with its words verbatim (docs section 3.1).
import type { AbilityIR, Duration, PlayerRef, Quantity, Ref, StepIR } from '../../ir.js';
import { keywordAbility } from '../../ir.js';
import type { Token } from '../lexer.js';
import { sliceText } from '../lexer.js';
import type { P, ParseCtx } from './kit.js';
import { alt, end, lit, longest, map, opt, punct, seq, tok, word } from './kit.js';
import { duration } from './duration.js';
import { filterPhrase } from './filter.js';
import type { KeywordRead } from './keyword.js';
import { keywordItems } from './keyword.js';
import { addMana, restriction } from './mana.js';
import { player } from './player.js';
import { amount, count, equalTo, forEach, thatMany, withForEach } from './quantity.js';
import { damageRecipient, itRef, objectRef, target } from './target.js';
import { tokenPhrase } from './token.js';

type Steps = StepIR[];
const one = (s: StepIR): Steps => [s];

const who: P<PlayerRef> = player;
const cards = word('card', 'cards');
const subjectOr = (p: PlayerRef | undefined): PlayerRef => p ?? 'you';

/** A quantity after the amount: "for each ..." multiplies a plain 1. */
const amountEach: P<Quantity> = map(seq(alt(amount, thatMany), opt(forEach)), ([n, each]) => withForEach(n, each));

const draw: P<Steps> = alt(
  map(seq(opt(who), word('draw', 'draws'), count, cards, opt(forEach)), ([p, , n, , each]) => {
    const q = withForEach(n, each);
    return q === null ? null : one({ op: 'draw', who: subjectOr(p), n: q });
  }),
  map(seq(opt(who), word('draw', 'draws'), cards, equalTo), ([p, , , q]) => one({ op: 'draw', who: subjectOr(p), n: q })),
);

const simplePlayerCards = (verb: string[], op: 'discard' | 'mill'): P<Steps> =>
  map(seq(opt(who), word(...verb), count, cards), ([p, , n]) => one({ op, who: subjectOr(p), n }));

const scry: P<Steps> = map(seq(opt(who), word('scry', 'scries', 'surveil', 'surveils'), amount), ([p, w, n]) =>
  one({ op: w.startsWith('scr') ? 'scry' : 'surveil', who: subjectOr(p), n }));

const life = (verbs: string[], op: 'gainLife' | 'loseLife'): P<Steps> => alt(
  map(seq(opt(who), word(...verbs), amountEach, word('life')), ([p, , n]) => one({ op, who: subjectOr(p), n })),
  map(seq(opt(who), word(...verbs), word('life'), equalTo), ([p, , , n]) => one({ op, who: subjectOr(p), n })),
  map(seq(opt(who), word(...verbs), word('life'), lit('for each'), filterPhrase), ([p, , , , f]) => one({ op, who: subjectOr(p), n: { count: f.f } })),
);

/** Who deals the damage: "~" (the source itself, left out of the IR), "it", a target. */
const damageSource: P<Ref> = alt<P<Ref>[]>(
  map(lit('~'), () => ({ t: 'self' as const })), itRef, target,
  map(lit('enchanted creature'), () => ({ t: 'enchanted' as const })), map(lit('equipped creature'), () => ({ t: 'equipped' as const })),
);

/** The source is left out when it is the ability's own source. */
const withFrom = (s: StepIR & { op: 'damage' }, from: Ref | undefined): StepIR => (from && from.t !== 'self' ? { ...s, from } : s);

const damage: P<Steps> = alt(
  map(seq(opt(damageSource), word('deal', 'deals'), amountEach, word('damage'), word('to'), damageRecipient),
    ([from, , n, , , to]) => one(withFrom({ op: 'damage', n, to }, from))),
  map(seq(opt(damageSource), word('deal', 'deals'), word('damage'), equalTo, word('to'), damageRecipient),
    ([from, , , n, , to]) => one(withFrom({ op: 'damage', n, to }, from))),
  map(seq(opt(damageSource), word('deal', 'deals'), word('damage'), word('to'), damageRecipient, equalTo),
    ([from, , , , to, n]) => one(withFrom({ op: 'damage', n, to }, from))),
);

const create: P<Steps> = alt(
  map(seq(word('create', 'creates'), tokenPhrase), ([, r]) => {
    const s: StepIR = { op: 'token', spec: r.spec, n: r.n, ...(r.tapped ? { tapped: true as const } : {}), ...(r.attacking ? { attacking: true as const } : {}) };
    return one(s);
  }),
  map(word('investigate'), () => one({ op: 'token', spec: { colors: [], supertypes: [], types: ['artifact'], subtypes: ['Clue'], abilities: [], predefined: 'Clue' }, n: 1 })),
);

const counterKind: P<string> = tok((tk) => (tk.k === 'pt' ? tk.p + '/' + tk.t : tk.k === 'word' && !['counter', 'counters', 'a', 'an'].includes(tk.w) && tk.n === undefined ? tk.w : null));

const counters: P<Steps> = alt(
  map(seq(word('put'), count, counterKind, word('counter', 'counters'), word('on'), objectRef, opt(forEach)), ([, n, kind, , , on, each]) => {
    const q = withForEach(n, each);
    return q === null ? null : one({ op: 'counters', kind, n: q, on });
  }),
  map(seq(word('remove'), count, counterKind, word('counter', 'counters'), word('from'), objectRef), ([, n, kind, , , on]) =>
    one({ op: 'counters', kind, n, on, remove: true })),
);

/** "+2/-1" as two quantities; "+X/+X" with X announced. */
const ptChange: P<[Quantity, Quantity]> = tok((tk) => {
  if (tk.k !== 'pt' || !/^[+-]/.test(tk.p) || !/^[+-]/.test(tk.t)) return null;
  const q = (s: string): Quantity | null => {
    const body = s.slice(1);
    if (body === 'X') return s.startsWith('+') ? { x: true } : null;
    return /^\d+$/.test(body) ? (s.startsWith('-') ? 0 - Number(body) : Number(body)) : null;
  };
  const p = q(tk.p);
  const t = q(tk.t);
  return p === null || t === null ? null : [p, t];
});

const quoted: P<string> = tok((tk) => (tk.k === 'quote' ? tk.text : null));

/** A granted keyword as an ability (CR 702), parameters kept. */
export function kwAbility(k: KeywordRead): AbilityIR {
  const { kw, ...extra } = k;
  return keywordAbility(kw, extra);
}

/** What "gains" or "has" grants: keywords, a quoted ability, or both. */
export const granted: P<AbilityIR[]> = (t, i, c) => {
  const r = alt<P<AbilityIR[] | null>[]>(
    map(seq(keywordItems, word('and'), quoted), ([ks, , q]) => {
      const nested = c.compileQuoted(q);
      return nested.length === 0 ? null : [...ks.map(kwAbility), ...nested];
    }),
    map(keywordItems, (ks) => ks.map(kwAbility)),
    map(quoted, (q) => {
      const nested = c.compileQuoted(q);
      return nested.length === 0 ? null : nested;
    }),
  )(t, i, c);
  return r && r.v ? { v: r.v, i: r.i } : null;
};

const pump: P<Steps> = alt(
  map(seq(objectRef, word('get', 'gets', 'gain', 'gains'), ptChange, alt(seq(punct(','), word('and')), word('and'), punct(',')), opt(word('gain', 'gains', 'has')), granted, duration), ([what, , [p, tg], , , abilities, dur]) =>
    [{ op: 'pump', what, p, t: tg, dur }, { op: 'grant', what: { t: 'it' }, abilities, dur }] as Steps),
  map(seq(objectRef, word('get', 'gets', 'gain', 'gains'), ptChange, duration), ([what, , [p, tg], dur]) => one({ op: 'pump', what, p, t: tg, dur })),
  map(seq(objectRef, word('gain', 'gains'), granted, duration), ([what, , abilities, dur]) => one({ op: 'grant', what, abilities, dur })),
);

const verbRef = (verb: string, op: 'destroy' | 'exile' | 'tap' | 'untap' | 'counter'): P<Steps> =>
  map(seq(word(verb), objectRef), ([, what]) => one({ op, what }));

const ownersHand = alt(lit("to its owner's hand"), lit("to their owner's hand"), lit("to their owners' hands"), lit("to its owners hand"), lit("to their owner's hands"), lit('to your hand'));

const zoneMoves: P<Steps> = alt(
  map(seq(word('return'), objectRef, ownersHand), ([, what]) => one({ op: 'returnToHand', what })),
  map(seq(word('return'), objectRef, lit('to the battlefield'), opt(alt(lit('under your control'), lit("under its owner's control"), lit("under their owner's control"))), opt(word('tapped'))),
    ([, what, , , tapped]) => one(tapped ? { op: 'move', what, to: 'battlefield', tapped: true } : { op: 'move', what, to: 'battlefield' })),
  map(seq(word('put'), objectRef, lit('onto the battlefield'), opt(lit('under your control')), opt(word('tapped'))),
    ([, what, , , tapped]) => one(tapped ? { op: 'move', what, to: 'battlefield', tapped: true } : { op: 'move', what, to: 'battlefield' })),
  map(seq(word('put'), objectRef, lit('into your hand')), ([, what]) => one({ op: 'returnToHand', what })),
  map(seq(word('put'), objectRef, lit("on top of its owner's library")), ([, what]) => one({ op: 'move', what, to: 'library', pos: 'top' })),
  map(seq(word('put'), objectRef, lit("on the bottom of its owner's library")), ([, what]) => one({ op: 'move', what, to: 'library', pos: 'bottom' })),
);

const sacrifice: P<Steps> = map(seq(word('sacrifice'), alt(lit('~'), itRef)), ([, r]) => one({ op: 'sacrifice', what: r === '~' ? { t: 'self' } : (r as Ref) }));

const fight: P<Steps> = map(seq(objectRef, word('fights', 'fight'), objectRef), ([a, , b]) => one({ op: 'fight', a, b }));

const control: P<Steps> = map(seq(lit('gain control of'), objectRef, opt(duration)), ([, what, dur]) => one({ op: 'control', what, dur: dur ?? 'permanent' }));

const putWhere = alt(
  map(seq(lit('onto the battlefield'), opt(word('tapped'))), ([, tapped]) => ({ to: 'battlefield' as const, tapped: tapped !== undefined })),
  map(lit('into your hand'), () => ({ to: 'hand' as const, tapped: false })),
);

const search: P<Steps> = map(
  seq(lit('search your library for'), count, filterPhrase, opt(seq(punct(','), word('reveal'), word('it', 'them', 'that'))), opt(punct(',')), opt(word('and')),
    word('put'), word('it', 'them', 'that'), opt(word('card', 'cards')), putWhere),
  ([, n, f, reveal, , , , , , where]) => {
    const filter = { ...f.f };
    if (filter.zone === undefined || filter.zone === 'library') delete filter.zone;
    else return null;
    const s: StepIR = { op: 'search', who: 'you', filter, to: where.to, n, ...(reveal ? { reveal: true as const } : {}), ...(where.tapped ? { tapped: true as const } : {}) };
    return one(s);
  },
);

const shuffle: P<Steps> = map(alt(lit('shuffle your library'), lit('shuffle')), () => one({ op: 'shuffle', who: 'you' }));

const attach: P<Steps> = map(seq(word('attach'), objectRef, word('to'), objectRef), ([, what, , to]) => one({ op: 'attach', what, to }));

const goad: P<Steps> = map(seq(word('goad'), objectRef), ([, what]) => one({ op: 'goad', what }));

const manaStep: P<Steps> = map(addMana, one);

/** One clause; the longest reading wins. */
export const clause: P<Steps> = longest<P<Steps>[]>(
  manaStep, draw, simplePlayerCards(['discard', 'discards'], 'discard'), simplePlayerCards(['mill', 'mills'], 'mill'), scry,
  life(['gain', 'gains'], 'gainLife'), life(['lose', 'loses'], 'loseLife'), damage, create, counters, pump,
  verbRef('destroy', 'destroy'), verbRef('exile', 'exile'), verbRef('tap', 'tap'), verbRef('untap', 'untap'), verbRef('counter', 'counter'),
  zoneMoves, sacrifice, fight, control, search, shuffle, attach, goad,
);

/** Words between clauses: ", then", "and", ",". Filler words cost nothing (docs section 3.1). */
const joiner = alt(seq(punct(','), opt(word('then', 'and'))), word('then', 'and', 'also'));

/** What effectBody tells its caller besides the steps. */
export interface EffectRead {
  steps: StepIR[];
  /** "Activate only as a sorcery" (CR 602.5d). */
  sorcery?: true;
  /** "Activate only once each turn" (CR 602.5b). */
  oncePerTurn?: true;
}

const sorceryOnly = alt(lit('activate only as a sorcery'), lit('activate this ability only any time you could cast a sorcery'), lit('activate only any time you could cast a sorcery'));
const onceEachTurn = alt(lit('activate only once each turn'), lit('activate this ability only once each turn'));

function at(t: readonly Token[], i: number, p: P<unknown>, c: ParseCtx): number | null {
  return p(t, i, c)?.i ?? null;
}

/** A chain of clauses within one sentence, toks[from, to). */
function chain(text: string, toks: readonly Token[], from: number, to: number, c: ParseCtx): StepIR[] {
  const t = toks.slice(0, to);
  const steps: StepIR[] = [];
  let i = from;
  while (i < to) {
    const j = at(t, i, joiner, c);
    if (j !== null && steps.length > 0) { i = j; continue; }
    // "Then shuffle." at the start of a sentence: a filler word (docs section 3.1).
    const then = at(t, i, seq(word('then'), opt(punct(','))), c);
    if (then !== null && i === from) { i = then; continue; }
    // "you may ...": the rest of the sentence is what may be done (CR 603.5 for triggers).
    const may = at(t, i, alt(lit('you may'), word('may')), c);
    if (may !== null) {
      steps.push({ op: 'may', who: 'you', body: { steps: chain(text, toks, may, to, c) } });
      return steps;
    }
    const r = clause(t, i, c);
    if (r && (r.i === to || at(t, r.i, joiner, c) !== null || at(t, r.i, end, c) !== null)) {
      steps.push(...r.v);
      i = r.i;
      continue;
    }
    // Not read: skip to the next joiner after which a clause reads, and keep the words.
    let k = i + 1;
    while (k < to) {
      const jj = at(t, k, joiner, c);
      if (jj !== null && jj < to && clause(t, jj, c) !== null) break;
      k++;
    }
    steps.push({ op: 'manual', text: sliceText(text, toks, i, k) });
    i = k;
  }
  return steps;
}

/** The sentences of an effect, split at full stops (quotes are single tokens, so they stay whole). */
export function sentences(toks: readonly Token[]): [number, number][] {
  const out: [number, number][] = [];
  let start = 0;
  for (let i = 0; i < toks.length; i++) {
    const tk = toks[i] as Token;
    if (tk.k === 'punct' && (tk.p === '.' || tk.p === ';')) {
      if (i > start) out.push([start, i]);
      start = i + 1;
    }
  }
  if (start < toks.length) out.push([start, toks.length]);
  return out;
}

/**
 * Reads a whole effect: its sentences, "If you do" after "you may", a spending restriction after
 * an Add, and activation limits. Never fails: what is not read becomes manual steps.
 */
export function effectBody(text: string, toks: readonly Token[], c: ParseCtx, from = 0, to = toks.length): EffectRead {
  const out: EffectRead = { steps: [] };
  for (const [s0, e] of sentences(toks.slice(0, to))) {
    if (e <= from) continue;
    const s = Math.max(s0, from);
    const t = toks.slice(0, e);
    const whole = (p: P<unknown>): boolean => p(t, s, c)?.i === e;
    if (whole(sorceryOnly)) { out.sorcery = true; continue; }
    if (whole(onceEachTurn)) { out.oncePerTurn = true; continue; }
    const last = out.steps[out.steps.length - 1];
    const r = restriction(t, s, c);
    if (r && r.i === e && last && last.op === 'addMana' && !last.restriction) {
      out.steps[out.steps.length - 1] = { ...last, restriction: r.v };
      continue;
    }
    const ifYouDo = at(t, s, seq(lit('if you do'), opt(punct(','))), c);
    if (ifYouDo !== null && last && last.op === 'may' && !last.ifYouDo) {
      out.steps[out.steps.length - 1] = { ...last, ifYouDo: { steps: chain(text, toks, ifYouDo, e, c) } };
      continue;
    }
    out.steps.push(...chain(text, toks, s, e, c));
  }
  return out;
}

export type { Duration };
