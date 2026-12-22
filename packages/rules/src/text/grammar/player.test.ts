import { describe, expect, it } from 'vitest';
import type { PlayerRef } from '../../ir.js';
import { parseWith } from '../testing.js';
import { PLAYER_WORDS, player } from './player.js';

describe('player (CR 102)', () => {
  it.each<[string, PlayerRef | null]>([
    ['you', 'you'], ['each opponent', 'eachOpponent'], ['each of your opponents', 'eachOpponent'], ['each player', 'eachPlayer'],
    ['target player', 'targetPlayer'], ['defending player', 'defendingPlayer'], ['its controller', 'controllerOfIt'],
    ["that creature's controller", 'controllerOfIt'], ['its owner', 'ownerOfIt'], ['that player', 'thatPlayer'], ['target opponent', 'targetOpponent'], ['some player', null],
  ])('%s', (text, p) => expect(parseWith(player, text)).toBe(p));

  it('the canonical words read back', () => {
    for (const [p, w] of Object.entries(PLAYER_WORDS)) expect(parseWith(player, w)).toBe(p);
  });
});
