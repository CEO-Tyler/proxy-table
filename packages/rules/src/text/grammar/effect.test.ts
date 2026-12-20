import { describe, expect, it } from 'vitest';
import type { Ref, TargetReq } from '../../ir.js';
import { parseWith } from '../testing.js';
import { clause } from './effect.js';

const tgt = (text: string, what: Partial<TargetReq> = {}): Ref => ({ t: 'target', i: 0, req: { what: 'object', filter: { types: ['creature'] }, min: 1, max: 1, ...what, text } });
const T1 = tgt('target creature');

describe('effect clauses (CR 701)', () => {
  it.each<[string, unknown]>([
    ['draw a card', [{ op: 'draw', who: 'you', n: 1 }]],
    ['draw two cards', [{ op: 'draw', who: 'you', n: 2 }]],
    ['target player draws a card', [{ op: 'draw', who: 'targetPlayer', n: 1 }]],
    ['each opponent discards a card', [{ op: 'discard', who: 'eachOpponent', n: 1 }]],
    ['mill three cards', [{ op: 'mill', who: 'you', n: 3 }]],
    ['scry 2', [{ op: 'scry', who: 'you', n: 2 }]],
    ['surveil 1', [{ op: 'surveil', who: 'you', n: 1 }]],
    ['you gain 3 life', [{ op: 'gainLife', who: 'you', n: 3 }]],
    ['each opponent loses 2 life', [{ op: 'loseLife', who: 'eachOpponent', n: 2 }]],
    ["target player loses life equal to ~'s power", [{ op: 'loseLife', who: 'targetPlayer', n: { stat: 'power', of: { t: 'self' } } }]],
    ['~ deals 3 damage to any target', [{ op: 'damage', n: 3, to: { t: 'target', i: 0, req: { what: 'any', min: 1, max: 1, text: 'any target' } } }]],
    ['~ deals 2 damage to each opponent', [{ op: 'damage', n: 2, to: { t: 'player', p: 'eachOpponent' } }]],
    ['it deals damage equal to its power to target creature', [{ op: 'damage', n: { stat: 'power', of: { t: 'it' } }, to: T1, from: { t: 'it' } }]],
    ['create a Treasure token', [{ op: 'token', spec: { colors: [], supertypes: [], types: ['artifact'], subtypes: ['Treasure'], abilities: [], predefined: 'Treasure' }, n: 1 }]],
    ['investigate', [{ op: 'token', spec: { colors: [], supertypes: [], types: ['artifact'], subtypes: ['Clue'], abilities: [], predefined: 'Clue' }, n: 1 }]],
    ['put a +1/+1 counter on target creature', [{ op: 'counters', kind: '+1/+1', n: 1, on: T1 }]],
    ['put two +1/+1 counters on ~', [{ op: 'counters', kind: '+1/+1', n: 2, on: { t: 'self' } }]],
    ['put a +1/+1 counter on each creature you control', [{ op: 'counters', kind: '+1/+1', n: 1, on: { t: 'each', filter: { types: ['creature'], controller: 'you' } } }]],
    ['target creature gets +2/+2 until end of turn', [{ op: 'pump', what: T1, p: 2, t: 2, dur: 'untilEOT' }]],
    ['creatures you control get +1/+0 until end of turn', [{ op: 'pump', what: { t: 'each', filter: { types: ['creature'], controller: 'you' } }, p: 1, t: 0, dur: 'untilEOT' }]],
    ['target creature gains flying until end of turn', [{ op: 'grant', what: T1, abilities: [{ kind: 'keyword', kw: 'flying', conf: 'understood' }], dur: 'untilEOT' }]],
    ['target creature gets +1/+1 and gains trample until end of turn', [
      { op: 'pump', what: T1, p: 1, t: 1, dur: 'untilEOT' },
      { op: 'grant', what: { t: 'it' }, abilities: [{ kind: 'keyword', kw: 'trample', conf: 'understood' }], dur: 'untilEOT' },
    ]],
    ['destroy target artifact', [{ op: 'destroy', what: tgt('target artifact', { filter: { types: ['artifact'] } }) }]],
    ['destroy all creatures', [{ op: 'destroy', what: { t: 'each', filter: { types: ['creature'] } } }]],
    ['exile target creature an opponent controls', [{ op: 'exile', what: tgt('target creature an opponent controls', { filter: { types: ['creature'], controller: 'opponent' } }) }]],
    ['tap target creature', [{ op: 'tap', what: T1 }]],
    ['untap ~', [{ op: 'untap', what: { t: 'self' } }]],
    ['counter target spell', [{ op: 'counter', what: tgt('target spell', { filter: { zone: 'stack' } }) }]],
    ["return target creature to its owner's hand", [{ op: 'returnToHand', what: T1 }]],
    ['sacrifice ~', [{ op: 'sacrifice', what: { t: 'self' } }]],
    ['gain control of target creature until end of turn', [{ op: 'control', what: T1, dur: 'untilEOT' }]],
    ['search your library for a basic land card, put it onto the battlefield tapped', [{ op: 'search', who: 'you', filter: { types: ['land'], supertypes: ['basic'] }, to: 'battlefield', n: 1, tapped: true }]],
    ['shuffle', [{ op: 'shuffle', who: 'you' }]],
    ['goad target creature', [{ op: 'goad', what: T1 }]],
    ['each player sacrifices a creature', [{ op: 'playerSacrifices', who: 'eachPlayer', filter: { types: ['creature'] }, n: 1 }]],
    ["target creature can't block this turn", [{ op: 'rule', what: T1, rule: 'cantBlock', dur: 'untilEOT' }]],
    ['transform ~', [{ op: 'transform', what: { t: 'self' } }]],
    ['ponder the orb', null],
  ])('%s', (text, expected) => expect(parseWith(clause, text)).toStrictEqual(expected));
});
