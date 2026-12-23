import { describe, expect, it } from 'vitest';
import { stackKindWord } from './words.js';

describe('what a thing on the stack is called', () => {
  it('a spell, a trigger, an ability', () => {
    expect([stackKindWord({ kind: 'spell' }), stackKindWord({ kind: 'triggered' }), stackKindWord({ kind: 'activated' }), stackKindWord({ kind: 'manual' })])
      .toStrictEqual(['Spell', 'Trigger', 'Ability', 'By hand']);
  });

  it('a copy of a spell says it is a copy', () => {
    expect(stackKindWord({ kind: 'spell', copy: true })).toBe('Copy');
  });
});
