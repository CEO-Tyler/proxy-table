// What the reader makes of wordings about dice, coins, random picks, chosen values, divided amounts
// and keyword counters (grammar/chance.ts, grammar/chanceWords.ts, settleChance.ts), and how
// explain.ts says them back. Played in chancePlay.test.ts.
import { describe, expect, it } from 'vitest';
import { isAutomatic } from '../effects.js';
import type { AbilityIR, StepIR } from '../ir.js';
import { compileText } from './compile.js';
import { explainAbility } from './explain.js';

const read = (text: string, spell = false): AbilityIR[] => compileText(text.replace(/Test Card/g, '~'), { isSpell: spell });
const steps = (a: AbilityIR | undefined): StepIR[] => (a && (a.kind === 'spell' || a.kind === 'activated' || a.kind === 'triggered') ? a.effect.steps : []);
const ops = (a: AbilityIR | undefined): string[] => steps(a).map((s) => s.op);
const automatic = (text: string, spell = false): boolean => { const all = read(text, spell); return all.length > 0 && all.every((a) => a.conf === 'understood' && isAutomatic(a)); };

describe('readings', () => {
  it.each<[string, boolean, string[]]>([
    ['{T}: Roll a d20.', false, ['roll']],
    ['{T}: Roll a six-sided die. You gain life equal to the result.', false, ['roll', 'gainLife']],
    ['{T}: Roll a 20-sided die. If the result is 10 or greater, draw a card.', false, ['roll', 'if']],
    ['{2}, {T}: Roll a d6: Exile target artifact with mana value less than or equal to the result.', false, ['roll', 'if']],
    ['Flip a coin three times. You gain 2 life for each flip you won.', true, ['flip', 'gainLife']],
    ['Flip a coin twice. Draw a card for each flip you won.', true, ['flip', 'draw']],
    ['Each opponent discards a card at random.', true, ['discard']],
    ['Target player discards two cards at random.', true, ['discard']],
    ['Choose 3 or 7. You gain life equal to the chosen number.', true, ['chooseValue', 'gainLife']],
    ['Choose a number between 1 and 4. Each opponent loses life equal to the chosen number.', true, ['chooseValue', 'loseLife']],
    ['Choose Clue or Treasure. Create a token of the chosen type.', true, ['chooseValue', 'if', 'if']],
    ['Until end of turn, target creature gains your choice of first strike, deathtouch, or haste.', true, ['grant']],
    ['Put your choice of a flying or trample counter on target creature.', true, ['counters']],
    ['Test Card deals 4 damage divided as you choose among any number of target creatures.', true, ['damage']],
    ['Test Card deals 3 damage divided as you choose among one, two, or three targets.', true, ['damage']],
    ['Distribute two +1/+1 counters among one or two target creatures you control.', true, ['counters']],
  ])('%s', (text, spell, expected) => {
    const all = read(text, spell);
    expect(all).toHaveLength(1);
    expect([all[0]?.conf, all[0] ? isAutomatic(all[0]) : false]).toStrictEqual(['understood', true]);
    expect(ops(all[0])).toStrictEqual(expected);
  });

  it('a roll with its table is one ability: the rows are conditions on the result that cover it once', () => {
    const all = read('{T}: Roll a d20:\n1-9 | You gain 1 life.\n10-19 | Draw a card.\n20 | Create a Treasure token.\n{1}: You gain 1 life.');
    expect(all.map((a) => a.kind)).toStrictEqual(['activated', 'activated']);
    expect(steps(all[0])).toMatchObject([
      { op: 'roll', sides: 20 },
      { op: 'if', cond: { c: 'compare', a: { bound: 'rolled' }, cmp: '<=', b: 9 } },
      { op: 'if', cond: { c: 'all', conds: [{ cmp: '>=', b: 10 }, { cmp: '<=', b: 19 }] } },
      { op: 'if', cond: { c: 'compare', cmp: '=', b: 20 } },
    ]);
    expect(steps(read('{T}: Roll a d6:\n1-3 | You gain 1 life.\n4+ | Draw a card.')[0])).toMatchObject([
      { op: 'roll', sides: 6 }, { op: 'if', cond: { cmp: '<=', b: 3 } }, { op: 'if', cond: { cmp: '>=', b: 4 } },
    ]);
  });

  it('"choose one at random" makes the modes random, also for two', () => {
    const one = steps(read('When ~ enters, choose one at random \u{2014}\n\u{2022} You gain 2 life.\n\u{2022} Draw a card.')[0]);
    expect(one).toMatchObject([{ op: 'modal', min: 1, max: 1, random: true }]);
    const two = steps(read('{T}: Choose two at random \u{2014}\n\u{2022} You gain 2 life.\n\u{2022} Draw a card.\n\u{2022} Each opponent loses 1 life.')[0]);
    expect(two).toMatchObject([{ op: 'modal', min: 2, max: 2, random: true }]);
    // An ordinary list of modes is not touched.
    expect(steps(read('Choose one \u{2014}\n\u{2022} You gain 2 life.\n\u{2022} Draw a card.', true)[0])[0]).not.toHaveProperty('random');
  });

  it('a cost that lists kinds of token is one sacrifice', () => {
    const [a] = read('{T}, Sacrifice a Clue, Food, or Treasure token: Draw a card.');
    expect(a?.kind === 'activated' ? a.cost : null).toMatchObject({ tap: true, parts: [{ k: 'sacrifice', n: 1, what: { t: 'choose', filter: { subtypes: ['Clue', 'Food', 'Treasure'], token: true } } }] });
  });
});

describe('what is not read (a wrong automatic reading is worse than none)', () => {
  it.each<[string, boolean]>([
    // The number is made by nothing in the same effect.
    ['You gain life equal to the result.', true],
    ['Draw cards equal to the chosen number.', true],
    ['Test Card deals 2 damage to any target for each flip you won.', true],
    // ... or only after it is used.
    ['You gain life equal to the result. Roll a d6.', true],
    // Several dice, dice with no sides.
    ['Roll two d6. You gain life equal to the result.', true],
    ['{T}: Roll a d1.', false],
    // A divided amount nobody knows as the targets are chosen.
    ['Roll a d6. Test Card deals damage equal to the result divided as you choose among any number of targets.', true],
    ['Test Card deals damage equal to the number of creatures you control divided as you choose among any number of targets.', true],
    // Two divided amounts in one effect.
    ['Test Card deals 3 damage divided as you choose among any number of targets. Distribute two +1/+1 counters among one or two target creatures.', true],
    // A choice of things that are not keywords, or of tokens the rules do not define.
    ['Target creature gains your choice of flying or "{T}: Draw a card." until end of turn.', true],
    ['Choose Blood, Food, or Gizmo. Create a token of the chosen type.', true],
    // "Chosen at random" beside a target: which of the two it is cannot be told.
    ['Target creature fights another target creature chosen at random.', true],
    // A coin flipped again "instead" on a line of its own.
    ['Flip a coin 4 times instead.', true],
  ])('%s', (text, spell) => expect(automatic(text, spell)).toBe(false));
});

describe('said back in words', () => {
  it.each<[string, boolean, string]>([
    ['{T}: Roll a d6. You gain life equal to the result.', false, '{T}: Roll a d6. You gain life equal to the result.'],
    ['Flip a coin three times. You gain 2 life for each flip you won.', true, 'Flip a coin 3 times. You gain 2 life for each flip you won.'],
    ['Each opponent discards a card at random.', true, 'Each opponent discards a card at random.'],
    ['Choose a number from 1 to 10. You lose life equal to the chosen number.', true, 'Choose a number from 1 to 10. You lose life equal to the chosen number.'],
    ['Test Card deals 5 damage divided as you choose among any number of targets.', true, '~ deals 5 damage divided as you choose among any number of targets.'],
    ['Distribute three +1/+1 counters among one, two, or three target creatures.', true, 'Distribute 3 +1/+1 counters among one, two, or three target creatures.'],
  ])('%s', (text, spell, expected) => {
    const [a] = read(text, spell);
    expect(a ? explainAbility(a) : '').toBe(expected);
  });

  it('a table, a random list and the choices have words', () => {
    const say = (text: string, spell = false): string => { const [a] = read(text, spell); return a ? explainAbility(a) : ''; };
    expect(say('{T}: Roll a d20:\n1-9 | You gain 1 life.\n10-20 | Draw a card.')).toMatch(/Roll a d20\. If the result is 9 or less, you gain 1 life\. If the result is 10 or greater, draw a card\./i);
    expect(say('When ~ enters, choose one at random \u{2014}\n\u{2022} You gain 2 life.\n\u{2022} Draw a card.')).toContain('choose one at random');
    expect(say('Target creature gains your choice of flying, vigilance, or lifelink until end of turn.', true)).toBe('Target creature gains your choice of flying, vigilance, or lifelink until end of turn.');
    expect(say('Put your choice of a flying or trample counter on target creature.', true)).toBe('Put your choice of a flying or trample counter on target creature.');
    expect(say('Choose Clue or Treasure. Create a token of the chosen type.', true)).toContain('Choose Clue or Treasure.');
  });
});
