// The question for X always has a maximum (CR 107.3a, 601.2h): the largest X the player could pay
// for as things stand, so that every X that may be announced can be paid; and the computer player's
// answer to it is always a legal one.
import { describe, expect, it } from 'vitest';
import { decide, newMemory } from './bot/index.js';
import type { Prompt } from './prompts.js';
import { aimAt, playTable, written, type PlayTable } from './testing/play.js';
import { basic } from './testing/scenario.js';
import { viewFor } from './view.js';

const blast = () => written('Test Blast', 'Sorcery', '{X}{R}', 'Test Blast deals X damage to any target.');
const lands = (n: number) => Array.from({ length: n }, (_, i) => basic('Mountain', 'Peak ' + i));
const open = (t: PlayTable): Prompt => { const p = t.sc.state.pending?.prompts[0]; if (!p) throw new Error('nothing is asked'); return p; };
const begin = (t: PlayTable): Prompt => { t.d.act(0, { t: 'cast', obj: t.sc.id('Test Blast'), face: 'front' }); return open(t); };
const botSays = (t: PlayTable) => decide(viewFor(t.sc.state, t.sc.lib, 0), Object.assign(newMemory(), { stopsSet: true }), { level: 'steady', own: () => undefined, dice: () => 0.5 });

describe('the question for X has a maximum (CR 107.3a)', () => {
  it('it is what the lands and the pool can pay beyond the rest of the cost', () => {
    expect(begin(playTable({ pools: ['', ''], hands: [[blast()], []], battlefield: [[...lands(5)], []] })).body).toStrictEqual({ k: 'x', max: 4 });
    expect(begin(playTable({ pools: ['GG', ''], hands: [[blast()], []], battlefield: [[...lands(3)], []] })).body).toStrictEqual({ k: 'x', max: 4 });
    expect(begin(playTable({ pools: ['', ''], hands: [[blast()], []], battlefield: [[...lands(1)], []] })).body).toStrictEqual({ k: 'x', max: 0 });
  });

  it('more than that is refused, and the most can be paid', () => {
    const t = playTable({ pools: ['', ''], hands: [[blast()], []], battlefield: [[...lands(5)], []] });
    const p = begin(t);
    expect(t.d.refuse(0, { t: 'answer', prompt: p.id, answer: { k: 'x', x: 5 } })).toMatch(/at most 4/);
    t.d.act(0, { t: 'answer', prompt: p.id, answer: { k: 'x', x: 4 } });
    t.settle(aimAt([1]));
    expect(t.life(1)).toBe(36);
    expect(t.sc.state.zones.stack).toStrictEqual([]);
  });

  it('a cost reduction in force counts', () => {
    const helper = written('Test Mentor', 'Creature — Wizard', '{1}', 'Sorcery spells you cast cost {2} less to cast.', { pt: '1/1' });
    expect(begin(playTable({ pools: ['', ''], hands: [[blast()], []], battlefield: [[...lands(3), helper], []] })).body).toStrictEqual({ k: 'x', max: 4 });
  });
});

describe('the computer player and X', () => {
  it('announces what it can pay, and the game goes on to the end of the spell', () => {
    const t = playTable({ pools: ['', ''], hands: [[blast()], []], battlefield: [[...lands(4)], []] });
    begin(t);
    const a = botSays(t);
    expect(a).toStrictEqual({ t: 'answer', prompt: open(t).id, answer: { k: 'x', x: 3 } });
    t.d.act(0, a!);
    for (let i = 0; i < 20 && t.sc.state.pending?.prompts[0]?.seat === 0; i++) t.d.act(0, botSays(t)!);
    t.settle();
    expect(t.sc.find('Test Blast').zone).toBe('graveyard');
  });

  it('with nothing to pay X with it takes the spell back rather than cast it for nothing', () => {
    const t = playTable({ pools: ['', ''], hands: [[blast()], []], battlefield: [[...lands(1)], []] });
    begin(t);
    expect(botSays(t)).toStrictEqual({ t: 'cancel' });
  });
});
