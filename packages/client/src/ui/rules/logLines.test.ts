import { describe, expect, it } from 'vitest';
import { compactLog } from './logLines.js';

const LOG = [
  'The game starts with the rules engine. Ann goes first.',
  'Turn 1 (Ann): untap step.',
  'Turn 1 (Ann): upkeep.',
  'Turn 1 (Ann): first main phase.',
  'Ann plays Plains.',
  'Plains becomes tapped.',
  'Ann adds {W}.',
  'Ann casts Dawn Recruit.',
  'Bob: nice',
  'Bob: it becomes tapped.',
  'Turn 1 (Ann): end step.',
  'Turn 2 (Bob): untap step.',
  'Plains becomes untapped.',
  'Bob adds {G}{G}.',
];

describe('a leaving player\'s cards', () => {
  it('fold into one line from three in a row, and come back with every step', () => {
    const gone = (n: string) => n + " moves from Ann's graveyard to exile and ceases to exist.";
    const log = ['Ann loses the game at 0 life.', gone('Bear'), gone('Owl'), gone('Elk'), 'Bob wins the game.', gone('Soldier')];
    expect(compactLog(log, false).map((e) => e.text)).toEqual([
      'Ann loses the game at 0 life.',
      '3 cards leave the game and cease to exist ("Every step" lists them).',
      'Bob wins the game.',
      gone('Soldier'),
    ]);
    expect(compactLog(log, true).map((e) => e.text)).toEqual(log);
  });
});

describe('the rules log', () => {
  it('folds step and mana lines into one heading per turn', () => {
    expect(compactLog(LOG, false)).toEqual([
      { text: 'The game starts with the rules engine. Ann goes first.', kind: 'line' },
      { text: 'Turn 1 · Ann', kind: 'turn' },
      { text: 'Ann plays Plains.', kind: 'line' },
      { text: 'Ann casts Dawn Recruit.', kind: 'line' },
      { text: 'Bob: nice', kind: 'line' },
      { text: 'Bob: it becomes tapped.', kind: 'line' },
      { text: 'Turn 2 · Bob', kind: 'turn' },
    ]);
  });

  it('keeps every line available', () => {
    const all = compactLog(LOG, true);
    expect(all.filter((e) => e.kind !== 'turn').map((e) => e.text)).toEqual(LOG);
    expect(all.filter((e) => e.kind === 'detail')).toHaveLength(9);
  });
});
