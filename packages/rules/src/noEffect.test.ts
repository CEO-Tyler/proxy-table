// An instruction the engine cannot carry out is never skipped in silence: it is asked by hand, and
// a spell or ability whose instructions changed nothing says so in the log. Invented cards only.
import { describe, expect, it } from 'vitest';
import type { GameEvent } from './index.js';
import { describeEvent, viewFor } from './index.js';
import { aimAt, playTable, spellOf, written, type PlayTable } from './testing/play.js';
import { creature, type CardSpec } from './testing/scenario.js';

const kinds = (events: GameEvent[]): string[] => events.map((e) => e.e.k);
const lines = (t: PlayTable, events: GameEvent[]): string[] => events.flatMap((e) => describeEvent(t.sc.state, t.sc.lib, e, ['Ann', 'Bob']) ?? []);
const byData = (name: string, type: 'Instant' | 'Sorcery', text: string, steps: Parameters<typeof spellOf>[1]): CardSpec => {
  const c = written(name, type, '{1}', '');
  return { ...c, card: { ...c.card, text }, extra: [spellOf(text, steps)] };
};

describe('a resolution that changes nothing', () => {
  const balm = written('Test Balm', 'Instant', '{W}', 'Remove all -1/-1 counters from target creature.');
  const bear = creature('Test Bear', '{1}{G}', 2, 2);

  it('says so in the log, once, before it resolves', () => {
    const t = playTable({ hands: [[balm], []], battlefield: [[bear], []] });
    const events = t.cast(0, 'Test Balm', aimAt(['Test Bear']));
    expect(kinds(events).filter((k) => k === 'noEffect' || k === 'resolve')).toStrictEqual(['noEffect', 'resolve']);
    expect(lines(t, events)).toContain('Test Balm changes nothing as it resolves. If it should have, use a fix.');
  });

  it('says nothing when something changed, however small', () => {
    const t = playTable({ hands: [[balm], []], battlefield: [[bear], []] });
    t.d.act(0, { t: 'fix', op: { op: 'counters', on: { obj: t.sc.id('Test Bear') }, kind: '-1/-1', delta: 1 } });
    expect(kinds(t.cast(0, 'Test Balm', aimAt(['Test Bear'])))).not.toContain('noEffect');
    for (const [text, type] of [['You gain 1 life.', 'Instant'], ['Add {G}.', 'Instant'], ['Scry 1.', 'Sorcery'], ['Creatures you control get +1/+1 until end of turn.', 'Instant'], ['Prevent all combat damage that would be dealt this turn.', 'Instant']] as const) {
      const card = written('Test Spell', type, '{1}', text);
      const u = playTable({ hands: [[card], []], battlefield: [[bear], []], libraries: [[bear, bear], []] });
      const events = u.cast(0, 'Test Spell', (p) => (p.body.k === 'chooseObjects' ? { k: 'chooseObjects', objs: p.body.from.slice(0, p.body.max) } : undefined));
      expect(kinds(events), text).toContain('resolve');
      if (text !== 'Scry 1.') expect(kinds(events), text).not.toContain('noEffect');
    }
  });

  it('a permanent spell changes the game by entering: nothing is said, of an Aura either', () => {
    const t = playTable({ hands: [[bear, written('Test Charm', 'Enchantment \u{2014} Aura', '{W}', 'Enchant creature\nEnchanted creature gets +1/+1.')], []] });
    expect(kinds(t.cast(0, 'Test Bear'))).not.toContain('noEffect');
    const events = t.cast(0, 'Test Charm', aimAt(['Test Bear']));
    expect(kinds(events)).toContain('attach');
    expect(kinds(events)).not.toContain('noEffect');
  });

  it('text done by hand with nothing done is said too', () => {
    const odd = written('Test Riddle', 'Sorcery', '{1}', 'Dance under seven moons until the tide turns.');
    const t = playTable({ hands: [[odd], []] });
    const events = t.cast(0, 'Test Riddle');
    expect(t.asked.map((p) => p.body.k)).toContain('resolveByHand');
    expect(kinds(events)).toContain('noEffect');
  });
});

describe('an instruction the engine cannot place is asked by hand, not skipped', () => {
  it('"defending player" when nothing attacks', () => {
    const jeer = byData('Test Jeer', 'Instant', 'Defending player loses 2 life.', [{ op: 'loseLife', who: 'defendingPlayer', n: 2 }]);
    const t = playTable({ hands: [[jeer], []] });
    t.cast(0, 'Test Jeer');
    const hand = t.asked.filter((p) => p.body.k === 'resolveByHand');
    expect(hand).toHaveLength(1);
    expect(hand[0]?.body).toMatchObject({ text: expect.stringContaining('could not tell who the defending player is') });
    expect(t.life(1)).toBe(40);
  });

  it('"that player" when the text named none', () => {
    const jab = byData('Test Jab', 'Sorcery', 'That player discards a card.', [{ op: 'discard', who: 'thatPlayer', n: 1 }]);
    const t = playTable({ hands: [[jab, creature('Test Bear', '{1}{G}', 2, 2)], []] });
    t.cast(0, 'Test Jab');
    expect(t.asked.filter((p) => p.body.k === 'resolveByHand').map((p) => (p.body.k === 'resolveByHand' ? p.body.text : ''))).toStrictEqual([expect.stringContaining('could not tell which player "that player" is')]);
  });

  it('a token whose size cannot be worked out is not made 0/0', () => {
    const brood = byData('Test Brood', 'Sorcery', 'Create an X/X green Ooze creature token, where X is its power.', [
      { op: 'token', n: 1, spec: { name: 'Ooze', colors: ['G'], supertypes: [], types: ['creature'], subtypes: ['Ooze'], abilities: [], power: { bound: 'nothing' }, toughness: { bound: 'nothing' } } },
    ]);
    const t = playTable({ hands: [[brood], []] });
    t.cast(0, 'Test Brood');
    expect(t.asked.filter((p) => p.body.k === 'resolveByHand')).toHaveLength(1);
    expect(viewFor(t.sc.state, t.sc.lib, 0).battlefield.filter((o) => o.kind === 'token')).toHaveLength(0);
  });

  it('sentences in a row that stay by hand are one question with all of the words', () => {
    const odd = written('Test Riddle', 'Sorcery', '{1}', 'Dance under seven moons. Sing to the tide. Then count the stars.');
    const t = playTable({ hands: [[odd], []] });
    t.cast(0, 'Test Riddle');
    const hand = t.asked.filter((p) => p.body.k === 'resolveByHand');
    expect(hand).toHaveLength(1);
    expect(hand[0]?.body).toMatchObject({ text: expect.stringMatching(/Dance under seven moons.*Sing to the tide.*count the stars/s) });
  });
});

describe('"Destroy target permanent. Its controller creates ..." on what cannot be destroyed', () => {
  it('its controller still gets the token (CR 608.2c, 702.12b)', () => {
    const upheaval = written('Test Upheaval', 'Instant', '{2}{G}', 'Destroy target permanent. Its controller creates a 3/3 green Beast creature token.');
    const rock = written('Test Rock', 'Artifact Creature \u{2014} Golem', '{3}', 'Indestructible', { pt: '2/2' });
    const t = playTable({ hands: [[upheaval], []], battlefield: [[], [rock]] });
    const events = t.cast(0, 'Test Upheaval', aimAt(['Test Rock']));
    expect(viewFor(t.sc.state, t.sc.lib, 0).battlefield.map((o) => [o.def?.name, o.controller])).toStrictEqual([['Test Rock', 1], ['Beast', 1]]);
    expect(kinds(events)).not.toContain('noEffect');
  });
});
