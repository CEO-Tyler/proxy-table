// Which arrows a view calls for: the pure model the overlay draws from, and the geometry helpers.
import { describe, expect, it } from 'vitest';
import { obj, objRules, prompt, seatView } from '../../testing/rulesKit.js';
import { arrowKey, arrowPath, arrowsFor, edgePoint } from './arrows.js';
import { PromptDraft } from './draft.js';

const stackItem = (id: string, targets: unknown[][], extra = {}) => ({ id, kind: 'spell', controller: 0, source: { key: 'k', name: 'Dawn Recruit' }, text: '', targets, x: null, modes: [], confidence: 'understood', inProgress: false, ...extra }) as never;
const keys = (...args: Parameters<typeof arrowsFor>): string[] => arrowsFor(...args).map(arrowKey).sort();

describe('the arrows a view calls for', () => {
  it('none on a quiet table', () => {
    expect(arrowsFor(seatView())).toEqual([]);
  });

  it('each declared attacker to the player or planeswalker it attacks, each blocker to what it blocks', () => {
    const view = seatView({
      battlefield: [obj('a1', 'Dawn Recruit'), obj('a2', 'Dawn Recruit'), obj('b1', 'Grave Whisperer', { owner: 1 }), obj('w1', 'Old Rootmother', { owner: 1 })],
      combat: { attackers: [{ id: 'a1', target: { player: 1 } }, { id: 'a2', target: { obj: 'w1' } }], blockers: [{ id: 'b1', blocking: ['a1'] }] } as never,
    });
    expect(arrowsFor(view)).toEqual([
      { kind: 'attack', from: { obj: 'a1' }, to: { player: 1 }, planned: false, strong: false },
      { kind: 'attack', from: { obj: 'a2' }, to: { obj: 'w1' }, planned: false, strong: false },
      { kind: 'block', from: { obj: 'b1' }, to: { obj: 'a1' }, planned: false, strong: false },
    ]);
  });

  it('reads combat off the permanents too, without drawing an arrow twice', () => {
    const attacker = obj('a1', 'Dawn Recruit', { rules: objRules('Dawn Recruit', { attacking: { player: 1 } }) });
    const blocker = obj('b1', 'Grave Whisperer', { owner: 1, rules: objRules('Grave Whisperer', { blocking: ['a1'] }) });
    expect(keys(seatView({ battlefield: [attacker, blocker] }))).toEqual(['attack|o:a1>p:1', 'block|o:b1>o:a1']);
    const both = seatView({ battlefield: [attacker, blocker], combat: { attackers: [{ id: 'a1', target: { player: 1 } }], blockers: [{ id: 'b1', blocking: ['a1'] }] } as never });
    expect(keys(both)).toEqual(['attack|o:a1>p:1', 'block|o:b1>o:a1']);
  });

  it('shows the attacks and blocks being picked as planned arrows', () => {
    const view = seatView({ battlefield: [obj('a1', 'Dawn Recruit'), obj('b1', 'Grave Whisperer', { owner: 1 })] });
    const attack = new PromptDraft(prompt({ k: 'attackers', options: [{ id: 'a1', targets: [{ player: 1 }] }], must: [] }, { k: 'attackers', attacks: [] }));
    expect(arrowsFor(view, attack)).toEqual([]);
    attack.clickObj('a1');
    expect(arrowsFor(view, attack)).toEqual([{ kind: 'attack', from: { obj: 'a1' }, to: { player: 1 }, planned: true, strong: false }]);
    const block = new PromptDraft(prompt({ k: 'blockers', options: [{ id: 'a1', canBlock: ['b1'], maxBlocks: 1 }] }, { k: 'blockers', blocks: [] }));
    block.clickObj('a1');
    block.clickObj('b1');
    expect(arrowsFor(view, block)).toEqual([{ kind: 'block', from: { obj: 'a1' }, to: { obj: 'b1' }, planned: true, strong: false }]);
  });

  it('points the top of the stack at its targets, and any item under the pointer, heavier', () => {
    const view = seatView({ stack: [stackItem('s2', [[{ obj: 'b1' }, { player: 1 }]]), stackItem('s1', [[{ obj: 'a1' }]])] });
    expect(keys(view)).toEqual(['target|s:s2>o:b1', 'target|s:s2>p:1']);
    expect(arrowsFor(view).every((a) => !a.strong && !a.planned)).toBe(true);
    const hover = arrowsFor(view, null, 's1');
    expect(hover.map(arrowKey).sort()).toEqual(['target|s:s1>o:a1', 'target|s:s2>o:b1', 'target|s:s2>p:1']);
    expect(hover.find((a) => 'stack' in a.from && a.from.stack === 's1')!.strong).toBe(true);
    expect(arrowsFor(view, null, 's2').every((a) => a.strong)).toBe(true);
  });

  it('points the spell being aimed at the targets picked so far', () => {
    const view = seatView({ stack: [stackItem('s1', [], { inProgress: true })] });
    const draft = new PromptDraft({ ...prompt({ k: 'targets', reqs: [{ what: 'any', min: 1, max: 1, text: 'any target' }] as never, legal: [[{ player: 1 }, { obj: 'b1' }]] }, { k: 'targets', chosen: [[{ player: 1 }]] }), for: 's1' });
    draft.clickObj('b1');
    expect(arrowsFor(view, draft)).toEqual([{ kind: 'target', from: { stack: 's1' }, to: { obj: 'b1' }, planned: true, strong: false }]);
  });
});

describe('arrow geometry', () => {
  const box = { left: 100, top: 100, width: 40, height: 60 };
  it('leaves a box at its edge, towards the other end', () => {
    expect(edgePoint(box, { x: 400, y: 130 }, 0)).toEqual({ x: 140, y: 130 });
    expect(edgePoint(box, { x: 120, y: 500 }, 0)).toEqual({ x: 120, y: 160 });
    expect(edgePoint(box, { x: 120, y: 130 })).toEqual({ x: 120, y: 130 });
  });
  it('is a curve that ends short of the middle of what it points at', () => {
    const d = arrowPath(box, { left: 400, top: 100, width: 40, height: 60 });
    expect(d).toMatch(/^M[\d.]+ [\d.]+ Q[\d.]+ [\d.]+ [\d.]+ [\d.]+$/);
    const endX = Number(d.split(' ').at(-2));
    expect(endX).toBeLessThan(400);
    expect(endX).toBeGreaterThan(380);
  });
});
