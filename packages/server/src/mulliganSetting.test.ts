// Free mulligans, chosen in the room's settings before the game starts.
import { describe, expect, it } from 'vitest';
import { act, namedDeck, registry, sit } from './testkit.js';

function table(freeMulligans?: number) {
  const room = registry().reg.create('ABCD')!;
  const ann = sit(room, 'Ann');
  const bob = sit(room, 'Bob');
  act(room, ann, namedDeck('ann'));
  act(room, bob, namedDeck('bob'));
  if (freeMulligans !== undefined) act(room, ann, { t: 'settings', freeMulligans });
  act(room, ann, { t: 'start' });
  const owed = () => ann.view().players[0]!.owedBottom;
  const mulligan = () => act(room, ann, { t: 'mulligan' });
  return { ann, mulligan, owed };
}

describe('free mulligans', () => {
  it('a free table owes a card for every mulligan unless told otherwise', () => {
    const { mulligan, owed } = table();
    mulligan();
    expect(owed()).toBe(1);
  });

  it('owes nothing for as many as the room gives away', () => {
    const { ann, mulligan, owed } = table(2);
    mulligan();
    expect(owed()).toBe(0);
    mulligan();
    expect(owed()).toBe(0);
    mulligan();
    expect(owed()).toBe(1);
    expect(ann.view().log).toContain('Ann mulligans (mulligan 1: draws 7, puts 0 on the bottom)');
    expect(ann.view().log).toContain('Ann changed the settings: 2 free mulligans');
  });

  it('goes back to the usual rule when unchosen', () => {
    const room = registry().reg.create('ABCD')!;
    const ann = sit(room, 'Ann');
    act(room, ann, { t: 'settings', freeMulligans: 2 });
    act(room, ann, { t: 'settings', freeMulligans: -1 });
    expect(ann.view().settings.freeMulligans).toBeUndefined();
  });
});
