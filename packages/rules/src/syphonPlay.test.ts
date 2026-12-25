// Syphon, the group's own keyword: "Whenever this creature deals combat damage, put a +1/+1
// counter on it. For each creature dealt combat damage by this creature this way, put a -1/-1
// counter on that creature."
import { describe, expect, it } from 'vitest';
import { describe as line } from './log.js';
import type { GameEvent } from './events.js';
import { fight, playTable, readings, written } from './testing/play.js';
import { compileText } from './text/compile.js';
import type { CardSpec } from './testing/scenario.js';

const beast = (name: string, pt: string, text = ''): CardSpec => written(name, 'Creature — Beast', '{1}{G}', text, { pt });
const counters = (t: ReturnType<typeof playTable>, name: string) => t.sc.find(name).counters;
const names = ['Ann', 'Bea'];

describe('syphon', () => {
  it('is read from card text', () => {
    expect(compileText('Syphon')).toMatchObject([{ kind: 'keyword', kw: 'syphon', conf: 'understood' }]);
    expect(readings(beast('Test Leech', '2/2', 'Flying, syphon'))).toEqual(['understood', 'understood']);
  });

  it('grows when it deals combat damage to a player, once', () => {
    const t = playTable({ battlefield: [[beast('Test Leech', '2/2', 'Syphon')], []] });
    fight(t, [['Test Leech', 1]]);
    expect(counters(t, 'Test Leech')).toEqual({ '+1/+1': 1 });
    expect(t.asked.filter((p) => p.body.k === 'orderTriggers')).toEqual([]);
  });

  it('shrinks every creature it hit, and grows once for the whole hit', () => {
    const t = playTable({ battlefield: [[beast('Test Leech', '4/4', 'Syphon')], [beast('Wall A', '0/5'), beast('Wall B', '0/5')]] });
    fight(t, [['Test Leech', 1]], [['Wall A', 'Test Leech'], ['Wall B', 'Test Leech']], (prompt) =>
      prompt.body.k === 'assignDamage' ? { k: 'assignDamage', amounts: [2, 2] } : undefined);
    expect(counters(t, 'Test Leech')).toEqual({ '+1/+1': 1 });
    expect(counters(t, 'Wall A')).toEqual({ '-1/-1': 1 });
    expect(counters(t, 'Wall B')).toEqual({ '-1/-1': 1 });
    expect(t.asked.filter((p) => p.body.k === 'orderTriggers')).toEqual([]);
  });

  it('works when it blocks', () => {
    const t = playTable({ battlefield: [[beast('Test Brute', '2/6')], [beast('Test Leech', '1/5', 'Syphon')]] });
    fight(t, [['Test Brute', 1]], [['Test Leech', 'Test Brute']]);
    expect(counters(t, 'Test Leech')).toEqual({ '+1/+1': 1 });
    expect(counters(t, 'Test Brute')).toEqual({ '-1/-1': 1 });
  });

  it('gives a creature that died of the damage nothing, and still grows', () => {
    const t = playTable({ battlefield: [[beast('Test Leech', '3/3', 'Syphon')], [beast('Test Cub', '1/1')]] });
    fight(t, [['Test Leech', 1]], [['Test Cub', 'Test Leech']]);
    expect(t.sc.find('Test Cub').zone).toBe('graveyard');
    expect(counters(t, 'Test Leech')).toEqual({ '+1/+1': 1 });
  });

  it('does nothing without combat damage', () => {
    const t = playTable({ battlefield: [[beast('Test Leech', '0/3', 'Syphon')], []] });
    fight(t, [['Test Leech', 1]]);
    expect(counters(t, 'Test Leech')).toEqual({});
  });

  it('writes both counters in the log', () => {
    const t = playTable({ battlefield: [[beast('Test Leech', '2/2', 'Syphon')], [beast('Wall A', '0/5')]] });
    const events: GameEvent[] = fight(t, [['Test Leech', 1]], [['Wall A', 'Test Leech']]);
    const lines = events.map((e) => line(t.sc.state, t.sc.lib, e, names) ?? '');
    expect(lines.join('\n')).toMatch(/Test Leech gets a \+1\/\+1 counter/);
    expect(lines.join('\n')).toMatch(/Wall A gets a -1\/-1 counter/);
  });
});
