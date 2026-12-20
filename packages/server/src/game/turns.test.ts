import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '@proxytable/shared';
import { newGame, joined, started, drain, errors, me, handCard } from './testkit.js';

describe('turn flow', () => {
  it('passTurn untaps the next player, draws them a card, and skips only the first player\'s first draw', () => {
    const { game } = started();
    const first = game.viewFor(0).turn!.activeSeat;
    const next = 1 - first;
    expect(game.viewFor(0).turn).toEqual({ activeSeat: first, phase: 'Untap', number: 1 });

    // First player walks to Main1: no draw on turn 1 (skipFirstDraw default).
    game.applyMessage(first, { t: 'phase', phase: 'Main1' });
    expect(game.viewFor(first).hand).toHaveLength(7);

    // Both players have a tapped permanent.
    for (const s of [first, next]) {
      const iid = handCard(game, s).iid;
      game.applyMessage(s, { t: 'move', iid, to: 'battlefield', pos: { x: 10, y: 20 } });
      const onField = me(game.viewFor(s)).zones.battlefield[0]!;
      game.applyMessage(s, { t: 'tap', iid: onField.iid, tapped: true });
    }

    game.applyMessage(next, { t: 'passTurn' });
    expect(errors(game, next)).toHaveLength(1);

    game.applyMessage(first, { t: 'passTurn' });
    const v = game.viewFor(next);
    expect(v.turn).toEqual({ activeSeat: next, phase: 'Main1', number: 2 });
    expect(me(v).zones.battlefield[0]!.tapped).toBe(false);
    expect(me(v, first).zones.battlefield[0]!.tapped).toBe(true);
    expect(v.hand).toHaveLength(7); // 7 - 1 played + 1 drawn

    // Back to the first player: they draw normally on turn 3.
    game.applyMessage(next, { t: 'passTurn' });
    expect(game.viewFor(first).hand).toHaveLength(7);
    expect(me(game.viewFor(first)).zones.battlefield[0]!.tapped).toBe(false);
  });

  it('draws on turn 1 for the first player when skipFirstDraw is off', () => {
    const { game } = started(1, { skipFirstDraw: false });
    const first = game.viewFor(0).turn!.activeSeat;
    game.applyMessage(first, { t: 'phase', phase: 'Main1' });
    expect(game.viewFor(first).hand).toHaveLength(8);
    // Going back and forward again does not draw twice.
    game.applyMessage(first, { t: 'phase', phase: 'Upkeep' });
    game.applyMessage(first, { t: 'phase', phase: 'Main2' });
    expect(game.viewFor(first).hand).toHaveLength(8);
  });

  it('honours autoDraw and autoUntap off', () => {
    const { game } = started(1, { autoDraw: false, autoUntap: false });
    const first = game.viewFor(0).turn!.activeSeat;
    const next = 1 - first;
    const iid = handCard(game, next).iid;
    game.applyMessage(next, { t: 'move', iid, to: 'battlefield' });
    game.applyMessage(next, { t: 'tap', iid: me(game.viewFor(next)).zones.battlefield[0]!.iid, tapped: true });
    game.applyMessage(first, { t: 'passTurn' });
    expect(game.viewFor(next).hand).toHaveLength(6);
    expect(me(game.viewFor(next)).zones.battlefield[0]!.tapped).toBe(true);
  });

  it('phase changes are for the active player only', () => {
    const { game } = started();
    const first = game.viewFor(0).turn!.activeSeat;
    game.applyMessage(1 - first, { t: 'phase', phase: 'Combat' });
    expect(errors(game, 1 - first)).toHaveLength(1);
    game.applyMessage(first, { t: 'phase', phase: 'Combat' });
    expect(game.viewFor(0).turn!.phase).toBe('Combat');
  });

  it('any seat may pass the turn of a disconnected active player', () => {
    const { game } = started();
    const first = game.viewFor(0).turn!.activeSeat;
    game.disconnect(first);
    game.applyMessage(1 - first, { t: 'passTurn' });
    expect(game.viewFor(1 - first).turn!.activeSeat).toBe(1 - first);
  });
});

describe('attack declaration', () => {
  it('logs it, cues every connected seat and leaves the table and undo alone', () => {
    const { game } = started();
    const from = game.viewFor(0).turn!.activeSeat;
    const to = 1 - from;
    game.applyMessage(from, { t: 'life', delta: -1 });
    drain(game, 0);
    drain(game, 1);
    const before = game.viewFor(from);

    game.applyMessage(from, { t: 'attack', seat: to });

    for (const seat of [0, 1]) expect(drain(game, seat)).toContainEqual({ t: 'cue', cue: 'attack', from, to });
    const after = game.viewFor(from);
    expect(after.log.at(-1)).toMatch(/declares an attack on/);
    expect({ ...after, log: [] }).toEqual({ ...before, log: [] });
    game.applyMessage(from, { t: 'undo' });
    expect(game.viewFor(from).players[from]!.life).toBe(before.players[from]!.life + 1);
  });

  it('refuses the wrong player, a bad seat, self, and a game that has not started', () => {
    const lobby = newGame();
    joined(lobby, 'Ann');
    joined(lobby, 'Bob');
    drain(lobby, 0);
    lobby.applyMessage(0, { t: 'attack', seat: 1 });
    expect(errors(lobby, 0)).toHaveLength(1);

    const { game } = started();
    const active = game.viewFor(0).turn!.activeSeat;
    const other = 1 - active;
    game.applyMessage(other, { t: 'attack', seat: active });
    expect(errors(game, other)).toHaveLength(1);
    for (const seat of [active, -1, 2, 0.5, '1', undefined]) {
      game.applyMessage(active, { t: 'attack', seat } as unknown as ClientMsg);
      const out = drain(game, active);
      expect(out.map((m) => m.t)).toEqual(['error']);
    }
  });
});

describe('attack declaration', () => {
  it('logs it, cues every connected seat and leaves the table and undo alone', () => {
    const { game } = started();
    const from = game.viewFor(0).turn!.activeSeat;
    const to = 1 - from;
    game.applyMessage(from, { t: 'life', delta: -1 });
    drain(game, 0);
    drain(game, 1);
    const before = game.viewFor(from);

    game.applyMessage(from, { t: 'attack', seat: to });

    for (const seat of [0, 1]) expect(drain(game, seat)).toContainEqual({ t: 'cue', cue: 'attack', from, to });
    const after = game.viewFor(from);
    expect(after.log.at(-1)).toMatch(/declares an attack on/);
    expect({ ...after, log: [] }).toEqual({ ...before, log: [] });
    game.applyMessage(from, { t: 'undo' });
    expect(game.viewFor(from).players[from]!.life).toBe(before.players[from]!.life + 1);
  });

  it('refuses the wrong player, a bad seat, self, and a game that has not started', () => {
    const lobby = newGame();
    joined(lobby, 'Ann');
    joined(lobby, 'Bob');
    drain(lobby, 0);
    lobby.applyMessage(0, { t: 'attack', seat: 1 });
    expect(errors(lobby, 0)).toHaveLength(1);

    const { game } = started();
    const active = game.viewFor(0).turn!.activeSeat;
    game.applyMessage(1 - active, { t: 'attack', seat: active });
    expect(errors(game, 1 - active)).toHaveLength(1);
    for (const seat of [active, -1, 2, 0.5, '1', undefined]) {
      game.applyMessage(active, { t: 'attack', seat } as unknown as ClientMsg);
      expect(drain(game, active).map((m) => m.t)).toEqual(['error']);
    }
  });
});
