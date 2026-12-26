// Played: "If ..., it deals 3 damage to each creature and each player instead": the spell deals it,
// once; the creatures it damages deal nothing (CR 608.2c).
import { expect, it } from 'vitest';
import { playTable, readings, written } from './testing/play.js';

it('the damage "instead" comes from the spell, once to each player', () => {
  const storm = written('Test Storm', 'Sorcery', '{1}', '~ deals 1 damage to each creature and each player. If you control a Forest, it deals 3 damage to each creature and each player instead.');
  expect(readings(storm)).toStrictEqual(['understood']);
  const ox = (name: string) => written(name, 'Creature — Ox', '{3}', '', { pt: '2/5' });
  const forest = written('Test Grove', 'Land — Forest', '', '');
  const t = playTable({ battlefield: [[forest, ox('Test Ox')], [ox('Their Ox')]], hands: [[storm], []] });
  const before = [t.life(0), t.life(1)];
  t.cast(0, 'Test Storm');
  expect([t.life(0), t.life(1)]).toStrictEqual([before[0]! - 3, before[1]! - 3]);
  expect([t.sc.find('Test Ox').damage, t.sc.find('Their Ox').damage]).toStrictEqual([3, 3]);
});
