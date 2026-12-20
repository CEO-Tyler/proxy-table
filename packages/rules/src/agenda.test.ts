import { describe, expect, it } from 'vitest';
import { ask, dropPending, isWaiting, makePrompt, openPrompts, pushTask, pushTasks, recordAnswer, takeAnswer, takeAnswers } from './agenda.js';
import type { Prompt } from './prompts.js';
import { invariants, task, type GameState } from './state.js';
import { scenario } from './testing/scenario.js';

const yesNo = (s: GameState, seat: number, title = 'deciding'): Prompt =>
  makePrompt(s, { seat, title, body: { k: 'yesNo', text: 'Well?' }, default: { k: 'yesNo', yes: false } });

describe('the agenda', () => {
  it('runs the last pushed task first, and pushTasks keeps the order given', () => {
    const { state } = scenario();
    pushTask(state, task({ k: 'endStep' }));
    pushTasks(state, [task({ k: 'declareAttackers' }), task({ k: 'turnBasedAction', step: 'draw' })]);
    expect([state.agenda.pop()?.k, state.agenda.pop()?.k, state.agenda.pop()?.k]).toStrictEqual(['declareAttackers', 'turnBasedAction', 'endStep']);
  });

  it('builds tasks with stage 0 and an empty memo', () => {
    expect(task({ k: 'cast', obj: 'o1', sub: 'targets' })).toStrictEqual({ k: 'cast', obj: 'o1', sub: 'targets', stage: 0, memo: {} });
  });
});

describe('prompts', () => {
  it('makePrompt gives a random id and refuses a default of the wrong shape', () => {
    const { state } = scenario();
    const a = yesNo(state, 0);
    const b = yesNo(state, 0);
    expect(a.id).toMatch(/^p[0-9a-z]{10}$/);
    expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ seat: 0, for: null, private: false, title: 'deciding' });
    expect(() => makePrompt(state, { seat: 0, title: '', body: { k: 'x', max: null }, default: { k: 'yesNo', yes: true } })).toThrow(/default is not an answer/);
  });

  it('ask queues the continuation and waits; takeAnswers hands the answers over and clears', () => {
    const { state } = scenario({ players: 3 });
    const p = yesNo(state, 1);
    expect(isWaiting(state)).toBe(false);
    ask(state, p, task({ k: 'endStep' }));
    expect(isWaiting(state)).toBe(true);
    expect(state.agenda.at(-1)?.k).toBe('endStep');
    expect(invariants(state)).toStrictEqual([]);
    expect(() => takeAnswers(state)).toThrow(/not every prompt is answered/);
    expect(() => ask(state, yesNo(state, 0), task({ k: 'endStep' }))).toThrow(/already waiting/);

    expect(recordAnswer(state, 1, p.id, { k: 'yesNo', yes: true })).toBeNull();
    expect(isWaiting(state)).toBe(false);
    expect(state.pending).not.toBeNull();
    expect(takeAnswers(state)).toStrictEqual({ prompts: [p], answers: [{ k: 'yesNo', yes: true }] });
    expect(state.pending).toBeNull();
    expect(() => takeAnswers(state)).toThrow(/nothing was asked/);
  });

  it.each<[string, number, string | null, unknown, RegExp]>([
    ['another seat', 0, null, { k: 'yesNo', yes: true }, /another player/],
    ['an unknown prompt', 1, 'pnothing', { k: 'yesNo', yes: true }, /no longer open/],
    ['the wrong kind of answer', 1, null, { k: 'x', x: 1 }, /not an answer/],
    ['a malformed answer', 1, null, { k: 'yesNo', yes: 'maybe' }, /not an answer/],
  ])('recordAnswer refuses %s and stores nothing', (_label, seat, promptId, answer, reason) => {
    const { state } = scenario();
    const p = yesNo(state, 1);
    ask(state, p, task({ k: 'endStep' }));
    expect(recordAnswer(state, seat, promptId ?? p.id, answer)).toMatch(reason);
    expect(state.pending?.answers).toStrictEqual([null]);
  });

  it('a sequential group opens one prompt at a time, in order (CR 101.4)', () => {
    const { state } = scenario({ players: 3 });
    const [a, b, c] = [yesNo(state, 0), yesNo(state, 1), yesNo(state, 2)];
    ask(state, [a, b, c], task({ k: 'endStep' }));
    expect(openPrompts(state)).toStrictEqual([a]);
    expect(openPrompts(state, 1)).toStrictEqual([]);
    expect(recordAnswer(state, 1, b.id, { k: 'yesNo', yes: true })).toMatch(/no longer open/);
    expect(recordAnswer(state, 0, a.id, { k: 'yesNo', yes: true })).toBeNull();
    expect(openPrompts(state)).toStrictEqual([b]);
    expect(recordAnswer(state, 0, a.id, { k: 'yesNo', yes: false })).toMatch(/no longer open/);
    expect(recordAnswer(state, 1, b.id, { k: 'yesNo', yes: false })).toBeNull();
    expect(isWaiting(state)).toBe(true);
    expect(recordAnswer(state, 2, c.id, { k: 'yesNo', yes: true })).toBeNull();
    expect(takeAnswers(state).answers).toStrictEqual([{ k: 'yesNo', yes: true }, { k: 'yesNo', yes: false }, { k: 'yesNo', yes: true }]);
  });

  it('a parallel group opens every prompt at once (CR 101.4a)', () => {
    const { state } = scenario({ players: 3 });
    const [a, b, c] = [yesNo(state, 0), yesNo(state, 1), yesNo(state, 2)];
    ask(state, [a, b, c], task({ k: 'endStep' }), 'parallel');
    expect(openPrompts(state)).toStrictEqual([a, b, c]);
    expect(openPrompts(state, 2)).toStrictEqual([c]);
    expect(recordAnswer(state, 2, c.id, { k: 'yesNo', yes: true })).toBeNull();
    expect(openPrompts(state)).toStrictEqual([a, b]);
    expect(recordAnswer(state, 0, a.id, { k: 'yesNo', yes: true })).toBeNull();
    expect(isWaiting(state)).toBe(true);
    expect(recordAnswer(state, 1, b.id, { k: 'yesNo', yes: true })).toBeNull();
    expect(isWaiting(state)).toBe(false);
  });

  it('takeAnswer returns the one answer of the expected kind', () => {
    const { state } = scenario();
    const p = yesNo(state, 0);
    ask(state, p, task({ k: 'endStep' }));
    recordAnswer(state, 0, p.id, { k: 'yesNo', yes: true });
    expect(() => takeAnswer(state, 'x')).toThrow(/expected one x answer/);
    ask(state, p, task({ k: 'endStep' }));
    recordAnswer(state, 0, p.id, { k: 'yesNo', yes: true });
    expect(takeAnswer(state, 'yesNo')).toStrictEqual({ k: 'yesNo', yes: true });
  });

  it('dropPending removes the prompts and the task waiting for them', () => {
    const { state } = scenario();
    pushTask(state, task({ k: 'declareAttackers' }));
    ask(state, yesNo(state, 0), task({ k: 'endStep' }));
    expect(dropPending(state)?.k).toBe('endStep');
    expect(state.pending).toBeNull();
    expect(state.agenda.map((t) => t.k)).toStrictEqual(['declareAttackers']);
    expect(dropPending(state)).toBeNull();
    expect(() => ask(state, [], task({ k: 'endStep' }))).toThrow(/no prompts/);
  });
});
