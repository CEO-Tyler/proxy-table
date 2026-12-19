// Mana cost parser. Pure string logic, browser-safe (no Node APIs).
//
// Cockatrice stores a card's cost as a bare string ("1WU"), a braced one
// ("{B/R}{B/R}"), or a mix of the two in one string ("1WU{U/B}", "8U",
// "1{P}{P}{P}{P}{P}"). Every notation reads to the same CostSymbol list.

export type Color = 'W' | 'U' | 'B' | 'R' | 'G';

export type CostSymbol =
  | { kind: 'generic'; n: number }
  | { kind: 'color'; c: Color }
  | { kind: 'colorless' }
  /** A hybrid symbol: pay any one option. A number is the generic option of `{2/W}`. */
  | { kind: 'hybrid'; options: (Color | 'C' | number)[] }
  /** Pay one mana or 2 life. Bare `{P}` has no `c`: one mana of any color. `{W/P}` carries its color. */
  | { kind: 'phyrexian'; c?: Color }
  | { kind: 'snow' }
  | { kind: 'x' };

const COLORS: ReadonlySet<string> = new Set(['W', 'U', 'B', 'R', 'G']);

function isColor(s: string): s is Color {
  return COLORS.has(s);
}

function isDigit(code: number): boolean {
  return code >= 48 && code <= 57; // '0'..'9'
}

function isDigits(s: string): boolean {
  if (s === '') return false;
  for (let i = 0; i < s.length; i++) {
    if (!isDigit(s.charCodeAt(i))) return false;
  }
  return true;
}

/** A run of ASCII digits as a whole number; null when it is too large to be exact. */
function toNumber(digits: string): number | null {
  const n = Number(digits);
  return Number.isSafeInteger(n) ? n : null;
}

/** A symbol written with one letter. Reads the same bare (`C`) or braced (`{C}`). */
function letterSymbol(letter: string): CostSymbol | null {
  if (isColor(letter)) return { kind: 'color', c: letter };
  switch (letter) {
    case 'C':
      return { kind: 'colorless' };
    case 'S':
      return { kind: 'snow' };
    case 'X':
      return { kind: 'x' };
    case 'P':
      return { kind: 'phyrexian' };
    default:
      return null;
  }
}

/** The text between a pair of braces: `W`, `12`, `X`, `P`, `W/P`, `B/R`, `2/W`. */
function bracedSymbol(body: string): CostSymbol | null {
  if (isDigits(body)) {
    const n = toNumber(body);
    return n === null ? null : { kind: 'generic', n };
  }
  if (!body.includes('/')) return letterSymbol(body);

  const parts = body.split('/');
  if (parts.length === 2 && (parts[0] === 'P' || parts[1] === 'P')) {
    const other = parts[0] === 'P' ? parts[1] : parts[0];
    return other !== undefined && isColor(other) ? { kind: 'phyrexian', c: other } : null;
  }

  const options: (Color | 'C' | number)[] = [];
  for (const part of parts) {
    if (isColor(part) || part === 'C') {
      options.push(part);
    } else if (isDigits(part)) {
      const n = toNumber(part);
      if (n === null) return null;
      options.push(n);
    } else {
      return null;
    }
  }
  return { kind: 'hybrid', options };
}

/**
 * Parses a mana cost into its symbols, left to right. Braced groups `{...}` and bare
 * characters may be mixed freely; a run of digits is one generic amount ("10" is 10).
 * An empty cost, a bare "0" and "{0}" are all the empty list.
 *
 * Returns null when any token is unrecognized (the caller shows "check manually").
 * Never throws.
 */
export function parseManaCost(raw: string): CostSymbol[] | null {
  const text = raw.trim();
  const symbols: CostSymbol[] = [];
  let i = 0;

  while (i < text.length) {
    const code = text.charCodeAt(i);
    let symbol: CostSymbol | null;

    if (text[i] === '{') {
      const close = text.indexOf('}', i + 1);
      if (close === -1) return null;
      symbol = bracedSymbol(text.slice(i + 1, close));
      i = close + 1;
    } else if (isDigit(code)) {
      let end = i + 1;
      while (end < text.length && isDigit(text.charCodeAt(end))) end++;
      const n = toNumber(text.slice(i, end));
      symbol = n === null ? null : { kind: 'generic', n };
      i = end;
    } else {
      symbol = letterSymbol(text[i] ?? '');
      i++;
    }

    if (symbol === null) return null;
    // Zero generic mana costs nothing: "{0}" is the empty cost, not a symbol.
    if (symbol.kind === 'generic' && symbol.n === 0) continue;
    symbols.push(symbol);
  }

  return symbols;
}
