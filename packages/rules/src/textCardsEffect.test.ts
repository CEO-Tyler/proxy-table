// Every spell and enters-the-battlefield ability among the cards written as text for the random
// games (testing/table.ts TEXT_CARDS) is played once on a board where its words have something to
// do, and must change the game: an ability the reader marked understood never resolves as nothing.
// The random games (properties.node.test.ts) check the same on whatever they happen to play.
import { describe, expect, it } from 'vitest';
import type { Answer, Prompt } from './index.js';
import { isAutomatic } from './effects.js';
import { playTable, written } from './testing/play.js';
import { basic, creature } from './testing/scenario.js';
import { TEXT_CARDS, textCards } from './testing/table.js';

/** Says yes, chooses as many as it may, and otherwise takes the default. */
const eager = (p: Prompt): Answer | undefined => {
  if (p.body.k === 'yesNo') return { k: 'yesNo', yes: true };
  if (p.body.k === 'chooseObjects') return { k: 'chooseObjects', objs: p.body.from.slice(0, p.body.max) };
  return undefined;
};

/** Cards whose words need a moment this board does not have; each is played in its own test file. */
const ELSEWHERE: Record<string, string> = {
  Denial: 'counters a spell: needs one on the stack (stack tests)',
  Hold: 'prevents combat damage to and by a creature: a shield with nothing to stop is still an effect, but it needs combat to be seen',
  Dusk: 'ends the turn: the spell is exiled with the stack (CR 725.1b), so the log has no "resolves" line for it (turnsPlay.test.ts)',
  Recall: 'ends the combat phase: outside a combat phase it does nothing (CR 725.2g; turnsPlay.test.ts)',
};

const cards = textCards(0);
const spec = (name: string) => cards[TEXT_CARDS.findIndex(([n]) => n === name)]!;

function board(card: ReturnType<typeof spec>) {
  const bird = written('Test Bird', 'Creature \u{2014} Bird', '{1}{U}', 'Flying', { pt: '1/1' });
  const t = playTable({
    hands: [[card, creature('Test Spare', '{1}', 1, 1), basic('Forest'), written('Test Sting', 'Instant', '{B}', 'Each opponent loses 1 life.')], [creature('Test Other', '{1}', 1, 1), basic('Island')]],
    battlefield: [
      [creature('Test Bear', '{1}{G}', 2, 2), bird, written('Test Trinket', 'Artifact', '{1}', ''), basic('Forest'), basic('Island'), basic('Plains')],
      [creature('Test Ogre', '{2}{R}', 3, 3), creature('Test Imp', '{B}', 1, 1), written('Test Gadget', 'Artifact', '{1}', '')],
    ],
    libraries: [
      [basic('Forest'), creature('Test Cub', '{G}', 1, 1), basic('Island'), creature('Test Cub', '{G}', 1, 1), basic('Forest'), creature('Test Cub', '{G}', 1, 1)],
      [basic('Swamp'), creature('Test Rat', '{B}', 1, 1), basic('Swamp'), creature('Test Rat', '{B}', 1, 1)],
    ],
  });
  // Counters for the words about counters: something to remove, something to proliferate.
  t.d.act(0, { t: 'fix', op: { op: 'counters', on: { obj: t.sc.id('Test Bear') }, kind: '-1/-1', delta: 1 } });
  t.d.act(0, { t: 'fix', op: { op: 'counters', on: { obj: t.sc.id('Test Ogre') }, kind: '+1/+1', delta: 1 } });
  return t;
}

describe('each card written as text does something when its words have something to do', () => {
  const spells = TEXT_CARDS.filter(([, type]) => type === 'Instant' || type === 'Sorcery').map(([name]) => name);
  const enters = TEXT_CARDS.filter(([, type, , , text]) => type.startsWith('Creature') && /When ~ enters/.test(text)).map(([name]) => name);

  it('the list is the one the random games play, and all of it is carried out by the engine', () => {
    expect(spells.length + enters.length).toBeGreaterThan(40);
    for (const name of [...spells, ...enters]) expect(spec(name).extra.every(isAutomatic), name).toBe(true);
    for (const name of Object.keys(ELSEWHERE)) expect(spells, name).toContain(name);
  });

  it.each(spells.filter((name) => !(name in ELSEWHERE)))('%s', (name) => {
    const card = spec(name);
    const t = board(card);
    const events = t.cast(0, card.card.name, eager).map((e) => e.e.k);
    expect(events).toContain('resolve');
    expect(events, card.card.text).not.toContain('noEffect');
    expect(t.asked.map((p) => p.body.k)).not.toContain('resolveByHand');
  });

  it.each(enters)('%s: its enters ability', (name) => {
    const card = spec(name);
    const t = board(card);
    // An opponent lost life this turn, for the words that ask.
    t.cast(0, 'Test Sting');
    const events = t.cast(0, card.card.name, eager).map((e) => e.e.k);
    expect(events.filter((k) => k === 'resolve').length, 'the creature and its ability').toBeGreaterThanOrEqual(2);
    expect(events, card.card.text).not.toContain('noEffect');
    expect(t.asked.map((p) => p.body.k)).not.toContain('resolveByHand');
  });
});
