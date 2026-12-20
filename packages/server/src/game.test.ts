import { describe, expect, it } from 'vitest';
import type { CardRef, CardView, ClientMsg, GameSettings, PlayerView, ServerMsg } from '@proxytable/shared';
import { LIMITS } from '@proxytable/shared';
import { Game } from './game.js';

/** Small deterministic PRNG (mulberry32) so every test is reproducible. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function keys(): () => string {
  let n = 0;
  return () => `key-${++n}`;
}

const ref = (name: string): CardRef => ({ name, set: 'TST', num: '1' });

/** 60 uniquely named cards; seat 0's deck also lists its commander among the cards. */
function deckFor(seat: number): Extract<ClientMsg, { t: 'deck' }> {
  const cards = Array.from({ length: 60 }, (_, i) => ref(`P${seat}-Card-${i}`));
  const commander = ref(`P${seat}-Commander`);
  if (seat === 0) cards[59] = commander;
  return { t: 'deck', cards, commanders: [commander] };
}

function newGame(seed = 1, settings: Partial<GameSettings> = {}): Game {
  return new Game({ rng: seeded(seed), settings, newSeatKey: keys() });
}

function joined(game: Game, name: string): { seat: number; seatKey: string } {
  const r = game.join(name);
  if ('error' in r) throw new Error(r.error);
  return r;
}

/** Two seated players with decks, game started. */
function started(seed = 1, settings: Partial<GameSettings> = {}) {
  const game = newGame(seed, settings);
  const a = joined(game, 'Ann');
  const b = joined(game, 'Bob');
  game.applyMessage(0, deckFor(0));
  game.applyMessage(1, deckFor(1));
  game.applyMessage(0, { t: 'start' });
  drain(game, 0);
  drain(game, 1);
  return { game, a, b };
}

function drain(game: Game, seat: number): ServerMsg[] {
  return game.takeMessages(seat);
}

function errors(game: Game, seat: number): string[] {
  return drain(game, seat).flatMap((m) => (m.t === 'error' ? [m.text] : []));
}

function me(view: PlayerView, seat = view.seat) {
  const p = view.players.find((x) => x.seat === seat);
  if (!p) throw new Error(`no seat ${seat}`);
  return p;
}

function handCard(game: Game, seat: number, i = 0): CardView {
  const c = game.viewFor(seat).hand[i];
  if (!c) throw new Error('empty hand');
  return c;
}

/** Find a seat-owned card by name anywhere in its owner's own view. */
function findByName(game: Game, seat: number, name: string): CardView | undefined {
  const v = game.viewFor(seat);
  const p = me(v);
  const all = [...v.hand, ...p.zones.battlefield, ...p.zones.graveyard, ...p.zones.exile, ...p.zones.command];
  return all.find((c) => c.ref?.name === name);
}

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

describe('start and mulligan', () => {
  it('shuffles each library with the injected RNG, puts commanders in the command zone, deals 7', () => {
    const { game } = started(7);
    const v0 = game.viewFor(0);
    expect(v0.hand).toHaveLength(7);
    expect(me(v0).libraryCount).toBe(52); // 60 cards, commander removed, 7 dealt
    expect(me(v0).zones.command.map((c) => c.ref?.name)).toEqual(['P0-Commander']);
    expect(me(v0).life).toBe(40);
    expect(me(game.viewFor(1)).libraryCount).toBe(53);
    const names = v0.hand.map((c) => c.ref?.name);
    expect(names).not.toEqual(Array.from({ length: 7 }, (_, i) => `P0-Card-${i}`));
    // Same seed => same hands; different seed => different hands.
    expect(started(7).game.viewFor(0).hand.map((c) => c.ref?.name)).toEqual(names);
    expect(started(8).game.viewFor(0).hand.map((c) => c.ref?.name)).not.toEqual(names);
  });

  it('London mulligan: fresh 7, then the player owes N cards to the library bottom', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'mulligan' });
    let p = me(game.viewFor(0));
    expect(game.viewFor(0).hand).toHaveLength(7);
    expect(p.mulligans).toBe(1);
    expect(p.owedBottom).toBe(1);
    expect(p.libraryCount).toBe(52);

    game.applyMessage(0, { t: 'mulligan' });
    p = me(game.viewFor(0));
    expect(p.mulligans).toBe(2);
    expect(p.owedBottom).toBe(2);

    for (let i = 0; i < 2; i++) {
      game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library', index: -1 });
    }
    expect(errors(game, 0)).toEqual([]);
    p = me(game.viewFor(0));
    expect(game.viewFor(0).hand).toHaveLength(5);
    expect(p.owedBottom).toBe(0);
    expect(p.libraryCount).toBe(54);
  });

  it('counts only a card that lands on the bottom toward what a mulligan owes', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'mulligan' });
    const put = (index?: number) =>
      game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library', ...(index === undefined ? {} : { index }) });
    const owed = () => me(game.viewFor(0)).owedBottom;

    put(); // no index is the top
    put(0);
    put(3);
    expect(owed()).toBe(1);
    put(-1);
    expect(owed()).toBe(0);
  });

  it('counts a card put into an empty library, where top and bottom are one', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'mulligan' });
    while (me(game.viewFor(0)).libraryCount > 0) game.applyMessage(0, { t: 'draw', n: 20 });
    game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library' });
    expect(me(game.viewFor(0)).owedBottom).toBe(0);
  });
});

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

describe('moves and authorization', () => {
  it('never rejects the owner moving a card between any of their zones', () => {
    const { game } = started();
    const name = handCard(game, 0).ref!.name;
    const path = ['battlefield', 'graveyard', 'exile', 'command', 'battlefield', 'hand', 'graveyard'] as const;
    for (const to of path) {
      const card = findByName(game, 0, name)!;
      game.applyMessage(0, { t: 'move', iid: card.iid, to });
      expect(errors(game, 0)).toEqual([]);
      expect(findByName(game, 0, name)).toBeDefined();
    }
    const card = findByName(game, 0, name)!;
    game.applyMessage(0, { t: 'move', iid: card.iid, to: 'library', index: 0 });
    expect(errors(game, 0)).toEqual([]);
    expect(findByName(game, 0, name)).toBeUndefined();
    expect(me(game.viewFor(0)).libraryCount).toBe(53);
  });

  it('refuses any action on another player\'s card, without changing state', () => {
    const { game } = started();
    game.applyMessage(1, { t: 'move', iid: handCard(game, 1).iid, to: 'battlefield' });
    const theirs = me(game.viewFor(1)).zones.battlefield[0]!.iid;
    const theirHand = handCard(game, 1).iid;
    const before = [JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))];
    const attempts: ClientMsg[] = [
      { t: 'move', iid: theirs, to: 'graveyard' },
      { t: 'move', iid: theirHand, to: 'battlefield' },
      { t: 'tap', iid: theirs, tapped: true },
      { t: 'faceDown', iid: theirs, down: true },
      { t: 'counter', iid: theirs, kind: '+1/+1', delta: 1 },
      { t: 'move', iid: 'c1', to: 'hand' }, // guessed id of a hidden card
    ];
    for (const msg of attempts) game.applyMessage(0, msg);
    expect(errors(game, 0)).toHaveLength(attempts.length);
    expect([JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))]).toEqual(before);
  });

  it('tokens live on the battlefield and cease to exist elsewhere', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    const tok = me(game.viewFor(0)).zones.battlefield[0]!;
    expect(tok).toMatchObject({ token: true, ref: ref('Goblin Token'), owner: 0 });
    game.applyMessage(0, { t: 'move', iid: tok.iid, to: 'graveyard' });
    expect(errors(game, 0)).toEqual([]);
    expect(findByName(game, 0, 'Goblin Token')).toBeUndefined();
  });

  it('caps a battlefield at LIMITS.maxBattlefield: more tokens are refused, nothing else changes', () => {
    const { game } = started();
    expect(LIMITS.maxBattlefield).toBe(300);
    for (let i = 0; i < LIMITS.maxBattlefield; i++) game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    expect(errors(game, 0)).toEqual([]);
    expect(me(game.viewFor(0)).zones.battlefield).toHaveLength(300);

    game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    expect(errors(game, 0)).toEqual([expect.stringMatching(/battlefield/i)]);
    expect(me(game.viewFor(0)).zones.battlefield).toHaveLength(300);

    // Making room (a token leaves) lets the next one in; the other seat is unaffected by the cap.
    const first = me(game.viewFor(0)).zones.battlefield[0]!;
    game.applyMessage(0, { t: 'move', iid: first.iid, to: 'graveyard' });
    game.applyMessage(0, { t: 'token', ref: ref('Goblin Token') });
    game.applyMessage(1, { t: 'token', ref: ref('Elf Token') });
    expect(errors(game, 0)).toEqual([]);
    expect(errors(game, 1)).toEqual([]);
    expect(me(game.viewFor(0)).zones.battlefield).toHaveLength(300);
  });
});

describe('life, counters, commander', () => {
  it('changes life and rejects bad deltas', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'life', delta: -3 });
    game.applyMessage(0, { t: 'life', delta: 1 });
    expect(me(game.viewFor(1), 0).life).toBe(38);
    for (const delta of [1.5, Number.NaN, Infinity, 1e9, '3']) {
      game.applyMessage(0, { t: 'life', delta } as unknown as ClientMsg);
    }
    expect(errors(game, 0)).toHaveLength(5);
    expect(me(game.viewFor(0)).life).toBe(38);
  });

  it('tracks player counters including commander damage and card counters', () => {
    const { game } = started();
    game.applyMessage(1, { t: 'counter', iid: null, kind: 'cmdr:0', delta: 5 });
    game.applyMessage(1, { t: 'counter', iid: null, kind: 'poison', delta: 2 });
    game.applyMessage(1, { t: 'counter', iid: null, kind: 'constructor', delta: 1 });
    expect(me(game.viewFor(0), 1).counters).toEqual({ 'cmdr:0': 5, poison: 2, constructor: 1 });
    game.applyMessage(1, { t: 'move', iid: handCard(game, 1).iid, to: 'battlefield' });
    const iid = me(game.viewFor(1)).zones.battlefield[0]!.iid;
    game.applyMessage(1, { t: 'counter', iid, kind: '+1/+1', delta: 2 });
    expect(me(game.viewFor(0), 1).zones.battlefield[0]!.counters).toEqual({ '+1/+1': 2 });
    game.applyMessage(1, { t: 'counter', iid: null, kind: '', delta: 1 });
    expect(errors(game, 1)).toHaveLength(1);
  });

  it('increments commander tax each time the commander leaves the command zone', () => {
    const { game } = started();
    const cmdr = () => findByName(game, 0, 'P0-Commander')!;
    game.applyMessage(0, { t: 'move', iid: cmdr().iid, to: 'battlefield' });
    expect(cmdr().counters.tax).toBe(2);
    expect(cmdr().commander).toBe(true);
    game.applyMessage(0, { t: 'move', iid: cmdr().iid, to: 'command' });
    expect(cmdr().counters.tax).toBe(2);
    game.applyMessage(0, { t: 'move', iid: cmdr().iid, to: 'battlefield' });
    expect(cmdr().counters.tax).toBe(4);
  });
});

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

describe('hidden information', () => {
  it('never sends seat 0\'s hand, library or face-down identities to seat 1', () => {
    const { game } = started();
    // Seat 0 plays one card face-down via move, flips another face-down after playing it.
    const a = handCard(game, 0, 0);
    game.applyMessage(0, { t: 'move', iid: a.iid, to: 'battlefield', faceDown: true });
    const b = handCard(game, 0, 0);
    game.applyMessage(0, { t: 'move', iid: b.iid, to: 'battlefield' });
    const bOnField = findByName(game, 0, b.ref!.name)!;
    game.applyMessage(0, { t: 'faceDown', iid: bOnField.iid, down: true });
    game.applyMessage(0, { t: 'mulligan' });
    game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library', index: -1 });
    game.applyMessage(0, { t: 'draw', n: 3 });
    // The face-down card b was public for a moment; its id must have changed when it flipped.
    const field1 = me(game.viewFor(1), 0).zones.battlefield;
    expect(field1).toHaveLength(2);
    expect(field1.every((c) => c.ref === null && c.faceDown)).toBe(true);
    expect(field1.map((c) => c.iid)).not.toContain(bOnField.iid);

    const leak = JSON.stringify(game.viewFor(1));
    const logs = JSON.stringify(drain(game, 1));
    // The only seat-0 deck card name seat 1 may ever see is b's, logged while it was face-up.
    const seen = [...(leak.match(/P0-Card-\d+/g) ?? []), ...(logs.match(/P0-Card-\d+/g) ?? [])];
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((n) => n === b.ref!.name)).toBe(true);

    // Seat 0 sees its own hand and its own face-down cards' identities.
    const own = JSON.stringify(game.viewFor(0));
    for (const c of game.viewFor(0).hand) expect(own).toContain(c.ref!.name);
    expect(me(game.viewFor(0)).zones.battlefield.every((c) => c.ref !== null)).toBe(true);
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

describe('revealed cards and card ids give nothing away', () => {
  it('a revealed card left in the library stays in the revealed list, unchanged, when it is drawn', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'reveal', iids: [handCard(game, 0).iid] });
    game.applyMessage(0, { t: 'look', n: 2 });
    const second = game.viewFor(0).looking[1]!;
    game.applyMessage(0, { t: 'reveal', iids: [second.iid] });
    game.applyMessage(0, { t: 'closeLook' });
    const shown = JSON.stringify(game.viewFor(1).revealed);
    expect(game.viewFor(1).revealed.map((r) => r.card.ref?.name)).toContain(second.ref!.name);
    drain(game, 1);

    game.applyMessage(0, { t: 'draw', n: 1 });
    expect(JSON.stringify(game.viewFor(1).revealed)).toBe(shown);
    game.applyMessage(0, { t: 'draw', n: 1 });
    expect(game.viewFor(0).hand.map((c) => c.ref?.name)).toContain(second.ref!.name);
    expect(JSON.stringify(game.viewFor(1).revealed)).toBe(shown);
    expect(JSON.stringify(drain(game, 1))).not.toContain(second.ref!.name);

    game.applyMessage(0, { t: 'hideRevealed' });
    expect(game.viewFor(1).revealed).toEqual([]);
  });

  it('a revealed hand card put back into the library stays revealed until a shuffle', () => {
    const { game } = started();
    const card = handCard(game, 0);
    game.applyMessage(0, { t: 'reveal', iids: [card.iid] });
    const shown = JSON.stringify(game.viewFor(1).revealed);
    game.applyMessage(0, { t: 'move', iid: card.iid, to: 'library', index: 0 });
    expect(JSON.stringify(game.viewFor(1).revealed)).toBe(shown);
    game.applyMessage(0, { t: 'shuffle' });
    expect(game.viewFor(1).revealed).toEqual([]);
  });

  it('card ids do not count up, so they say nothing about when a card was drawn', () => {
    const { game } = started();
    const token = () => {
      game.applyMessage(1, { t: 'token', ref: ref('Probe') });
      return me(game.viewFor(1)).zones.battlefield.at(-1)!.iid;
    };
    const before = token();
    game.applyMessage(0, { t: 'draw', n: 1 });
    const drawn = game.viewFor(0).hand.at(-1)!.iid;
    const after = token();
    const seen = [before, drawn, after, ...game.viewFor(0).hand.map((c) => c.iid), ...game.viewFor(1).hand.map((c) => c.iid)];
    for (const iid of seen) expect(iid).toMatch(/^c[0-9a-z]{10}$/);
    expect(new Set(seen).size).toBe(seen.length - 1); // drawn is listed twice
    // The same seed gives the same ids.
    expect(started().game.viewFor(0).hand.map((c) => c.iid)).toEqual(started().game.viewFor(0).hand.map((c) => c.iid));
  });

  it('ids stay unique even when the random source repeats itself', () => {
    const game = new Game({ rng: () => 0, newSeatKey: keys() });
    joined(game, 'Ann');
    game.applyMessage(0, deckFor(0));
    game.applyMessage(0, { t: 'start' });
    game.applyMessage(0, { t: 'look', n: 'all' });
    const v = game.viewFor(0);
    const ids = [...v.hand, ...v.looking, ...me(v).zones.command].map((c) => c.iid);
    expect(new Set(ids).size).toBe(60);
  });
});

describe('library look, search, mill and reveal', () => {
  const names = (cards: CardView[]) => cards.map((c) => c.ref!.name);

  it('look shows the top cards to the sender only, and only those become movable', () => {
    const { game } = started();
    const before = me(game.viewFor(0)).libraryCount;
    game.applyMessage(0, { t: 'look', n: 3 });
    const looking = game.viewFor(0).looking;
    expect(looking).toHaveLength(3);
    expect(looking.every((c) => c.ref !== null)).toBe(true);
    expect(me(game.viewFor(0)).libraryCount).toBe(before); // nothing moved
    const v1 = game.viewFor(1);
    expect(v1.looking).toEqual([]);
    const leak = JSON.stringify(v1) + JSON.stringify(drain(game, 1));
    for (const n of names(looking)) expect(leak).not.toMatch(new RegExp(`${n}(?!\\d)`));
    expect(leak).toMatch(/Ann looks at the top 3 cards of their library/);
    // A library card outside the look is still refused, even by an id learned in an earlier look.
    game.applyMessage(0, { t: 'look', n: 'all' });
    const whole = game.viewFor(0).looking.map((c) => c.iid);
    game.applyMessage(0, { t: 'look', n: 3 });
    drain(game, 0);
    for (const iid of whole.slice(3)) game.applyMessage(0, { t: 'move', iid, to: 'hand' });
    expect(errors(game, 0)).toHaveLength(before - 3);
    expect(game.viewFor(0).hand).toHaveLength(7);
    expect(me(game.viewFor(0)).libraryCount).toBe(before);
  });

  it('scry: look 2, one to the bottom, one back on top, closeLook keeps the rest in order', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 'all' });
    const order = names(game.viewFor(0).looking);
    game.applyMessage(0, { t: 'closeLook' });
    expect(game.viewFor(0).looking).toEqual([]);

    game.applyMessage(0, { t: 'look', n: 2 });
    const [first, second] = game.viewFor(0).looking;
    game.applyMessage(0, { t: 'move', iid: first!.iid, to: 'library', index: -1 });
    game.applyMessage(0, { t: 'move', iid: second!.iid, to: 'library', index: 0 });
    expect(errors(game, 0)).toEqual([]);
    game.applyMessage(0, { t: 'closeLook' });
    game.applyMessage(0, { t: 'look', n: 'all' });
    expect(names(game.viewFor(0).looking)).toEqual([order[1], ...order.slice(2), order[0]]);
  });

  it('search: look all, take a card to hand, shuffle clears the look', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 'all' });
    expect(drain(game, 1).some((m) => m.t === 'log' && /Ann searches their library/.test(m.text))).toBe(true);
    const pick = game.viewFor(0).looking[10]!;
    game.applyMessage(0, { t: 'move', iid: pick.iid, to: 'hand' });
    expect(errors(game, 0)).toEqual([]);
    expect(names(game.viewFor(0).hand)).toContain(pick.ref!.name);
    expect(game.viewFor(0).looking).toHaveLength(51);
    game.applyMessage(0, { t: 'shuffle' });
    expect(game.viewFor(0).looking).toEqual([]);
  });

  it('a looked-at library card turned face down stays in the look and can still be moved', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 2 });
    const [top, second] = game.viewFor(0).looking;
    game.applyMessage(0, { t: 'reveal', iids: [top!.iid] });
    game.applyMessage(0, { t: 'faceDown', iid: top!.iid, down: true });
    expect(errors(game, 0)).toEqual([]);
    const looking = game.viewFor(0).looking;
    expect(looking.map((c) => c.ref?.name)).toEqual([top!.ref!.name, second!.ref!.name]);
    expect(looking[0]).toMatchObject({ faceDown: true });
    expect(looking[0]!.iid).not.toBe(top!.iid);
    // Face down is not revealed any more, and the fresh id was never shown to the others.
    expect(game.viewFor(1).revealed).toEqual([]);
    game.applyMessage(0, { t: 'move', iid: looking[0]!.iid, to: 'battlefield' });
    expect(errors(game, 0)).toEqual([]);
    expect(me(game.viewFor(1), 0).zones.battlefield).toEqual([expect.objectContaining({ ref: null, faceDown: true })]);
    expect(game.viewFor(1).log.slice(-2)).toEqual(['Ann turns a card face down', 'Ann moves a face-down card from library to battlefield']);
  });

  it('mill moves the top n cards face-up and names them', () => {
    const { game } = started();
    game.applyMessage(0, { t: 'look', n: 2 });
    const top = names(game.viewFor(0).looking);
    game.applyMessage(0, { t: 'closeLook' });
    drain(game, 1);
    game.applyMessage(0, { t: 'mill', n: 2, to: 'graveyard' });
    const gy = me(game.viewFor(1), 0).zones.graveyard;
    expect(names(gy)).toEqual(top);
    expect(gy.every((c) => !c.faceDown)).toBe(true);
    expect(me(game.viewFor(0)).libraryCount).toBe(50);
    const log = JSON.stringify(drain(game, 1));
    for (const n of top) expect(log).toContain(n);
    game.applyMessage(0, { t: 'mill', n: 1, to: 'exile' });
    expect(me(game.viewFor(1), 0).zones.exile).toHaveLength(1);
    game.applyMessage(0, { t: 'mill', n: 1, to: 'hand' } as unknown as ClientMsg);
    expect(errors(game, 0)).toHaveLength(1);
  });

  it('reveal shows own hand or looked-at cards to everyone until hidden', () => {
    const { game } = started();
    const card = handCard(game, 0, 0);
    game.applyMessage(0, { t: 'reveal', iids: [card.iid] });
    expect(errors(game, 0)).toEqual([]);
    const rev = game.viewFor(1).revealed;
    expect(rev).toEqual([{ owner: 0, card: expect.objectContaining({ iid: card.iid, ref: card.ref }) }]);
    game.applyMessage(0, { t: 'hideRevealed' });
    expect(game.viewFor(1).revealed).toEqual([]);

    // Revealed then played: leaving the hand drops it from revealed.
    game.applyMessage(0, { t: 'reveal', iids: [card.iid] });
    game.applyMessage(0, { t: 'move', iid: card.iid, to: 'battlefield' });
    expect(game.viewFor(1).revealed).toEqual([]);

    // Reveal the looked-at top card.
    game.applyMessage(0, { t: 'look', n: 1 });
    const top = game.viewFor(0).looking[0]!;
    game.applyMessage(0, { t: 'reveal', iids: [top.iid] });
    expect(game.viewFor(1).revealed.map((r) => r.card.ref?.name)).toEqual([top.ref!.name]);
  });

  it('refuses reveals of cards that are not your own hand or looked-at cards', () => {
    const { game } = started();
    game.applyMessage(1, { t: 'move', iid: handCard(game, 1).iid, to: 'battlefield' });
    const before = [JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))];
    const bad: ClientMsg[] = [
      { t: 'reveal', iids: [handCard(game, 1).iid] }, // opponent's hand card
      { t: 'reveal', iids: [handCard(game, 0).iid, handCard(game, 1).iid] }, // mixed: nothing revealed
      { t: 'reveal', iids: [] },
      { t: 'reveal', iids: 'x' } as unknown as ClientMsg,
    ];
    for (const m of bad) game.applyMessage(0, m);
    expect(errors(game, 0)).toHaveLength(bad.length);
    // Own battlefield card is public already; it is not a hand/looking card.
    const field = me(game.viewFor(1)).zones.battlefield[0]!;
    game.applyMessage(1, { t: 'reveal', iids: [field.iid] });
    expect(errors(game, 1)).toHaveLength(1);
    expect([JSON.stringify(game.viewFor(0)), JSON.stringify(game.viewFor(1))]).toEqual(before);
  });

  it('rejects bad look and mill counts without changing state', () => {
    const { game } = started();
    const before = JSON.stringify(game.viewFor(0));
    const bad: unknown[] = [
      { t: 'look', n: 0 },
      { t: 'look', n: -1 },
      { t: 'look', n: 53 },
      { t: 'look', n: 1.5 },
      { t: 'look', n: 'some' },
      { t: 'mill', n: 0, to: 'graveyard' },
      { t: 'mill', n: 53, to: 'graveyard' },
      { t: 'mill', n: 2.5, to: 'exile' },
    ];
    for (const m of bad) game.applyMessage(0, m as ClientMsg);
    expect(errors(game, 0)).toHaveLength(bad.length);
    expect(JSON.stringify(game.viewFor(0))).toBe(before);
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

describe('dice, chat and malformed input', () => {
  it('rolls dice with the injected RNG and logs to every seat', () => {
    const { game } = started(3);
    game.applyMessage(0, { t: 'die', sides: 20 });
    const log0 = drain(game, 0).filter((m) => m.t === 'log');
    const log1 = drain(game, 1).filter((m) => m.t === 'log');
    expect(log0).toEqual(log1);
    expect(log0[0]).toMatchObject({ t: 'log', text: expect.stringMatching(/Ann rolls a d20: (\d+)/) });
    const again = started(3).game;
    again.applyMessage(0, { t: 'die', sides: 20 });
    expect(drain(again, 0).filter((m) => m.t === 'log')).toEqual(log0);
    for (const sides of [1, 1001, 2.5]) game.applyMessage(0, { t: 'die', sides });
    expect(errors(game, 0)).toHaveLength(3);
  });

  it('never throws on malformed input', () => {
    const { game } = started();
    const junk: unknown[] = [
      null,
      42,
      'draw',
      {},
      { t: 'nope' },
      { t: 'draw', n: 21 },
      { t: 'draw', n: '2' },
      { t: 'move' },
      { t: 'move', iid: 5, to: 'hand' },
      { t: 'move', iid: handCard(game, 0).iid, to: 'sideboard' },
      { t: 'move', iid: handCard(game, 0).iid, to: 'battlefield', pos: { x: Number.NaN, y: 0 } },
      { t: 'move', iid: handCard(game, 0).iid, to: 'battlefield', index: 1.5 },
      { t: 'tap', iid: handCard(game, 0).iid, tapped: 'yes' },
      { t: 'counter', iid: null, kind: 'x'.repeat(100), delta: 1 },
      { t: 'token', ref: null },
      { t: 'chat', text: '' },
      { t: 'phase', phase: 'Lunch' },
      { t: 'join', room: 'r', name: 'x' },
      { t: 'deck', cards: [], commanders: [] }, // after start
      { t: 'start' }, // already started
    ];
    const before = JSON.stringify(game.viewFor(0).hand);
    for (const msg of junk) expect(() => game.applyMessage(0, msg as ClientMsg)).not.toThrow();
    expect(errors(game, 0)).toHaveLength(junk.length);
    expect(JSON.stringify(game.viewFor(0).hand)).toBe(before);
    expect(() => game.applyMessage(9, { t: 'draw', n: 1 })).not.toThrow();
  });

  it('logs chat and handles drawing from an empty library', () => {
    const game = newGame();
    joined(game, 'Ann');
    game.applyMessage(0, { t: 'deck', cards: [ref('A'), ref('B')], commanders: [] });
    game.applyMessage(0, { t: 'start' });
    expect(game.viewFor(0).hand).toHaveLength(2);
    game.applyMessage(0, { t: 'draw', n: 1 });
    game.applyMessage(0, { t: 'chat', text: 'gg' });
    expect(game.viewFor(0).log.some((l) => /empty library/.test(l))).toBe(true);
    expect(game.viewFor(0).log.at(-1)).toBe('Ann: gg');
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
