// "Whenever it attacks, add X mana in any combination of colors, where X is the total power of
// attacking creatures. Spend this mana only to cast spells. Until end of turn, you don't lose this
// mana as steps and phases end." gave no mana: the first sentence was not read, so the other two
// had nothing to speak of, and all three were left to be done by hand. Invented cards only.
import { describe, expect, it } from 'vitest';
import type { Answer, ManaType, Prompt } from './index.js';
import { legalActions, viewFor } from './index.js';
import { fight, playTable, readings, written, type Chooser, type PlayTable } from './testing/play.js';
import { creature } from './testing/scenario.js';
import { explainAbility } from './text/explain.js';

const TEXT = "Whenever Test Warlord attacks, add X mana in any combination of colors, where X is the total power of attacking creatures. Spend this mana only to cast spells. Until end of turn, you don't lose this mana as steps and phases end.";
const warlord = written('Test Warlord', 'Creature \u{2014} Human Warrior', '{2}{R}', TEXT, { pt: '3/3' });
const bear = creature('Test Bear', '{1}{G}', 2, 2);
const idol = written('Test Idol', 'Artifact', '{1}', '{2}: You gain 1 life.');
const giant = creature('Test Giant', '{3}{G}{G}', 5, 5);
const wall = creature('Test Wall', '{1}{W}', 0, 4);

/** Answers the "how many are {W}, {U}, ..." questions in order. */
const split = (...amounts: number[]): Chooser => {
  let i = 0;
  return (p: Prompt): Answer | undefined => (p.body.k === 'chooseNumber' ? { k: 'chooseNumber', n: amounts[i++] ?? 0 } : undefined);
};
const pool = (t: PlayTable, seat = 0): string => (t.sc.state.players[seat]?.pool ?? []).map((u) => u.type).sort().join('');
const table = (): PlayTable => playTable({ pools: ['', ''], battlefield: [[warlord, bear, idol], [wall]], hands: [[giant], []] });

describe('"add X mana in any combination of colors, where X is the total power of attacking creatures"', () => {
  it('is read whole: the amount, the choice, what it may be spent on and how long it stays', () => {
    expect(readings(warlord)).toStrictEqual(['understood']);
    expect(warlord.extra[0]).toMatchObject({
      kind: 'triggered', when: { ev: 'attacks' },
      effect: { steps: [{ op: 'addMana', choices: 'anyColor', combination: true, n: { total: 'power', of: { types: ['creature'], attacking: true } }, restriction: { k: 'spells' }, keep: 'untilEOT' }] },
    });
    expect(explainAbility(warlord.extra[0]!)).toMatch(/add X mana in any combination of colors.*Spend this mana only to cast spells.*don't lose this mana until end of turn/i);
  });

  it('adds the total power of the attackers, in the colours the player says', () => {
    const t = table();
    fight(t, [['Test Warlord', 1], ['Test Bear', 1]], [], split(0, 0, 0, 2));
    // 3 + 2 power attacking: no white, blue or black, two red, and the rest is green.
    expect(pool(t)).toBe('GGGRR');
    const asked = t.asked.filter((p) => p.body.k === 'chooseNumber').map((p) => (p.body.k === 'chooseNumber' ? [p.body.max, p.body.text] : []));
    expect(asked.map((a) => a[0])).toStrictEqual([5, 5, 5, 5]);
    expect(asked[3]?.[1]).toBe('Adding 5 mana in any combination: how many of the 5 left are {R}? Next: {G}.');
    expect(t.asked.some((p) => p.body.k === 'resolveByHand')).toBe(false);
  });

  it('asks no more once it is all given out, and never gives more than X', () => {
    const over = table();
    expect(() => fight(over, [['Test Warlord', 1]], [], split(1, 9))).toThrow(/Choose a number from 0 to 2/);
    const t = table();
    fight(t, [['Test Warlord', 1]], [], split(1, 2));
    expect(pool(t)).toBe('UUW');
    expect(t.asked.filter((p) => p.body.k === 'chooseNumber').map((p) => (p.body.k === 'chooseNumber' ? p.body.max : -1))).toStrictEqual([3, 2]);
  });

  it('by default it is all of one colour: the first', () => {
    const t = table();
    fight(t, [['Test Warlord', 1], ['Test Bear', 1]]);
    expect(pool(t)).toBe('WWWWW');
  });

  it('counts the attackers as they are when it resolves, only attackers, and nothing when it is zero', () => {
    const t = table();
    // The Bear stays home: only the Warlord's power counts, not the Bear's or the defender's Wall.
    fight(t, [['Test Warlord', 1]], [], split(0, 0, 0, 0));
    expect(pool(t)).toBe('GGG');
    const weak = written('Test Herald', 'Creature \u{2014} Human', '{W}', TEXT.replace('Test Warlord', 'Test Herald'), { pt: '0/2' });
    const none = playTable({ pools: ['', ''], battlefield: [[weak], []] });
    fight(none, [['Test Herald', 1]]);
    expect(pool(none)).toBe('');
    expect(none.asked.some((p) => p.body.k === 'chooseNumber' || p.body.k === 'resolveByHand')).toBe(false);
  });

  it('the mana stays through the rest of combat and the turn, and is gone when the turn ends (CR 500.5)', () => {
    const t = table();
    fight(t, [['Test Warlord', 1], ['Test Bear', 1]], [], split(0, 0, 0, 0));
    expect(t.sc.state.turn.step).toBe('main2');
    expect(pool(t)).toBe('GGGGG');
    expect(t.sc.state.players[0]?.pool.every((u) => u.keep === true && u.restriction?.k === 'spells')).toBe(true);
    t.d.run((s) => s.turn.step === 'end');
    expect(pool(t)).toBe('GGGGG');
    t.d.run((s) => s.turn.active === 1);
    expect(pool(t)).toBe('');
  });

  it('pays for a spell but not for an ability (CR 106.6)', () => {
    const t = table();
    fight(t, [['Test Warlord', 1], ['Test Bear', 1]], [], split(0, 0, 0, 0));
    // The Idol's {2} cannot be paid with it: no plan is proposed, and paying from the pool is refused.
    expect(legalActions(t.sc.state, t.sc.lib, 0).some((h) => h.action.t === 'activate')).toBe(false);
    t.d.act(0, { t: 'activate', obj: t.sc.id('Test Idol'), ability: 0 });
    const pay = t.sc.state.pending?.prompts[0] as Prompt;
    expect(pay.body).toMatchObject({ k: 'pay', plan: null });
    // Nothing is paid, and the question stays.
    t.d.act(0, { t: 'answer', prompt: pay.id, answer: { k: 'pay', plan: null } });
    expect(t.sc.state.pending?.prompts[0]?.body.k).toBe('pay');
    expect(pool(t)).toBe('GGGGG');
    t.d.act(0, { t: 'cancel' });
    expect(pool(t)).toBe('GGGGG');
    expect(t.life(0)).toBe(40);
    // The Giant is a spell: all five pay for it.
    t.cast(0, 'Test Giant');
    expect(t.sc.find('Test Giant').zone).toBe('battlefield');
    expect(pool(t)).toBe('');
  });
});

describe('the same words elsewhere', () => {
  it('a spell: "Add three mana in any combination of colors."', () => {
    const rite = written('Test Rite', 'Instant', '{1}{R}', 'Add three mana in any combination of colors.');
    expect(readings(rite)).toStrictEqual(['understood']);
    const t = playTable({ pools: ['RR', ''], hands: [[rite], []] });
    t.cast(0, 'Test Rite', split(1, 1, 0, 0));
    expect(pool(t)).toBe('GUW');
  });

  it('a choice among some colours only: "Add two mana in any combination of {R} and/or {G}."', () => {
    const grove = written('Test Grove Rite', 'Sorcery', '{2}', 'Add two mana in any combination of {R} and/or {G}.');
    expect(readings(grove)).toStrictEqual(['understood']);
    const t = playTable({ pools: ['CC', ''], hands: [[grove], []] });
    t.cast(0, 'Test Grove Rite', split(1));
    expect(pool(t)).toBe('GR');
    expect(t.asked.filter((p) => p.body.k === 'chooseNumber')).toHaveLength(1);
  });

  it('a mana ability lists every combination, and its mana can pay a cost by itself', () => {
    const prism = written('Test Prism', 'Artifact', '{3}', '{T}: Add two mana in any combination of colors.');
    expect(readings(prism)).toStrictEqual(['understood']);
    expect(prism.extra[0]).toMatchObject({ kind: 'activated', mana: true });
    const elf = creature('Test Scout', '{G}{U}', 1, 1);
    const t = playTable({ pools: ['', ''], battlefield: [[prism], []], hands: [[elf], []] });
    // Fifteen ways to make two mana of five colours.
    const hints = legalActions(t.sc.state, t.sc.lib, 0).filter((h) => h.action.t === 'manaAbility');
    expect(hints).toHaveLength(15);
    // The planner taps it for {G}{U} to cast the Scout.
    t.cast(0, 'Test Scout');
    expect(t.sc.find('Test Scout').zone).toBe('battlefield');
    expect(viewFor(t.sc.state, t.sc.lib, 0).battlefield.find((o) => o.def?.name === 'Test Prism')?.tapped).toBe(true);
    expect(pool(t)).toBe('');
  });

  it('a mana ability that keeps its mana until end of turn keeps it', () => {
    const urn = written('Test Urn', 'Artifact', '{2}', "{T}: Add {R}{R}. Until end of turn, you don't lose this mana as steps and phases end.");
    expect(readings(urn)).toStrictEqual(['understood']);
    const t = playTable({ pools: ['', ''], battlefield: [[urn], []] });
    t.d.act(0, { t: 'manaAbility', obj: t.sc.id('Test Urn'), ability: 0, choice: 0 });
    expect(pool(t)).toBe('RR');
    t.d.run((s) => s.turn.step === 'main2');
    expect(pool(t)).toBe('RR');
    t.d.run((s) => s.turn.active === 1);
    expect(pool(t)).toBe('');
  });

  it.each([
    ['the total toughness of creatures you control', 'Add X mana in any combination of colors, where X is the total toughness of creatures you control.', 'GGGGG'],
    ['the greatest power among creatures you control', 'Add X mana in any combination of colors, where X is the greatest power among creatures you control.', 'GGG'],
  ])('X as %s', (_what, text, want) => {
    const rite = written('Test Count Rite', 'Instant', '{R}', text);
    expect(readings(rite)).toStrictEqual(['understood']);
    const t = playTable({ pools: ['R', ''], battlefield: [[creature('Test Ogre', '{2}{R}', 3, 3), bear], [wall]], hands: [[rite], []] });
    t.cast(0, 'Test Count Rite', split(0, 0, 0, 0));
    expect(pool(t)).toBe(want as string);
  });
});

export type { ManaType };
