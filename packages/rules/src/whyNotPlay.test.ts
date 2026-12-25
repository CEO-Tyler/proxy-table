// Why a card in hand cannot be played right now: every reason at once, in words a player can act on.
import { describe, expect, it } from 'vitest';
import { whyNot } from './casting.js';
import { playTable, written } from './testing/play.js';

const ogre = written('Test Ogre', 'Creature — Ogre', '{3}{R}', '', { pt: '4/4' });
const doom = written('Test Doom', 'Instant', '{B}', 'Destroy target creature.');
const field = written('Test Field', 'Land', '', '{T}: Add {C}.');

const reasons = (t: ReturnType<typeof playTable>, seat: number, name: string): string[] => {
  const id = t.hand(seat).find((c) => t.names([c])[0] === name)!;
  return whyNot(t.sc.state, t.sc.lib, seat, id);
};

describe('why a card cannot be played', () => {
  it('says nothing for a card that can be played', () => {
    const t = playTable({ hands: [[ogre, field], []] });
    expect(reasons(t, 0, 'Test Ogre')).toEqual([]);
    expect(reasons(t, 0, 'Test Field')).toEqual([]);
  });

  it('lists timing and mana together on somebody else\'s turn', () => {
    const t = playTable({ hands: [[], [ogre]], pools: ['', ''] });
    expect(reasons(t, 1, 'Test Ogre')).toEqual([
      'You do not have priority.',
      'You can cast Test Ogre only on your own turn.',
      'Not enough mana: it costs 4 and you cannot make that much now.',
    ]);
  });

  it('tells wrong colours from too little mana', () => {
    const t = playTable({ hands: [[ogre], []], pools: ['CCCC', ''] });
    expect(reasons(t, 0, 'Test Ogre')).toEqual(['Wrong colours: you can make enough mana, but not the colours it needs.']);
  });

  it('says when there is nothing to target', () => {
    const t = playTable({ hands: [[doom], []] });
    expect(reasons(t, 0, 'Test Doom')).toEqual(['There is nothing legal for it to target.']);
  });

  it('explains a second land', () => {
    const t = playTable({ hands: [[field, { ...field }], []] });
    t.d.act(0, { t: 'playLand', obj: t.hand(0)[0]!, face: 'front' });
    expect(reasons(t, 0, 'Test Field')).toEqual([expect.stringMatching(/land/)]);
  });

  it('answers nothing about somebody else\'s card', () => {
    const t = playTable({ hands: [[doom], [ogre]], pools: ['', ''] });
    expect(whyNot(t.sc.state, t.sc.lib, 0, t.hand(1)[0]!)).toEqual([]);
    expect(whyNot(t.sc.state, t.sc.lib, 0, t.hand(0)[0]!)).not.toEqual([]);
  });
});
