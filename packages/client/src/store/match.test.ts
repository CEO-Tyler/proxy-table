import { describe, expect, it } from 'vitest';
import { added, matchLine } from './match.js';

describe('emotes and sounds in chat', () => {
  it('reads a line that is only an emote or a sound', () => {
    expect(matchLine('Dan: :emote-goblin-guide-gus:')).toEqual({ who: 'Dan', kind: 'emote', id: 'emote-goblin-guide-gus' });
    expect(matchLine('Dan: :sound-airhorn:')).toEqual({ who: 'Dan', kind: 'sound', id: 'sound-airhorn' });
  });

  it('leaves everything else as ordinary chat', () => {
    expect(matchLine('Dan: :emote-nothing:')).toBeNull();
    expect(matchLine('Dan: look :sound-airhorn:')).toBeNull();
    expect(matchLine('Dan draws a card.')).toBeNull();
  });

  it('finds only the new lines, also when old ones dropped off the start', () => {
    expect(added(['a', 'b'], ['a', 'b', 'c'])).toEqual(['c']);
    expect(added(['a', 'b', 'c'], ['b', 'c', 'd'])).toEqual(['d']);
    expect(added(['a', 'a'], ['a', 'a', 'a'])).toEqual(['a']);
    expect(added(['a'], ['a'])).toEqual([]);
    expect(added([], ['a'])).toEqual(['a']);
  });
});
