// The search box's query language: "t:angel c:wu -c:m mv<=3 o:\"draw a card\"".
//
// Ported from Cockatrice (https://github.com/Cockatrice/Cockatrice), licensed GPL-2.0:
//   libcockatrice_filters/libcockatrice/filters/filter_string.cpp
// The grammar below is that file's PEG grammar, rule for rule (the rule names are kept), and each
// rule's meaning is that file's rule action (one change on purpose: see stringListString). Three kinds of query are read but can never match here,
// because this app's card reader does not keep what they ask about: formats and legality (f:,
// legal:, banned:, restricted:), tags (tag:, tags:), and sets by release date (e<XYZ).
import type { DbCard } from './cardDb.js';

export type CardFilter = (card: DbCard) => boolean;

/** Tests a string; lower is the same string in lower case when the caller has it ready. */
type StringMatcher = (s: string, lower?: string) => boolean;
type NumberMatcher = (n: number) => boolean;

interface Hit<T> {
  end: number;
  value: T;
}
type Rule<T> = (at: number) => Hit<T> | null;

const escapeRegExp = (text: string): string => text.replace(/[.*+?^(){}$|[\]\\]/g, (ch) => '\\' + ch);

class Parser {
  /** The furthest position any rule failed at, for the error message. */
  furthest = 0;
  constructor(readonly src: string) {}

  private fail(at: number): null {
    if (at > this.furthest) this.furthest = at;
    return null;
  }
  private lit(text: string, at: number): number | null {
    return this.src.startsWith(text, at) ? at + text.length : this.fail(at);
  }
  private cls(set: string, at: number): number | null {
    const ch = this.src[at];
    return ch !== undefined && set.includes(ch) ? at + 1 : this.fail(at);
  }
  private optLit(text: string, at: number): number {
    return this.src.startsWith(text, at) ? at + text.length : at;
  }
  /** ws <- [ ]+ */
  private ws(at: number): number | null {
    let end = at;
    while (this.src[end] === ' ') end++;
    return end > at ? end : this.fail(at);
  }
  /** ws? */
  private optWs(at: number): number {
    return this.ws(at) ?? at;
  }

  /** Start <- QueryPartList, and all of the input. */
  start(): CardFilter | null {
    const hit = this.queryPartList(0);
    if (!hit) return null;
    if (hit.end !== this.src.length) return this.fail(hit.end);
    return hit.value;
  }

  /** QueryPartList <- ComplexQueryPart ( ws ("AND" ws)? ComplexQueryPart)* ws* */
  private queryPartList: Rule<CardFilter> = (at) => {
    const first = this.complexQueryPart(at);
    if (!first) return null;
    const parts = [first.value];
    let end = first.end;
    for (;;) {
      let next = this.ws(end);
      if (next === null) break;
      const and = this.lit('AND', next);
      if (and !== null) {
        const after = this.ws(and);
        if (after !== null) next = after;
      }
      const part = this.complexQueryPart(next);
      if (!part) break;
      parts.push(part.value);
      end = part.end;
    }
    while (this.src[end] === ' ') end++;
    return { end, value: (card) => parts.every((part) => part(card)) };
  };

  /** ComplexQueryPart <- SomewhatComplexQueryPart ws "OR" ws ComplexQueryPart / SomewhatComplexQueryPart */
  private complexQueryPart: Rule<CardFilter> = (at) => {
    const left = this.somewhatComplexQueryPart(at);
    if (!left) return null;
    const ws1 = this.ws(left.end);
    const or = ws1 === null ? null : this.lit('OR', ws1);
    const ws2 = or === null ? null : this.ws(or);
    const right = ws2 === null ? null : this.complexQueryPart(ws2);
    if (right) return { end: right.end, value: (card) => left.value(card) || right.value(card) };
    return left;
  };

  /** SomewhatComplexQueryPart <- [(] QueryPartList [)] / QueryPart */
  private somewhatComplexQueryPart: Rule<CardFilter> = (at) => {
    const open = this.cls('(', at);
    if (open !== null) {
      const inner = this.queryPartList(open);
      const close = inner ? this.cls(')', inner.end) : null;
      if (inner && close !== null) return { end: close, value: inner.value };
    }
    return this.queryPart(at);
  };

  /** QueryPart <- NotQuery / SetQuery / RarityQuery / CMCQuery / FormatQuery / PowerQuery / ToughnessQuery / ColorQuery / TagQuery / TypeQuery / OracleQuery / FieldQuery / GenericQuery */
  private queryPart: Rule<CardFilter> = (at) =>
    this.notQuery(at) ??
    this.setQuery(at) ??
    this.rarityQuery(at) ??
    this.cmcQuery(at) ??
    this.formatQuery(at) ??
    this.powerQuery(at) ??
    this.toughnessQuery(at) ??
    this.colorQuery(at) ??
    this.tagQuery(at) ??
    this.typeQuery(at) ??
    this.oracleQuery(at) ??
    this.fieldQuery(at) ??
    this.genericQuery(at);

  /** NotQuery <- ('NOT' ws/'-') SomewhatComplexQueryPart */
  private notQuery: Rule<CardFilter> = (at) => {
    const not = this.lit('NOT', at);
    const start = (not === null ? null : this.ws(not)) ?? this.lit('-', at);
    if (start === null) return null;
    const dependent = this.somewhatComplexQueryPart(start);
    return dependent ? { end: dependent.end, value: (card) => !dependent.value(card) } : null;
  };

  /** SetQuery <- ('e'/'set') ws? SetQueryValue */
  private setQuery: Rule<CardFilter> = (at) => {
    const start = this.lit('e', at) ?? this.lit('set', at);
    return start === null ? null : this.setQueryValue(this.optWs(start));
  };

  /** SetQueryValue <- ([=:] ws? FlexStringValue) / (<[!][=]?> ws? FlexStringValue) / SetExpression */
  private setQueryValue: Rule<CardFilter> = (at) => {
    const is = this.cls('=:', at);
    if (is !== null) {
      const matcher = this.flexStringValue(this.optWs(is));
      if (matcher) return { end: matcher.end, value: (card) => card.setCodes.some((set) => matcher.value(set)) };
    }
    const isNot = this.cls('!', at);
    if (isNot !== null) {
      const matcher = this.flexStringValue(this.optWs(this.optLit('=', isNot)));
      if (matcher) return { end: matcher.end, value: (card) => !card.setCodes.some((set) => matcher.value(set)) };
    }
    // SetExpression <- NumericOperator ws? String: sets released before or after another. No release dates here.
    const operator = this.numericOperator(at);
    const set = operator ? this.string(this.optWs(operator.end)) : null;
    return set ? { end: set.end, value: () => false } : null;
  };

  /** OracleQuery <- 'o' ws? [:] ws? MatcherString */
  private oracleQuery: Rule<CardFilter> = (at) => {
    const o = this.lit('o', at);
    const colon = o === null ? null : this.cls(':', this.optWs(o));
    const matcher = colon === null ? null : this.matcherString(this.optWs(colon));
    return matcher ? { end: matcher.end, value: (card) => matcher.value(card.card.text, card.textLower) } : null;
  };

  /** CMCQuery <- ('cmc'/'mv') ws? NumericExpression */
  private cmcQuery: Rule<CardFilter> = (at) => {
    const start = this.lit('cmc', at) ?? this.lit('mv', at);
    const matcher = start === null ? null : this.numericExpression(this.optWs(start));
    return matcher ? { end: matcher.end, value: (card) => matcher.value(card.cmc) } : null;
  };

  /** PowerQuery <- [Pp] 'ow' 'er'? ws? NumericExpression */
  private powerQuery: Rule<CardFilter> = (at) => {
    const p = this.cls('Pp', at);
    const ow = p === null ? null : this.lit('ow', p);
    const matcher = ow === null ? null : this.numericExpression(this.optWs(this.optLit('er', ow)));
    if (!matcher) return null;
    return {
      end: matcher.end,
      value: (card) => {
        const pt = card.card.pt ?? '';
        const slash = pt.indexOf('/');
        return matcher.value(toInt(slash < 0 ? pt : pt.slice(0, slash)));
      },
    };
  };

  /** ToughnessQuery <- [Tt] 'ou' 'ghness'? ws? NumericExpression */
  private toughnessQuery: Rule<CardFilter> = (at) => {
    const t = this.cls('Tt', at);
    const ou = t === null ? null : this.lit('ou', t);
    const matcher = ou === null ? null : this.numericExpression(this.optWs(this.optLit('ghness', ou)));
    if (!matcher) return null;
    return {
      end: matcher.end,
      value: (card) => {
        const pt = card.card.pt ?? '';
        const slash = pt.indexOf('/');
        return matcher.value(slash < 0 ? 0 : toInt(pt.slice(slash + 1)));
      },
    };
  };

  /** RarityQuery <- [rR] ws? ':' ws? Rarity */
  private rarityQuery: Rule<CardFilter> = (at) => {
    const r = this.cls('rR', at);
    const colon = r === null ? null : this.lit(':', this.optWs(r));
    const rarity = colon === null ? null : this.rarity(this.optWs(colon));
    return rarity ? { end: rarity.end, value: (card) => card.card.printings.some((p) => p.rarity === rarity.value) } : null;
  };

  /** Rarity <- [Cc] 'ommon'? / [Uu] 'ncommon'? / [Rr] 'are'? / [Mm] 'ythic'? / [Ss] 'pecial'? / [a-zA-Z] [a-z]* */
  private rarity: Rule<string> = (at) => {
    const named: [string, string, string][] = [['Cc', 'ommon', 'common'], ['Uu', 'ncommon', 'uncommon'], ['Rr', 'are', 'rare'], ['Mm', 'ythic', 'mythic'], ['Ss', 'pecial', 'special']];
    for (const [first, rest, name] of named) {
      const start = this.cls(first, at);
      if (start !== null) return { end: this.optLit(rest, start), value: name };
    }
    const word = /^[a-zA-Z][a-z]*/.exec(this.src.slice(at));
    return word ? { end: at + word[0].length, value: word[0] } : this.fail(at);
  };

  /** FormatQuery <- 'f' ws? ':' ws? Format / Legality ws? ':' ws? Format. Read, but there is no legality data to match. */
  private formatQuery: Rule<CardFilter> = (at) => {
    const format: Rule<string> = (from) => {
      const word = /^[a-zA-Z][a-z]*/.exec(this.src.slice(from));
      return word ? { end: from + word[0].length, value: word[0] } : this.fail(from);
    };
    const f = this.lit('f', at);
    const colon = f === null ? null : this.lit(':', this.optWs(f));
    const first = colon === null ? null : format(this.optWs(colon));
    if (first) return { end: first.end, value: () => false };
    // Legality <- [Ll] 'egal'? / [Bb] 'anned'? / [Rr] 'estricted'
    let legality: number | null = null;
    const l = this.cls('Ll', at);
    const b = this.cls('Bb', at);
    const r = this.cls('Rr', at);
    if (l !== null) legality = this.optLit('egal', l);
    else if (b !== null) legality = this.optLit('anned', b);
    else if (r !== null) legality = this.lit('estricted', r);
    const colon2 = legality === null ? null : this.lit(':', this.optWs(legality));
    const second = colon2 === null ? null : format(this.optWs(colon2));
    return second ? { end: second.end, value: () => false } : null;
  };

  /** TypeQuery <- [tT] 'ype'? ws? [:] ws? StringValue */
  private typeQuery: Rule<CardFilter> = (at) => {
    const t = this.cls('tT', at);
    const colon = t === null ? null : this.cls(':', this.optWs(this.optLit('ype', t)));
    const matcher = colon === null ? null : this.stringValue(this.optWs(colon));
    return matcher ? { end: matcher.end, value: (card) => matcher.value(card.card.typeLine) } : null;
  };

  /** TagQuery <- [tT]('ags'/'ag') [:] String. Read, but cards carry no tags here. */
  private tagQuery: Rule<CardFilter> = (at) => {
    const t = this.cls('tT', at);
    const word = t === null ? null : (this.lit('ags', t) ?? this.lit('ag', t));
    const colon = word === null ? null : this.cls(':', word);
    const tag = colon === null ? null : this.string(colon);
    return tag ? { end: tag.end, value: () => false } : null;
  };

  /** Color <- < [Ww] 'hite'? / [Uu] / [Bb] 'lack'? / [Rr] 'ed'? / [Gg] 'reen'? / [Bb] 'lue'? >, ColorEx <- Color / [mc] */
  private colorEx: Rule<string> = (at) => {
    const named: [string, string, string][] = [['Ww', 'hite', 'W'], ['Uu', '', 'U'], ['Bb', 'lack', 'B'], ['Rr', 'ed', 'R'], ['Gg', 'reen', 'G']];
    for (const [first, rest, letter] of named) {
      const start = this.cls(first, at);
      if (start !== null) return { end: rest === '' ? start : this.optLit(rest, start), value: letter };
    }
    const other = this.cls('mc', at);
    return other === null ? null : { end: other, value: this.src[at] as string };
  };

  /** ColorQuery <- [cC] 'olor'? <[iI]?> ws? <[:!]> ws? ColorEx* */
  private colorQuery: Rule<CardFilter> = (at) => {
    const c = this.cls('cC', at);
    if (c === null) return null;
    const word = this.optLit('olor', c);
    const identityMark = this.cls('iI', word);
    const operatorAt = this.optWs(identityMark ?? word);
    const afterOperator = this.cls(':!', operatorAt);
    if (afterOperator === null) return null;
    let end = this.optWs(afterOperator);
    let parts = '';
    for (;;) {
      const color = this.colorEx(end);
      if (!color) break;
      parts += color.value;
      end = color.end;
    }
    // As in Cockatrice: only a lower-case i asks for the colour identity.
    const useIdentity = identityMark !== null && this.src[word] === 'i';
    const of = (card: DbCard): string => (useIdentity ? card.colorIdentity : card.colors);
    if (this.src[operatorAt] === ':') {
      return {
        end,
        value: (card) => {
          const match = of(card);
          if (parts.includes('m') && match.length < 2) return false;
          if (parts === 'm') return true;
          if (parts.includes('c') && match.length === 0) return true;
          return [...match].some((letter) => parts.includes(letter));
        },
      };
    }
    return {
      end,
      value: (card) => {
        const match = of(card);
        if (parts.includes('m') && match.length < 2) return false;
        if (parts.includes('c') && match.length !== 0) return false;
        for (const part of parts) if (!match.includes(part)) return false;
        return [...match].every((letter) => parts.includes(letter));
      },
    };
  };

  /** FieldQuery <- String ws? [:] ws? MatcherString / String ws? NumericExpression */
  private fieldQuery: Rule<CardFilter> = (at) => {
    const field = this.string(at);
    if (!field) return null;
    const colon = this.cls(':', this.optWs(field.end));
    const matcher = colon === null ? null : this.matcherString(this.optWs(colon));
    if (matcher) {
      return {
        end: matcher.end,
        value: (card) => {
          const value = property(card, field.value);
          return value !== undefined && matcher.value(value);
        },
      };
    }
    const numeric = this.numericExpression(this.optWs(field.end));
    if (!numeric) return null;
    return {
      end: numeric.end,
      value: (card) => {
        const value = property(card, field.value);
        return value !== undefined && numeric.value(toInt(value));
      },
    };
  };

  /** UnescapedStringListPart <- !['":<>()=! ]. */
  private unescaped(at: number): number | null {
    const ch = this.src[at];
    return ch !== undefined && !'\'":<>()=! '.includes(ch) ? at + 1 : this.fail(at);
  }
  /** UnescapedStringListPart+ */
  private unescapedRun(at: number): number | null {
    let end = at;
    for (;;) {
      const next = this.unescaped(end);
      if (next === null) break;
      end = next;
    }
    return end > at ? end : null;
  }
  /** (UnescapedStringListPart+ ws*)* */
  private words(at: number): number {
    let end = at;
    for (;;) {
      const run = this.unescapedRun(end);
      if (run === null) return end;
      end = run;
      while (this.src[end] === ' ') end++;
    }
  }

  /**
   * String <- SingleApostropheString / UnescapedStringListPart+ / ["] <NonDoubleQuoteUnlessEscaped*> ["] / ['] <NonSingleQuoteUnlessEscaped*> [']
   * SingleApostropheString <- (UnescapedStringListPart+ ws*)* ['] (UnescapedStringListPart+ ws*)*
   */
  private string: Rule<string> = (at) => {
    const beforeApostrophe = this.words(at);
    const apostrophe = this.cls("'", beforeApostrophe);
    if (apostrophe !== null) {
      const end = this.words(apostrophe);
      return { end, value: this.src.slice(at, end) };
    }
    const run = this.unescapedRun(at);
    if (run !== null) return { end: run, value: this.src.slice(at, run) };
    for (const quote of ['"', "'"]) {
      const open = this.cls(quote, at);
      if (open === null) continue;
      let end = open;
      // NonDoubleQuoteUnlessEscaped <- '\\\"'. / !["].
      for (;;) {
        if (this.src[end] === '\\' && this.src[end + 1] === quote && end + 2 < this.src.length) end += 3;
        else if (end < this.src.length && this.src[end] !== quote) end += 1;
        else break;
      }
      const close = this.cls(quote, end);
      if (close !== null) return { end: close, value: this.src.slice(open, end) };
    }
    return null;
  };

  /**
   * StringListString <- UnescapedStringListPart+
   * Different from Cockatrice on purpose: an item stops at the list's separator. There an item
   * swallows the comma after it, so "e:abc,xyz" and "t:(elf, goblin)" are never read as lists.
   */
  private stringListString(at: number, separators = ','): Hit<string> | null {
    let end = at;
    for (;;) {
      const ch = this.src[end];
      if (ch === undefined || separators.includes(ch)) break;
      const next = this.unescaped(end);
      if (next === null) break;
      end = next;
    }
    return end > at ? { end, value: this.src.slice(at, end) } : null;
  }

  /** StringList <- StringListString (ws? [,] ws? StringListString)* */
  private stringList: Rule<string[]> = (at) => {
    const first = this.stringListString(at);
    if (!first) return null;
    const values = [first.value];
    let end = first.end;
    for (;;) {
      const comma = this.cls(',', this.optWs(end));
      const next = comma === null ? null : this.stringListString(this.optWs(comma));
      if (!next) break;
      values.push(next.value);
      end = next.end;
    }
    return { end, value: values };
  };

  /** [(] StringList [)] */
  private bracketedList: Rule<string[]> = (at) => {
    const open = this.cls('(', at);
    const list = open === null ? null : this.stringList(open);
    const close = list ? this.cls(')', list.end) : null;
    return list && close !== null ? { end: close, value: list.value } : null;
  };

  /** StringValue <- String / [(] StringList [)]: whole words, any of the list. */
  private stringValue: Rule<StringMatcher> = (at) => {
    const wordMatcher = (target: string): StringMatcher => {
      const pattern = new RegExp('\\b' + escapeRegExp(target) + '\\b', 'i');
      return (s) => pattern.test(s);
    };
    const single = this.string(at);
    if (single) return { end: single.end, value: wordMatcher(single.value) };
    const list = this.bracketedList(at);
    if (!list) return null;
    const matchers = list.value.map(wordMatcher);
    return { end: list.end, value: (s) => matchers.some((matches) => matches(s)) };
  };

  /** FlexStringValue <- CompactStringSet / String / [(] StringList [)]; CompactStringSet <- StringListString ([,+] StringListString)+ */
  private flexStringValue: Rule<StringMatcher> = (at) => {
    const anyOf = (targets: string[]): StringMatcher => {
      const wanted = targets.map((t) => t.toLowerCase());
      return (s) => s.toLowerCase().split(' ').some((word) => wanted.includes(word));
    };
    const first = this.stringListString(at, ',+');
    if (first) {
      const values = [first.value];
      let end = first.end;
      for (;;) {
        const separator = this.cls(',+', end);
        const next = separator === null ? null : this.stringListString(separator, ',+');
        if (!next) break;
        values.push(next.value);
        end = next.end;
      }
      if (values.length > 1) return { end, value: anyOf(values) };
    }
    const single = this.string(at);
    if (single) return { end: single.end, value: anyOf([single.value]) };
    const list = this.bracketedList(at);
    return list ? { end: list.end, value: anyOf(list.value) } : null;
  };

  /** GenericQuery <- MatcherString: the card's name. */
  private genericQuery: Rule<CardFilter> = (at) => {
    const matcher = this.matcherString(at);
    return matcher ? { end: matcher.end, value: (card) => matcher.value(card.name, card.nameLower) } : null;
  };

  /** MatcherString <- RegexMatcher / NormalMatcher; RegexMatcher <- '/' RegexMatcherString '/'; RegexMatcherString <- ('\\/' / !'/' .)+ */
  private matcherString: Rule<StringMatcher> = (at) => {
    const open = this.lit('/', at);
    if (open !== null) {
      let end = open;
      for (;;) {
        if (this.src.startsWith('\\/', end)) end += 2;
        else if (end < this.src.length && this.src[end] !== '/') end += 1;
        else break;
      }
      const close = end > open ? this.lit('/', end) : null;
      if (close !== null) {
        let pattern: RegExp | null = null;
        try {
          pattern = new RegExp(this.src.slice(open, end), 'i');
        } catch {
          pattern = null;
        }
        return { end: close, value: (s) => pattern !== null && pattern.test(s) };
      }
    }
    const target = this.string(at);
    if (!target) return null;
    const sanitized = target.value.replace(/\\"/g, '"').replace(/\\'/g, "'").toLowerCase();
    return { end: target.end, value: (s, lower) => (lower ?? s.toLowerCase()).includes(sanitized) };
  };

  /** NumericOperator <- [=:] / <[><!][=]?> */
  private numericOperator: Rule<(value: number, arg: number) => boolean> = (at) => {
    const simple = this.cls('=:', at);
    if (simple !== null) return { end: simple, value: (s, arg) => s === arg };
    const first = this.cls('><!', at);
    if (first === null) return null;
    const end = this.optLit('=', first);
    const op = this.src.slice(at, end);
    const compare: Record<string, (s: number, arg: number) => boolean> = {
      '>': (s, arg) => s > arg,
      '>=': (s, arg) => s >= arg,
      '<': (s, arg) => s < arg,
      '<=': (s, arg) => s <= arg,
      '!=': (s, arg) => s !== arg,
    };
    return { end, value: compare[op] ?? (() => false) };
  };

  /** NumericExpression <- NumericOperator ws? NumericValue; NumericValue <- [0-9]+ */
  private numericExpression: Rule<NumberMatcher> = (at) => {
    const operator = this.numericOperator(at);
    if (!operator) return null;
    const from = this.optWs(operator.end);
    const digits = /^[0-9]+/.exec(this.src.slice(from));
    if (!digits) return this.fail(from);
    const arg = Number.parseInt(digits[0], 10);
    return { end: from + digits[0].length, value: (s) => operator.value(s, arg) };
  };
}

/** QString::toInt: a whole number, or 0 for anything else. */
function toInt(text: string): number {
  return /^\s*[+-]?\d+\s*$/.test(text) ? Number.parseInt(text, 10) : 0;
}

/** A card property by the name Cockatrice's card database gives it ("maintype:creature", "loyalty>3"). */
function property(card: DbCard, field: string): string | undefined {
  const c = card.card;
  switch (field) {
    case 'type':
      return c.typeLine;
    case 'maintype':
      return c.mainType;
    case 'manacost':
      return c.manaCost;
    case 'cmc':
      return String(card.cmc);
    case 'colors':
      return card.colors;
    case 'coloridentity':
      return card.colorIdentity;
    case 'pt':
      return c.pt;
    case 'loyalty':
      return c.loyalty;
    case 'layout':
      return c.layout;
    case 'side':
      return c.side;
    default:
      return undefined;
  }
}

export interface ParsedFilter {
  /** Accepts a card. An empty query accepts every card; a query that could not be read accepts none. */
  accept: CardFilter;
  /** Why the query could not be read, or null. */
  error: string | null;
  /** True for an empty query. */
  empty: boolean;
}

/** Reads a search expression. White space is evened out first, as Cockatrice does. */
export function parseFilterString(expr: string): ParsedFilter {
  const src = expr.trim().replace(/\s+/g, ' ');
  if (src === '') return { accept: () => true, error: null, empty: true };
  const parser = new Parser(src);
  const accept = parser.start();
  if (accept) return { accept, error: null, empty: false };
  return { accept: () => false, error: 'Error at position ' + (parser.furthest + 1) + ': the search could not be read from there', empty: false };
}
