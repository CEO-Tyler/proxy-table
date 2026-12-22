import { describe, expect, it } from 'vitest';
import { lex } from '../lexer.js';
import { alt, lit, longest, many, map, not, number, opt, punct, seq, slot, whole, word } from './kit.js';
import { PLAIN_CTX } from './kit.js';

const run = <T>(p: Parameters<typeof whole<T>>[0], text: string): T | null => whole(p)(lex(text), 0, PLAIN_CTX)?.v ?? null;

describe('the combinator kit', () => {
  it('word matches any of its spellings, number words included', () => {
    expect(run(word('draw', 'draws'), 'Draws')).toBe('draws');
    expect(run(number, 'three')).toBe(3);
    expect(run(number, '12')).toBe(12);
    expect(run(number, '+1')).toBeNull();
  });
  it('lit reads words, ~, punctuation, choices and symbols', () => {
    expect(run(lit("~ can't be blocked"), "~ can't be blocked.")).toBe("~ can't be blocked");
    expect(run(lit('(a|an) card'), 'an card')).toBe('(a|an) card');
    expect(run(lit('{T} :'), '{T}:')).toBe('{T} :');
    expect(run(lit('gets +1/+1'), 'gets +1/+1')).toBe('gets +1/+1');
  });
  it('seq gives the tuple, alt the first success, longest the furthest', () => {
    expect(run(seq(word('draw'), number), 'draw 2')).toStrictEqual(['draw', 2]);
    expect(run(alt(word('a'), word('b')), 'b')).toBe('b');
    const p = longest(map(word('draw'), () => 'short'), map(seq(word('draw'), word('two')), () => 'long'));
    expect(run(p, 'draw two')).toBe('long');
  });
  it('opt and many', () => {
    expect(run(seq(opt(word('you')), word('draw')), 'draw')).toStrictEqual([undefined, 'draw']);
    expect(run(many(word('a', 'b'), punct(',')), 'a, b, a')).toStrictEqual(['a', 'b', 'a']);
    expect(run(many(word('a'), undefined, 1), '')).toBeNull();
  });
  it('slot labels a capture; not reads nothing', () => {
    expect(run(slot('n', number), 'four')).toStrictEqual({ n: 4 });
    expect(run(seq(not(word('x')), word('y')), 'y')).toStrictEqual([true, 'y']);
  });
  it('whole allows one trailing full stop and nothing else', () => {
    expect(run(word('flying'), 'flying.')).toBe('flying');
    expect(run(word('flying'), 'flying haste')).toBeNull();
  });
});
