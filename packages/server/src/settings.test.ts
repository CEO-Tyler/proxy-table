// The room settings a player can change in the lobby.
import { describe, expect, it } from 'vitest';
import type { CardRef, ClientMsg, GameSettings } from '@proxytable/shared';
import { Game } from './game.js';

const ref = (name: string): CardRef => ({ name, set: 'TST', num: '1' });

function room(...names: string[]): Game {
  let n = 0;
  const game = new Game({ rng: () => 0, newSeatKey: () => `key-${++n}` });
  for (const name of names) game.join(name);
  return game;
}

function change(game: Game, seat: number, settings: unknown): void {
  game.applyMessage(seat, { t: 'settings', ...(settings as object) } as ClientMsg);
}

function start(game: Game): void {
  const players = game.viewFor(0).players.length;
  for (let seat = 0; seat < players; seat++) {
    game.applyMessage(seat, { t: 'deck', cards: Array.from({ length: 30 }, (_, i) => ref(`P${seat}-${i}`)), commanders: [] });
  }
  game.applyMessage(0, { t: 'start' });
}

const errors = (game: Game, seat: number): string[] => game.takeMessages(seat).flatMap((m) => (m.t === 'error' ? [m.text] : []));
const settings = (game: Game, seat = 0): GameSettings => game.viewFor(seat).settings;

describe('room settings in the lobby', () => {
  it('can be changed by any seated player, and everyone sees the new values', () => {
    const game = room('Ann', 'Bob');
    change(game, 1, { startingLife: 20 });
    expect(errors(game, 1)).toEqual([]);
    for (const seat of [0, 1]) {
      expect(settings(game, seat)).toEqual({ startingLife: 20, autoUntap: true, autoDraw: true, skipFirstDraw: true });
    }
    expect(game.viewFor(0).players.map((p) => p.life)).toEqual([20, 20]);
    expect(game.viewFor(0).log.at(-1)).toBe('Bob changed the settings: starting life 20');
  });

  it('changes only what is named, and logs only what really changed', () => {
    const game = room('Ann', 'Bob');
    change(game, 0, { startingLife: 30 });
    change(game, 0, { autoDraw: false });
    expect(settings(game)).toEqual({ startingLife: 30, autoUntap: true, autoDraw: false, skipFirstDraw: true });
    expect(game.viewFor(0).log.at(-1)).toBe('Ann changed the settings: automatic draw off');
    const lines = game.viewFor(0).log.length;
    change(game, 0, { startingLife: 30, autoUntap: true });
    expect(game.viewFor(0).log).toHaveLength(lines);
  });

  it('are what the started game is played with', () => {
    const game = room('Ann', 'Bob');
    change(game, 0, { startingLife: 20, autoDraw: false, autoUntap: false, skipFirstDraw: false });
    start(game);
    expect(game.viewFor(0).players.map((p) => p.life)).toEqual([20, 20]);
    const first = game.viewFor(0).turn!.activeSeat;
    game.applyMessage(first, { t: 'passTurn' });
    expect(game.viewFor(1 - first).hand).toHaveLength(7); // no automatic draw
    expect(settings(game)).toEqual({ startingLife: 20, autoUntap: false, autoDraw: false, skipFirstDraw: false });
  });

  it('are refused once the game has started', () => {
    const game = room('Ann', 'Bob');
    start(game);
    game.takeMessages(0);
    change(game, 0, { startingLife: 20 });
    expect(errors(game, 0)).toEqual(['Settings can only be changed before the game starts.']);
    expect(settings(game).startingLife).toBe(40);
    expect(game.viewFor(0).players[0]!.life).toBe(40);
  });

  it.each([
    { startingLife: 0 },
    { startingLife: 1001 },
    { startingLife: 1.5 },
    { startingLife: '20' },
    { autoUntap: 'no' },
    { autoDraw: 0 },
    { skipFirstDraw: null },
    { startingLife: 20, autoDraw: 'off' },
    {},
  ])('are refused, changing nothing, when malformed: %j', (bad) => {
    const game = room('Ann', 'Bob');
    game.takeMessages(0);
    change(game, 0, bad);
    expect(errors(game, 0)).toEqual(['Malformed settings.']);
    expect(settings(game)).toEqual({ startingLife: 40, autoUntap: true, autoDraw: true, skipFirstDraw: true });
  });

  it('come from nobody without a seat', () => {
    const game = room('Ann');
    change(game, 3, { startingLife: 20 });
    expect(settings(game).startingLife).toBe(40);
  });
});

describe('the first player skipping the first draw', () => {
  it('is on for two players and off for three or four, unless someone chose', () => {
    const game = room('Ann');
    expect(settings(game).skipFirstDraw).toBe(true);
    game.join('Bob');
    expect(settings(game).skipFirstDraw).toBe(true);
    game.join('Cat');
    expect(settings(game).skipFirstDraw).toBe(false);
    game.join('Dee');
    expect(settings(game).skipFirstDraw).toBe(false);
    game.removeSeat(3);
    game.removeSeat(2);
    expect(settings(game).skipFirstDraw).toBe(true);
  });

  it('keeps an explicit choice whatever the number of players', () => {
    const on = room('Ann', 'Bob', 'Cat');
    change(on, 0, { skipFirstDraw: true });
    on.join('Dee');
    expect(settings(on).skipFirstDraw).toBe(true);
    expect(on.viewFor(0).log).toContain('Ann changed the settings: first player skips the first draw');

    const off = room('Ann', 'Bob');
    change(off, 0, { skipFirstDraw: false });
    off.join('Cat');
    off.removeSeat(2);
    expect(settings(off).skipFirstDraw).toBe(false);
    expect(off.viewFor(0).log).toContain('Ann changed the settings: first player draws on the first turn');
  });

  it('draws on turn 1 in a three-player game and not in a two-player one', () => {
    for (const [names, handAfterMain] of [
      [['Ann', 'Bob', 'Cat'], 8],
      [['Ann', 'Bob'], 7],
    ] as const) {
      const game = room(...names);
      start(game);
      const first = game.viewFor(0).turn!.activeSeat;
      game.applyMessage(first, { t: 'phase', phase: 'Main1' });
      expect(game.viewFor(first).hand).toHaveLength(handAfterMain);
    }
  });
});
