// A fix may change the game under an open question. Whatever the task that asked then finds,
// the answer must be taken and control must come back to somebody (docs/RULES-ENGINE.md 2.4):
// found by a random table that typed a "set step" fix while combat damage was being assigned.
import { describe, expect, it } from 'vitest';
import { apply, defaultAnswer, waitingOn } from './engine.js';
import { playTable } from './testing/play.js';
import { creature } from './testing/scenario.js';

describe('an answer whose question a fix made pointless', () => {
  it('assigning combat damage after a fix ended the combat: the answer is taken and the game goes on', () => {
    const t = playTable({ battlefield: [[creature('Test Ogre', '{3}{R}', 4, 4)], [creature('Test Bear', '{1}{G}', 2, 2), creature('Test Cub', '{G}', 1, 1)]] });
    const ogre = t.sc.id('Test Ogre');
    for (let i = 0; i < 100 && t.sc.state.pending?.prompts[0]?.body.k !== 'assignDamage'; i++) {
      const waiting = waitingOn(t.sc.state)[0];
      const prompt = t.sc.state.pending?.prompts[0];
      if (!waiting) throw new Error('nobody to wait for');
      if (prompt?.body.k === 'attackers') t.d.act(waiting.seat, { t: 'answer', prompt: prompt.id, answer: { k: 'attackers', attacks: [{ id: ogre, target: { player: 1 } }] } });
      else if (prompt?.body.k === 'blockers') t.d.act(waiting.seat, { t: 'answer', prompt: prompt.id, answer: { k: 'blockers', blocks: [{ id: t.sc.id('Test Bear'), attackers: [ogre] }, { id: t.sc.id('Test Cub'), attackers: [ogre] }] } });
      else t.d.act(waiting.seat, defaultAnswer(t.sc.state, t.sc.lib, waiting.seat)!);
    }
    expect(t.sc.state.pending?.prompts[0]).toMatchObject({ seat: 0, body: { k: 'assignDamage' } });
    // Somebody moves the game on by hand while the question is open.
    t.d.act(1, { t: 'fix', op: { op: 'setStep', step: 'main2', active: null } });
    expect(t.sc.state.turn.combat).toBeNull();
    // The question went with the step it belonged to (fix.ts setStep): no damage was dealt,
    // nothing is asked any more, and whoever is waited for can act.
    expect(t.sc.state.pending).toBeNull();
    expect(t.sc.find('Test Bear').damage).toBe(0);
    const waiting = waitingOn(t.sc.state);
    expect(waiting.length).toBeGreaterThan(0);
    for (const w of waiting) expect(defaultAnswer(t.sc.state, t.sc.lib, w.seat)).not.toBeNull();
    t.d.run((s) => s.turn.number > t.sc.state.turn.number, 300);
  });

  it('a spell taken off the stack by a fix while it is being paid for: the payment is no longer asked', () => {
    const t = playTable({ hands: [[creature('Test Ogre', '{3}{R}', 4, 4)], []] });
    const ogre = t.sc.id('Test Ogre');
    t.d.act(0, { t: 'cast', obj: ogre, face: 'front' });
    expect(t.sc.state.pending?.prompts[0]).toMatchObject({ seat: 0, body: { k: 'pay' } });
    const spell = t.sc.state.zones.stack.at(-1)!;
    t.d.act(1, { t: 'fix', op: { op: 'move', obj: spell, to: 'graveyard', pos: 'top', controller: null, tapped: false } });
    // The question went with the spell; whoever is waited for has a legal default.
    expect(t.sc.state.pending?.prompts.some((p) => p.body.k === 'pay') ?? false).toBe(false);
    const waiting = waitingOn(t.sc.state);
    expect(waiting.length).toBeGreaterThan(0);
    for (const w of waiting) {
      const next = defaultAnswer(t.sc.state, t.sc.lib, w.seat);
      expect(next).not.toBeNull();
      expect(apply(t.sc.state, t.sc.lib, w.seat, next!, t.sc.state.v).ok).toBe(true);
    }
  });
});
