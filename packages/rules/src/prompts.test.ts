import { describe, expect, it } from 'vitest';
import { isAnswerShape, type Answer, type PaymentPlan, type PromptBody } from './prompts.js';

const plan: PaymentPlan = { taps: [{ source: 'o1', ability: 0, produce: ['G'] }], fromPool: [0, 1], life: 0, x: null };
const req = { what: 'object' as const, min: 1, max: 1, text: 'target creature' };

/** One body of every kind, with an answer of the right shape. */
const GOOD: [PromptBody, Answer][] = [
  [{ k: 'mulligan', handSize: 7, free: true }, { k: 'mulligan', keep: true }],
  [{ k: 'bottom', n: 1, from: ['o1', 'o2'] }, { k: 'bottom', objs: ['o1'] }],
  [{ k: 'targets', reqs: [req, req], legal: [[{ obj: 'o1' }], [{ player: 0 }]] }, { k: 'targets', chosen: [[{ obj: 'o1' }], [{ player: 0 }]] }],
  [{ k: 'modes', min: 1, max: 2, texts: ['a', 'b'] }, { k: 'modes', modes: [0, 1] }],
  [{ k: 'x', max: null }, { k: 'x', x: 3 }],
  [{ k: 'divide', total: 3, among: [{ obj: 'o1' }, { player: 1 }], min: 1 }, { k: 'divide', amounts: [2, 1] }],
  [{ k: 'pay', cost: { parts: [] }, plan }, { k: 'pay', plan }],
  [{ k: 'orderTriggers', items: [{ id: 't1', source: 'o1', text: 'a' }, { id: 't2', source: null, text: 'b' }] }, { k: 'orderTriggers', order: ['t2', 't1'] }],
  [{ k: 'attackers', options: [{ id: 'o1', targets: [{ player: 1 }] }], must: [] }, { k: 'attackers', attacks: [{ id: 'o1', target: { player: 1 } }] }],
  [{ k: 'blockers', options: [{ id: 'o2', canBlock: ['o1'], maxBlocks: 1 }] }, { k: 'blockers', blocks: [{ id: 'o2', attackers: ['o1'] }] }],
  [{ k: 'assignDamage', source: 'o1', total: 4, recipients: [{ obj: 'o2' }, { player: 1 }], lethal: [2, 0], trample: true }, { k: 'assignDamage', amounts: [2, 2] }],
  [{ k: 'replacement', options: ['a', 'b'] }, { k: 'replacement', choice: 1 }],
  [{ k: 'commanderToCommand', obj: 'o1', from: 'battlefield', to: 'graveyard' }, { k: 'commanderToCommand', move: true }],
  [{ k: 'yesNo', text: 'Draw a card?' }, { k: 'yesNo', yes: false }],
  [{ k: 'chooseObjects', from: ['o1', 'o2'], min: 0, max: 2, text: 'Discard' }, { k: 'chooseObjects', objs: [] }],
  [{ k: 'choosePlayer', options: [0, 2], text: 'Who?' }, { k: 'choosePlayer', seat: 2 }],
  [{ k: 'chooseColor', options: ['W', 'U'], text: 'Color?' }, { k: 'chooseColor', color: 'U' }],
  [{ k: 'chooseNumber', min: -2, max: 5, text: 'How many?' }, { k: 'chooseNumber', n: -1 }],
  [{ k: 'chooseType', options: ['Elf'], free: true, text: 'Type?' }, { k: 'chooseType', type: 'Goblin' }],
  [{ k: 'legend', objs: ['o1', 'o2'] }, { k: 'legend', keep: 'o2' }],
  [{ k: 'confirmReading', obj: 'o1', explained: 'Deals 2 damage.' }, { k: 'confirmReading', apply: true }],
  [{ k: 'resolveByHand', obj: null, text: 'Do the thing.' }, { k: 'resolveByHand', done: true }],
];

const BY_KIND = GOOD.map(([body, answer]) => [body.k, body, answer] as const);

const bodyOf = (kind: PromptBody['k']): PromptBody => {
  const found = GOOD.find(([body]) => body.k === kind);
  if (!found) throw new Error('no sample body of kind ' + kind);
  return found[0];
};

describe('isAnswerShape', () => {
  it('has a sample of every prompt kind', () => {
    // A new PromptBody kind must be added to GOOD (and to isAnswerShape): this list is the reminder.
    expect(GOOD.map(([body]) => body.k).sort()).toStrictEqual([
      'assignDamage', 'attackers', 'blockers', 'bottom', 'chooseColor', 'chooseNumber', 'chooseObjects', 'choosePlayer', 'chooseType',
      'commanderToCommand', 'confirmReading', 'divide', 'legend', 'modes', 'mulligan', 'orderTriggers', 'pay', 'replacement',
      'resolveByHand', 'targets', 'x', 'yesNo',
    ]);
  });

  it.each(BY_KIND)('accepts the right shape for %s', (_kind, body, answer) => {
    expect(isAnswerShape(body, answer)).toBe(true);
    expect(isAnswerShape(body, JSON.parse(JSON.stringify(answer)))).toBe(true);
  });

  it.each(BY_KIND)('refuses every other kind of answer for %s', (_kind, body) => {
    for (const [other, answer] of GOOD) {
      // divide and assignDamage answers look alike but still carry their own k.
      if (other.k !== body.k) expect(isAnswerShape(body, answer), other.k).toBe(false);
    }
  });

  it.each(BY_KIND)('refuses a %s answer with an extra or a missing field', (_kind, body, answer) => {
    expect(isAnswerShape(body, { ...answer, extra: 1 })).toBe(false);
    expect(isAnswerShape(body, { k: answer.k })).toBe(false);
  });

  it.each<[string, unknown]>([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'yes'],
    ['a number', 1],
    ['an array', [{ k: 'yesNo', yes: true }]],
    ['an empty object', {}],
    ['no k', { yes: true }],
  ])('refuses %s for any prompt', (_label, answer) => {
    for (const [body] of GOOD) expect(isAnswerShape(body, answer)).toBe(false);
  });

  // [label, kind of prompt, a wrong answer of that kind]
  it.each<[string, PromptBody['k'], unknown]>([
    ['keep is not a boolean', 'mulligan', { k: 'mulligan', keep: 'yes' }],
    ['objs is not a list', 'bottom', { k: 'bottom', objs: 'o1' }],
    ['objs holds a number', 'bottom', { k: 'bottom', objs: [1] }],
    ['one target list for two requirements', 'targets', { k: 'targets', chosen: [[{ obj: 'o1' }]] }],
    ['a target that is neither object nor player', 'targets', { k: 'targets', chosen: [[{ card: 'o1' }], []] }],
    ['a target that is both', 'targets', { k: 'targets', chosen: [[{ obj: 'o1', player: 0 }], []] }],
    ['a target seat that is not a whole number', 'targets', { k: 'targets', chosen: [[{ player: 0.5 }], []] }],
    ['a flat target list', 'targets', { k: 'targets', chosen: [{ obj: 'o1' }, { player: 0 }] }],
    ['a negative mode', 'modes', { k: 'modes', modes: [-1] }],
    ['a fractional X', 'x', { k: 'x', x: 1.5 }],
    ['a negative X', 'x', { k: 'x', x: -1 }],
    ['X as text', 'x', { k: 'x', x: '3' }],
    ['too few amounts', 'divide', { k: 'divide', amounts: [3] }],
    ['a negative amount', 'divide', { k: 'divide', amounts: [4, -1] }],
    ['a plan missing a field', 'pay', { k: 'pay', plan: { taps: [], fromPool: [], life: 0 } }],
    ['a plan with a bad tap', 'pay', { k: 'pay', plan: { ...plan, taps: [{ source: 'o1', ability: 'first', produce: [] }] } }],
    ['a plan with negative life', 'pay', { k: 'pay', plan: { ...plan, life: -2 } }],
    ['an undefined plan', 'pay', { k: 'pay', plan: undefined }],
    ['an order of numbers', 'orderTriggers', { k: 'orderTriggers', order: [0, 1] }],
    ['an attack without a target', 'attackers', { k: 'attackers', attacks: [{ id: 'o1' }] }],
    ['an attack on a bare seat number', 'attackers', { k: 'attackers', attacks: [{ id: 'o1', target: 1 }] }],
    ['a block of one attacker, not a list', 'blockers', { k: 'blockers', blocks: [{ id: 'o2', attackers: 'o1' }] }],
    ['too many damage amounts', 'assignDamage', { k: 'assignDamage', amounts: [1, 1, 2] }],
    ['a fractional choice', 'replacement', { k: 'replacement', choice: 0.5 }],
    ['move is a number', 'commanderToCommand', { k: 'commanderToCommand', move: 1 }],
    ['yes is null', 'yesNo', { k: 'yesNo', yes: null }],
    ['a seat as text', 'choosePlayer', { k: 'choosePlayer', seat: '2' }],
    ['a color that is not one', 'chooseColor', { k: 'chooseColor', color: 'C' }],
    ['a color in lower case', 'chooseColor', { k: 'chooseColor', color: 'u' }],
    ['a fractional number', 'chooseNumber', { k: 'chooseNumber', n: 1.5 }],
    ['a type that is not text', 'chooseType', { k: 'chooseType', type: 5 }],
    ['keep is a list', 'legend', { k: 'legend', keep: ['o1'] }],
    ['apply is text', 'confirmReading', { k: 'confirmReading', apply: 'true' }],
    ['done is false', 'resolveByHand', { k: 'resolveByHand', done: false }],
  ])('refuses a malformed answer: %s', (_label, kind, answer) => {
    expect(isAnswerShape(bodyOf(kind), answer)).toBe(false);
  });

  it('checks shape only, not legality', () => {
    // More cards than asked, objects that were not offered, an unknown mode: all for the asking module to refuse.
    expect(isAnswerShape(bodyOf('bottom'), { k: 'bottom', objs: ['o9', 'o8', 'o7'] })).toBe(true);
    expect(isAnswerShape(bodyOf('modes'), { k: 'modes', modes: [7] })).toBe(true);
    expect(isAnswerShape(bodyOf('x'), { k: 'x', x: 1000000 })).toBe(true);
    expect(isAnswerShape(bodyOf('legend'), { k: 'legend', keep: 'onothing' })).toBe(true);
  });

  it('does not trip over answers built on odd prototypes', () => {
    const sneaky = Object.create({ k: 'yesNo', yes: true }) as object;
    expect(isAnswerShape(bodyOf('yesNo'), sneaky)).toBe(false);
    expect(isAnswerShape(bodyOf('yesNo'), JSON.parse('{"k":"yesNo","yes":true,"__proto__":{"x":1}}'))).toBe(false);
  });
});
