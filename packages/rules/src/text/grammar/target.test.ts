import { describe, expect, it } from 'vitest';
import type { Ref, TargetReq } from '../../ir.js';
import { parseWith } from '../testing.js';
import { damageRecipient, objectRef, targetReq } from './target.js';

describe('targetReq (CR 115)', () => {
  it.each<[string, Omit<TargetReq, 'text'> | null]>([
    ['target creature', { what: 'object', filter: { types: ['creature'] }, min: 1, max: 1 }],
    ['any target', { what: 'any', min: 1, max: 1 }],
    ['any other target', { what: 'any', filter: { other: true }, min: 1, max: 1 }],
    ['up to two target creatures', { what: 'object', filter: { types: ['creature'] }, min: 0, max: 2 }],
    ['target player', { what: 'player', players: 'any', min: 1, max: 1 }],
    ['target opponent', { what: 'player', players: 'opponent', min: 1, max: 1 }],
    ['another target Soldier you control', { what: 'object', filter: { subtypes: ['Soldier'], controller: 'you', other: true }, min: 1, max: 1 }],
    ['target creature or planeswalker', { what: 'object', filter: { types: ['creature', 'planeswalker'] }, min: 1, max: 1 }],
    ['target creature or player', { what: 'any', filter: { types: ['creature'] }, min: 1, max: 1 }],
    ['target spell', { what: 'object', filter: { zone: 'stack' }, min: 1, max: 1 }],
    ['target whatsit', null],
    ['a creature', null],
  ])('%s', (text, expected) => {
    const r = parseWith(targetReq, text);
    if (expected === null) return expect(r).toBeNull();
    expect(r).toStrictEqual({ ...expected, text });
  });

  it('keeps the words as written in its text, lower-cased except names', () => {
    expect(parseWith(targetReq, 'Target Creature You Control')?.text).toBe('target creature you control');
  });
});

describe('objectRef and damageRecipient', () => {
  it.each<[string, Ref | null]>([
    ['~', { t: 'self' }],
    ['it', { t: 'it' }],
    ['enchanted creature', { t: 'enchanted' }],
    ['equipped creature', { t: 'equipped' }],
    ['each creature you control', { t: 'each', filter: { types: ['creature'], controller: 'you' } }],
    ['creatures your opponents control', { t: 'each', filter: { types: ['creature'], controller: 'opponent' } }],
  ])('object %s', (text, expected) => expect(parseWith(objectRef, text)).toStrictEqual(expected));

  it.each<[string, Ref | null]>([
    ['each opponent', { t: 'player', p: 'eachOpponent' }],
    ['each player', { t: 'player', p: 'eachPlayer' }],
    ['defending player', { t: 'player', p: 'defendingPlayer' }],
    ['you', { t: 'player', p: 'you' }],
    ['that player', { t: 'bound', name: 'player' }],
  ])('recipient %s', (text, expected) => expect(parseWith(damageRecipient, text)).toStrictEqual(expected));
});
