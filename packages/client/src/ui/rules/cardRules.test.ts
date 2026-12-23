// The engine's facts on cards: the P/T badge is shown only when it says something the card does not.
import type { Card } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { fakeRulesLink, obj, objRules, seatView } from '../../testing/rulesKit.js';
import { useFakeDom } from '../../testing/tableKit.js';
import { chosenLabel, keywordWords, ptShown, rulesBadges } from './cardRules.js';
import { RulesController } from './controller.js';

useFakeDom();

describe('a card\'s tooltip', () => {
  it('names keywords in words', () => {
    expect(['firstStrike', 'doubleStrike', 'flying'].map(keywordWords)).toEqual(['first strike', 'double strike', 'flying']);
  });
});

describe('the choice made as a permanent entered', () => {
  it('is said on the card in words, a chosen player by name; nothing for a permanent with no choice', () => {
    const who = (seat: number): string => ['Ann', 'Bo'][seat] ?? '?';
    expect(chosenLabel({ chosen: { color: 'R' } }, who)).toBe('chose red');
    expect(chosenLabel({ chosen: { types: ['Elf', 'Goblin'] } }, who)).toBe('chose Elf and Goblin');
    expect(chosenLabel({ chosen: { player: 1 } }, who)).toBe('chose Bo');
    expect(chosenLabel({ chosen: { word: 'Dawn' } }, who)).toBe('chose Dawn');
    expect(chosenLabel({ chosen: { name: 'Amber Idol' } }, who)).toBe('chose "Amber Idol"');
    expect(chosenLabel({}, who)).toBeNull();
    expect(chosenLabel({ chosen: {} }, who)).toBeNull();
  });
});

describe('the P/T badge', () => {
  it('shows only numbers that differ from the printed ones', () => {
    const printed: Record<string, string> = { 'Dawn Recruit': '2/2', 'Copper Warden': '1/3' };
    const battlefield = [
      obj('a', 'Dawn Recruit', { rules: objRules('Dawn Recruit', { pt: [2, 2], basePt: [2, 2] }) }),
      obj('b', 'Dawn Recruit', { rules: objRules('Dawn Recruit', { pt: [3, 3], basePt: [2, 2] }) }),
      obj('c', 'Amber Idol', { rules: objRules('Amber Idol', { pt: [4, 4], basePt: [4, 4] }) }),
      obj('d', 'Copper Warden', { rules: objRules('Copper Warden', { pt: [1, 3], basePt: [1, 3] }) }),
    ];
    const f = fakeRulesLink(seatView({ battlefield }));
    const rules = new RulesController(f.link, { card: (name) => (printed[name] ? ({ pt: printed[name] } as Card) : ({} as Card)) });
    expect(battlefield.map((o) => ptShown(rules, o))).toEqual([false, true, true, false]);
  });

  it('takes the engine\'s base P/T as printed for a card the database lacks, such as a token made from text', () => {
    const tokens = [
      obj('t1', 'Dawn Spirit', { kind: 'token', rules: objRules('Dawn Spirit', { token: true, pt: [1, 1], basePt: [1, 1] }) }),
      obj('t2', 'Dawn Spirit', { kind: 'token', rules: objRules('Dawn Spirit', { token: true, pt: [2, 2], basePt: [1, 1] }) }),
    ];
    const rules = new RulesController(fakeRulesLink(seatView({ battlefield: tokens })).link, { card: () => undefined });
    expect(tokens.map((o) => ptShown(rules, o))).toEqual([false, true]);
  });
});

describe('a card exiled with a permanent', () => {
  it('says which permanent, also when the card is face down, and nothing on any other exiled card', () => {
    const keeper = obj('k', 'Copper Warden', { rules: objRules('Copper Warden') });
    const held = obj('x1', 'Dawn Recruit', { zone: 'exile', owner: 1, rules: objRules('Dawn Recruit'), exiledWith: 'k' });
    const hidden = obj('x2', null, { zone: 'exile', owner: 1, faceDown: true, exiledWith: 'k' });
    const loose = obj('x3', 'Amber Idol', { zone: 'exile', owner: 1, rules: objRules('Amber Idol') });
    const rules = new RulesController(fakeRulesLink(seatView({ battlefield: [keeper], exile: [held, hidden, loose] })).link, { card: () => undefined });
    const badges = (o: typeof held): string[] => rulesBadges(rules, { iid: o.id, ref: null, owner: o.owner, tapped: false, faceDown: o.faceDown, counters: {}, token: false, commander: false }, 'exile')
      .filter((b) => b.className.includes('r-exiled-with')).map((b) => b.textContent ?? '');
    expect([held, hidden, loose].map(badges)).toEqual([['with Copper Warden'], ['with Copper Warden'], []]);
  });
});
