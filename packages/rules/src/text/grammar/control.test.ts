import { describe, expect, it } from 'vitest';
import { isAutomatic } from '../../effects.js';
import type { AbilityIR, StepIR } from '../../ir.js';
import { compileText } from '../compile.js';

const one = (text: string, isSpell = true): AbilityIR => {
  const got = compileText(text, { isSpell });
  expect(got.length, text).toBe(1);
  return got[0] as AbilityIR;
};
const steps = (text: string): StepIR[] => {
  const a = one(text);
  return a.kind === 'spell' ? a.effect.steps : [];
};

describe('control wordings (CR 613.1b, 701.12)', () => {
  it('"until ~ leaves the battlefield" and "for as long as you control ~" are two durations (CR 611.2b)', () => {
    expect(steps('Gain control of target creature until ~ leaves the battlefield.')[0]).toMatchObject({ op: 'control', dur: 'whileSource' });
    expect(steps('Gain control of target creature for as long as ~ remains on the battlefield.')[0]).toMatchObject({ op: 'control', dur: 'whileSource' });
    expect(steps('Gain control of target creature for as long as you control ~.')[0]).toMatchObject({ op: 'control', dur: 'whileYouControlSource' });
  });

  it('an exchange names two single permanents, or exactly two targets', () => {
    expect(steps('Exchange control of target artifact you control and target artifact an opponent controls.')[0]).toMatchObject({ op: 'exchangeControl', a: { t: 'target', i: 0 }, b: { t: 'target', i: 1 } });
    expect(steps('Exchange control of ~ and target creature.')[0]).toMatchObject({ op: 'exchangeControl', a: { t: 'self' }, b: { t: 'target', i: 0 } });
    expect(steps('Exchange control of two target creatures.')[0]).toMatchObject({ op: 'exchangeControl', a: { t: 'target', req: { min: 2, max: 2 } } });
    for (const text of ['Exchange control of three target creatures.', 'Exchange control of target creature and each artifact.', 'Exchange control of up to two target creatures.']) {
      expect(isAutomatic(one(text)), text).toBe(false);
    }
  });

  it('control goes to one player: the player is a target before the permanent, as the words go', () => {
    expect(steps('Target opponent gains control of target creature you control.')[0]).toMatchObject({ op: 'control', who: 'targetOpponent', whoRef: { t: 'target', i: 0 }, what: { t: 'target', i: 1 }, dur: 'permanent' });
    expect(steps('You gain control of target creature.')[0]).toStrictEqual(steps('Gain control of target creature.')[0]);
    expect(isAutomatic(one('Each opponent gains control of target creature.'))).toBe(false);
  });

  it('"under their control" is read only where the effect names a player', () => {
    expect(isAutomatic(one('Choose an opponent. Return target creature card from your graveyard to the battlefield under their control.'))).toBe(true);
    expect(isAutomatic(one('Return target creature card from your graveyard to the battlefield under their control.'))).toBe(false);
  });

  it('the Aura and the permanent that enters under an opponent', () => {
    expect(one('You control enchanted creature.', false)).toMatchObject({ kind: 'static', mods: [{ layer: '2', affected: { t: 'enchanted' }, modify: { k: 'control' } }] });
    expect(one('As ~ enters, choose an opponent, ~ enters under their control.', false)).toMatchObject({ kind: 'replacement', rep: { event: 'enter', match: { what: 'self' }, apply: { k: 'entersUnder' } } });
    expect(one('As ~ enters, choose a player. ~ enters under their control.', false).conf).not.toBe('understood');
  });
});
