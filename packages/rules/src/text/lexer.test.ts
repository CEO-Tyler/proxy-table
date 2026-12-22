import { describe, expect, it } from 'vitest';
import { lex, sliceText } from './lexer.js';

const kinds = (text: string): string[] => lex(text).map((t) => (t.k === 'word' ? 'w:' + t.w + (t.n !== undefined ? '=' + t.n : '') : t.k === 'num' ? 'n:' + t.sign + t.n
  : t.k === 'sym' ? 's:' + t.s : t.k === 'pt' ? 'pt:' + t.p + '/' + t.t : t.k === 'quote' ? 'q:' + t.text : t.k === 'self' ? '~' : 'p:' + t.p));

describe('lex', () => {
  it.each<[string, string[]]>([
    ['{2}{G}, {T}: Add {G}.', ['s:2', 's:G', 'p:,', 's:T', 'p::', 'w:add', 's:G', 'p:.']],
    ['Draw two cards.', ['w:draw', 'w:two=2', 'w:cards', 'p:.']],
    ['~ gets +1/+1', ['~', 'w:gets', 'pt:+1/+1']],
    ["~'s power", ['~', "w:'s", 'w:power']],
    ['a 2/2 Bear', ['w:a', 'pt:2/2', 'w:bear']],
    ['+1: Scry 1.', ['n:+1', 'p::', 'w:scry', 'n:1', 'p:.']],
    ['-2: Draw a card.', ['n:-2', 'p::', 'w:draw', 'w:a', 'w:card', 'p:.']],
    ['gets -1/-0 until', ['w:gets', 'pt:-1/-0', 'w:until']],
    ['has "{T}: Add {C}."', ['w:has', 'q:{T}: Add {C}.']],
    ['an unclosed "quote', ['w:an', 'w:unclosed', 'q:quote']],
    ["can't be blocked", ["w:can't", 'w:be', 'w:blocked']],
    ['Choose one —', ['w:choose', 'w:one=1', 'p:—']],
    ['{W/U}{G/P}{X}', ['s:W/U', 's:G/P', 's:X']],
    ['X/X Ooze', ['pt:X/X', 'w:ooze']],
  ])('%s', (text, expected) => {
    expect(kinds(text)).toStrictEqual(expected);
  });

  it('keeps offsets, so unread words are handed on verbatim', () => {
    const text = 'Draw a card, then frobnicate the Widget.';
    const toks = lex(text);
    expect(sliceText(text, toks, 5, 8)).toBe('frobnicate the Widget');
  });

  it('never throws on odd characters', () => {
    expect(() => lex('¤ ☃ {unclosed ~~ 3/ /4 ++1')).not.toThrow();
  });
});
