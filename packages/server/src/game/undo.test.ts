import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '@proxytable/shared';
import { Game } from '../game.js';
import { deckFor, newGame, joined, started, drain, errors, me, handCard } from './testkit.js';

describe('undo', () => {
  it('reverses only the requester\'s last action, and only before anyone else acts', () => {
    const { game } = started();
    const play = () => game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'battlefield' });
    play();
    expect(game.viewFor(0).hand).toHaveLength(6);
    game.applyMessage(0, { t: 'undo' });
    expect(game.viewFor(0).hand).toHaveLength(7);
    expect(me(game.viewFor(0)).zones.battlefield).toHaveLength(0);
    game.applyMessage(0, { t: 'undo' }); // one step only
    expect(errors(game, 0)).toHaveLength(1);

    play();
    game.applyMessage(1, { t: 'life', delta: -1 });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toHaveLength(1);
    expect(game.viewFor(0).hand).toHaveLength(6);

    game.applyMessage(1, { t: 'undo' });
    expect(me(game.viewFor(1)).life).toBe(40);
    expect(game.viewFor(0).hand).toHaveLength(6);
  });

  it('chat, dice and refused actions do not count as acting', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'life', delta: -2 });
    game.applyMessage(1, { t: 'chat', text: 'hi' });
    game.applyMessage(1, { t: 'die', sides: 6 });
    game.applyMessage(1, { t: 'draw', n: 0 });
    game.applyMessage(0, { t: 'undo' });
    expect(me(game.viewFor(0)).life).toBe(40);
  });

  // Undoing these would roll the dice again, or show a player cards and then take that back.
  it.each([
    ['a shuffle', [{ t: 'shuffle' }]],
    ['a mulligan', [{ t: 'mulligan' }]],
    ['closing a search and shuffling', [{ t: 'look', n: 'all' }, { t: 'closeLook' }, { t: 'shuffle' }]],
  ] as [string, ClientMsg[]][])('cannot go back past %s', (_, messages) => {
    const { game } = started();
    game.applyMessage(0, { t: 'draw', n: 1 });
    for (const msg of messages) game.applyMessage(0, msg);
    const before = game.viewFor(0);
    drain(game, 0);
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual([expect.stringMatching(/nothing to undo.*shuffle/i)]);
    expect(game.viewFor(0)).toEqual(before);
  });

  it('cannot take the game back to the lobby', () => {
    const { game } = started();
    const first = game.viewFor(0).turn!.activeSeat;
    for (const seat of [0, 1]) game.applyMessage(seat, { t: 'undo' });
    expect(game.viewFor(0).started).toBe(true);
    expect(game.viewFor(0).turn!.activeSeat).toBe(first);
    const fresh = newGame();
    joined(fresh, 'Ann');
    fresh.applyMessage(0, deckFor(0));
    fresh.applyMessage(0, { t: 'start' });
    fresh.applyMessage(0, { t: 'undo' });
    expect(fresh.viewFor(0).started).toBe(true);
  });

  it('works again for what comes after a shuffle', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'shuffle' });
    game.applyMessage(0, { t: 'life', delta: -2 });
    game.applyMessage(0, { t: 'undo' });
    expect(me(game.viewFor(0)).life).toBe(40);
  });

  it('keeps the earlier step when a shuffle is refused', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'life', delta: -2 });
    game.applyMessage(0, { t: 'start' }); // refused: already started
    game.applyMessage(0, { t: 'undo' });
    expect(me(game.viewFor(0)).life).toBe(40);
  });
});

describe('undo never takes back what a player has seen', () => {
  const logsOf = (game: Game, seat: number): string[] => drain(game, seat).flatMap((m) => (m.t === 'log' ? [m.text] : []));
  const NOTHING = [expect.stringMatching(/nothing to undo/i)];

  it('a mill is final: the named cards do not go back on top', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'mill', n: 3, to: 'graveyard' });
    const line = logsOf(game, 1).find((l) => l.includes(' mills '))!;
    const named = /mills (.*) to graveyard/.exec(line)![1]!.split(', ');
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual(NOTHING);
    expect(me(game.viewFor(1), 0).zones.graveyard.map((c) => c.ref?.name)).toEqual(named);
    expect(me(game.viewFor(1), 0).libraryCount).toBe(49);
  });

  it('a draw is final: no free look at the top card', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'draw', n: 1 });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual(NOTHING);
    expect(game.viewFor(0).hand).toHaveLength(8);
  });

  it('a look and a reveal are final', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 2 });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual(NOTHING);
    expect(game.viewFor(0).looking).toHaveLength(2);
    game.applyMessage(0, { t: 'reveal', iids: [handCard(game, 0).iid] });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual(NOTHING);
    expect(game.viewFor(1).revealed).toHaveLength(1);
  });

  it('closing a look or hiding a reveal is final: undo does not bring either back', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'battlefield' });
    game.applyMessage(0, { t: 'look', n: 2 });
    game.applyMessage(0, { t: 'closeLook' });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual(NOTHING);
    expect(game.viewFor(0).looking).toHaveLength(0);

    game.applyMessage(0, { t: 'reveal', iids: [handCard(game, 0).iid] });
    game.applyMessage(0, { t: 'hideRevealed' });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual(NOTHING);
    expect(game.viewFor(1).revealed).toHaveLength(0);
  });

  it('a pass or a phase change that draws a card is final; one that draws nothing is not', () => {
    const { game } = started();
    const first = game.viewFor(0).turn!.activeSeat;
    const next = 1 - first;
    game.applyMessage(first, { t: 'passTurn' });
    expect(game.viewFor(next).hand).toHaveLength(8);
    game.applyMessage(first, { t: 'undo' });
    expect(errors(game, first)).toEqual(NOTHING);
    expect(game.viewFor(0).turn).toMatchObject({ activeSeat: next, number: 2 });
    expect(game.viewFor(next).hand).toHaveLength(8);

    const quiet = started(1, { autoDraw: false }).game;
    const active = quiet.viewFor(0).turn!.activeSeat;
    quiet.applyMessage(active, { t: 'passTurn' });
    quiet.applyMessage(active, { t: 'undo' });
    expect(errors(quiet, active)).toEqual([]);
    expect(quiet.viewFor(0).turn).toMatchObject({ activeSeat: active, number: 1 });

    const drawing = started(1, { skipFirstDraw: false }).game;
    const seat = drawing.viewFor(0).turn!.activeSeat;
    drawing.applyMessage(seat, { t: 'phase', phase: 'Draw' });
    drawing.applyMessage(seat, { t: 'undo' });
    expect(errors(drawing, seat)).toEqual(NOTHING);
    expect(drawing.viewFor(seat).hand).toHaveLength(8);
  });

  it('the step before a final action is gone too', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'life', delta: -2 });
    game.applyMessage(0, { t: 'draw', n: 1 });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual(NOTHING);
    expect(me(game.viewFor(0)).life).toBe(38);
  });

  it('closing a look or hiding reveals when there are none leaves another player\'s undo alone', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'life', delta: -1 });
    game.applyMessage(1, { t: 'closeLook' });
    game.applyMessage(1, { t: 'hideRevealed' });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual([]);
    expect(me(game.viewFor(0)).life).toBe(40);
  });
});
