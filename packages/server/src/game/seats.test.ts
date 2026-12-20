import { describe, expect, it } from 'vitest';
import type { ClientMsg } from '@proxytable/shared';
import { Game } from '../game.js';
import { ref, deckFor, newGame, joined, started, drain, errors, me } from './testkit.js';

describe('lobby and seats', () => {
  it('seats up to 4 players and rejects a fifth', () => {
    const game = newGame();
    for (let i = 0; i < 4; i++) expect(joined(game, `P${i}`).seat).toBe(i);
    expect(game.join('Late')).toHaveProperty('error');
  });

  it('rejects new players after start but restores a seat by seat key', () => {
    const { game, b } = started();
    expect(game.join('Eve')).toHaveProperty('error');
    expect(game.join('Eve', 'bogus-key')).toHaveProperty('error');
    const handBefore = game.viewFor(1).hand;
    game.disconnect(1);
    expect(me(game.viewFor(0), 1).connected).toBe(false);
    const r = game.join('Bob again', b.seatKey);
    expect(r).toEqual({ seat: 1, seatKey: b.seatKey });
    expect(me(game.viewFor(0), 1).connected).toBe(true);
    expect(game.viewFor(1).hand).toEqual(handBefore);
  });

  it('caps deck size and validates card refs', () => {
    const game = newGame();
    joined(game, 'Ann');
    const big = Array.from({ length: 401 }, (_, i) => ref(`C${i}`));
    game.applyMessage(0, { t: 'deck', cards: big, commanders: [] });
    expect(errors(game, 0)).toHaveLength(1);
    game.applyMessage(0, { t: 'deck', cards: [{ name: 5 }], commanders: [] } as unknown as ClientMsg);
    expect(errors(game, 0)).toHaveLength(1);
    expect(me(game.viewFor(0)).hasDeck).toBe(false);
  });

  it('counts a commander that is also listed among the cards once: 400 cards in all is allowed', () => {
    const game = newGame();
    joined(game, 'Ann');
    const cards = Array.from({ length: 400 }, (_, i) => ref(`C${i}`));
    game.applyMessage(0, { t: 'deck', cards, commanders: [ref('C0'), ref('C1 ')] });
    expect(errors(game, 0)).toEqual([]);
    expect(me(game.viewFor(0)).hasDeck).toBe(true);
    // A commander that is not among the 400 makes 401.
    game.applyMessage(0, { t: 'deck', cards, commanders: [ref('Other')] });
    expect(errors(game, 0)).toEqual([expect.stringMatching(/400/)]);
    game.applyMessage(0, { t: 'start' });
    expect(me(game.viewFor(0)).libraryCount + game.viewFor(0).hand.length).toBe(398);
  });

  it('undoing a deck choice after a settings change keeps the new starting life on screen', () => {
    const game = newGame();
    joined(game, 'Ann');
    joined(game, 'Bob');
    game.applyMessage(0, deckFor(0));
    game.applyMessage(1, { t: 'settings', startingLife: 20 });
    game.applyMessage(0, { t: 'undo' });
    expect(errors(game, 0)).toEqual([]);
    const view = game.viewFor(1);
    expect(me(view, 0).hasDeck).toBe(false);
    expect(view.settings.startingLife).toBe(20);
    expect(view.players.map((p) => p.life)).toEqual([20, 20]);
  });

  it('start requires every seated player to have a deck', () => {
    const game = newGame();
    joined(game, 'Ann');
    joined(game, 'Bob');
    game.applyMessage(0, deckFor(0));
    game.applyMessage(0, { t: 'start' });
    expect(errors(game, 0)[0]).toMatch(/Bob/);
    expect(game.viewFor(0).started).toBe(false);
    game.applyMessage(1, deckFor(1));
    game.applyMessage(1, { t: 'start' });
    expect(game.viewFor(0).started).toBe(true);
  });
});

describe('log size', () => {
  /** A started two-player game whose 120 card names are each 150 characters long. */
  function longNames(): Game {
    const game = newGame();
    joined(game, 'Ann');
    joined(game, 'Bob');
    for (const seat of [0, 1]) {
      const cards = Array.from({ length: 120 }, (_, i) => ref(`P${seat}-Card-${i}-`.padEnd(150, 'x')));
      game.applyMessage(seat, { t: 'deck', cards, commanders: [] });
    }
    game.applyMessage(0, { t: 'start' });
    return game;
  }

  it('a long reveal or mill names the first ten cards and counts the rest', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'draw', n: 5 });
    const hand = game.viewFor(0).hand;
    game.applyMessage(0, { t: 'reveal', iids: hand.map((c) => c.iid) });
    expect(game.viewFor(1).log.at(-1)).toBe(`Ann reveals ${hand.slice(0, 10).map((c) => c.ref!.name).join(', ')} and 2 more`);
    game.applyMessage(0, { t: 'mill', n: 11, to: 'exile' });
    const milled = me(game.viewFor(1), 0).zones.exile;
    expect(game.viewFor(1).log.at(-1)).toBe(`Ann mills ${milled.slice(0, 10).map((c) => c.ref!.name).join(', ')} and 1 more to exile`);
    // Ten or fewer are all named.
    game.applyMessage(0, { t: 'mill', n: 10, to: 'graveyard' });
    expect(game.viewFor(1).log.at(-1)).not.toMatch(/more/);
  });

  it('no log line is longer than 600 characters, in the view or as a message', () => {
    const game = longNames();
    drain(game, 1);
    game.applyMessage(0, { t: 'mill', n: 20, to: 'graveyard' });
    const line = game.viewFor(1).log.at(-1)!;
    expect(line.length).toBeLessThanOrEqual(600);
    expect(line).toMatch(/^Ann mills P0-Card-.*…$/);
    expect(drain(game, 1)).toContainEqual({ t: 'log', text: line });
  });

  it('one player cannot make every update huge by repeating long reveals', () => {
    const game = longNames();
    for (let i = 0; i < 5; i++) game.applyMessage(0, { t: 'draw', n: 20 });
    const iids = game.viewFor(0).hand.slice(0, 100).map((c) => c.iid);
    for (let i = 0; i < 100; i++) game.applyMessage(0, { t: 'reveal', iids });
    game.applyMessage(0, { t: 'hideRevealed' });
    const view = game.viewFor(1);
    expect(JSON.stringify(view.log).length).toBeLessThan(25_000);
    expect(view.log.at(-1)).toMatch(/^Ann reveals /);
    // Ordinary play still shows the last 100 lines.
    for (let i = 0; i < 150; i++) game.applyMessage(1, { t: 'chat', text: `line ${i}` });
    expect(game.viewFor(0).log).toHaveLength(100);
    expect(game.viewFor(0).log.at(-1)).toBe('Bob: line 149');
  });
});

describe('log wording', () => {
  it('says whose turn was passed when another player passes for a disconnected one', () => {
    const { game } = started();
    const first = game.viewFor(0).turn!.activeSeat;
    const names = ['Ann', 'Bob'];
    game.disconnect(first);
    game.applyMessage(1 - first, { t: 'passTurn' });
    expect(game.viewFor(1 - first).log).toContain(`${names[1 - first]} passes the turn for ${names[first]}, who is disconnected. Turn 2: ${names[1 - first]}`);
    game.applyMessage(1 - first, { t: 'passTurn' });
    expect(game.viewFor(1 - first).log).toContain(`${names[1 - first]} passes the turn. Turn 3: ${names[first]}`);
  });

  it('a two-sided die is a coin', () => {
    const { game } = started();
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      game.applyMessage(0, { t: 'die', sides: 2 });
      const line = game.viewFor(0).log.at(-1)!;
      expect(line).toMatch(/^Ann flips a coin: (heads|tails)$/);
      seen.add(line);
    }
    expect(seen.size).toBe(2);
  });

  it('a face-down token leaving the battlefield reads properly and is not named', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'token', ref: ref('Goblin') });
    game.applyMessage(0, { t: 'faceDown', iid: me(game.viewFor(0)).zones.battlefield.at(-1)!.iid, down: true });
    drain(game, 1);
    game.applyMessage(0, { t: 'move', iid: me(game.viewFor(0)).zones.battlefield.at(-1)!.iid, to: 'exile', faceDown: true });
    const lines = drain(game, 1).flatMap((m) => (m.t === 'log' ? [m.text] : []));
    expect(lines).toEqual(["Ann's face-down token leaves the battlefield and ceases to exist"]);

    game.applyMessage(0, { t: 'token', ref: ref('Goblin') });
    game.applyMessage(0, { t: 'move', iid: me(game.viewFor(0)).zones.battlefield.at(-1)!.iid, to: 'graveyard' });
    expect(game.viewFor(1).log.at(-1)).toBe("Ann's Goblin token leaves the battlefield and ceases to exist");
  });
});
