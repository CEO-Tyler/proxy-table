import { describe, expect, it } from 'vitest';
import type { StepIR } from '../../ir.js';
import { parseWith } from '../testing.js';
import { addMana } from './mana.js';

describe('mana abilities (CR 106, 605)', () => {
  it.each<[string, StepIR | null]>([
    ['add {G}', { op: 'addMana', choices: [['G']], n: 1 }],
    ['add {C}{C}', { op: 'addMana', choices: [['C', 'C']], n: 1 }],
    ['add {2}', { op: 'addMana', choices: [['C', 'C']], n: 1 }],
    ['add {W}{U}', { op: 'addMana', choices: [['W', 'U']], n: 1 }],
    ['add {R} or {G}', { op: 'addMana', choices: [['R'], ['G']], n: 1 }],
    ['add {B}, {R}, or {G}', { op: 'addMana', choices: [['B'], ['R'], ['G']], n: 1 }],
    ['add one mana of any color', { op: 'addMana', choices: 'anyColor', n: 1 }],
    ['add two mana of any one color', { op: 'addMana', choices: 'anyColor', n: 2 }],
    ["add one mana of any color in your commander's color identity", { op: 'addMana', choices: 'commanderIdentity', n: 1 }],
    ['add {G} for each Elf you control', { op: 'addMana', choices: [['G']], n: { count: { subtypes: ['Elf'], controller: 'you' } } }],
    ['add some mana', null],
  ])('%s', (text, expected) => expect(parseWith(addMana, text)).toStrictEqual(expected));
});
