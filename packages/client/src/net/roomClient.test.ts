import type { CardRef, ClientMsg, PlayerSummary, PlayerView, ServerMsg } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Connection, ConnectionStatus } from './connection.js';
import { createRoomClient, type DeckChoice } from './roomClient.js';
import { lastSendWent } from './serverBus.js';

const ref = (name: string): CardRef => ({ name, set: 'T', num: '1' });
const DECK: DeckChoice = { cards: [ref('A'), ref('B')], commanders: [] };
const OTHER: DeckChoice = { cards: [ref('C')], commanders: [ref('C')] };

function fakeConnection() {
  const messages = new Set<(m: ServerMsg) => void>();
  const statuses = new Set<(s: ConnectionStatus) => void>();
  const sent: ClientMsg[] = [];
  let status: ConnectionStatus = { state: 'connecting' };
  let closed = false;
  let replaced = false;
  const conn: Connection = {
    get replacedSeat() {
      return replaced;
    },
    room: 'ABCD',
    name: 'Ann',
    get status() {
      return status;
    },
    send(m) {
      if (status.state !== 'joined') return false;
      sent.push(m);
      return true;
    },
    onMessage(cb) {
      messages.add(cb);
      return () => messages.delete(cb);
    },
    onStatus(cb) {
      statuses.add(cb);
      return () => statuses.delete(cb);
    },
    retry() {},
    close() {
      closed = true;
    },
  };
  const setStatus = (next: ConnectionStatus) => {
    status = next;
    for (const cb of statuses) cb(next);
  };
  const receive = (m: ServerMsg) => {
    for (const cb of messages) cb(m);
  };
  const seat = (replacedSeat = false) => {
    replaced = replacedSeat;
    setStatus({ state: 'joined' });
    receive({ t: 'seat', seatKey: 'k', seat: 0 });
  };
  return { conn, sent, setStatus, receive, seat, isClosed: () => closed };
}

function view(hasDeck: boolean, started = false): PlayerView {
  const me: PlayerSummary = {
    seat: 0,
    name: 'Ann',
    connected: true,
    life: 40,
    counters: {},
    handCount: 0,
    libraryCount: 0,
    zones: { battlefield: [], graveyard: [], exile: [], command: [] },
    hasDeck,
    mulligans: 0,
    owedBottom: 0,
  };
  return {
    seat: 0,
    started,
    turn: started ? { activeSeat: 0, phase: 'Untap', number: 1 } : null,
    players: [me],
    hand: [],
    looking: [],
    revealed: [],
    log: [],
    settings: { startingLife: 40, autoUntap: true, autoDraw: true, skipFirstDraw: true },
  };
}

const decks = (sent: ClientMsg[]) => sent.filter((m) => m.t === 'deck');
const state = (v: PlayerView): ServerMsg => ({ t: 'state', view: v });

describe('sending the deck', () => {
  it('goes once, with the first lobby state', () => {
    const fake = fakeConnection();
    createRoomClient(fake.conn, DECK);
    fake.seat();
    expect(fake.sent).toEqual([]);
    fake.receive(state(view(false)));
    fake.receive(state(view(false)));
    fake.receive(state(view(true)));
    expect(decks(fake.sent)).toEqual([{ t: 'deck', ...DECK }]);
  });

  it('replaces the deck the seat already holds when the player joins the lobby with one', () => {
    const fake = fakeConnection();
    createRoomClient(fake.conn, DECK);
    fake.seat();
    fake.receive(state(view(true)));
    expect(decks(fake.sent)).toHaveLength(1);
  });

  it('is never sent once the game has started, so a rejoin cannot touch the table', () => {
    const fake = fakeConnection();
    createRoomClient(fake.conn, DECK);
    fake.seat();
    fake.receive(state(view(true, true)));
    fake.seat();
    fake.receive(state(view(true, true)));
    expect(fake.sent).toEqual([]);
  });

  it('is not sent again after a reconnect to a seat that still has it', () => {
    const fake = fakeConnection();
    createRoomClient(fake.conn, DECK);
    fake.seat();
    fake.receive(state(view(false)));
    fake.seat();
    fake.receive(state(view(true)));
    expect(decks(fake.sent)).toHaveLength(1);
  });

  it('is sent again after a reconnect to a seat without it (the server restarted)', () => {
    const fake = fakeConnection();
    createRoomClient(fake.conn, DECK);
    fake.seat();
    fake.receive(state(view(false)));
    fake.seat();
    fake.receive(state(view(false)));
    expect(decks(fake.sent)).toHaveLength(2);
  });

  it('sends a new choice straight away in the lobby', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, DECK);
    fake.seat();
    fake.receive(state(view(false)));
    client.setDeck(OTHER);
    expect(decks(fake.sent)).toEqual([
      { t: 'deck', ...DECK },
      { t: 'deck', ...OTHER },
    ]);
  });

  it('holds a new choice made while disconnected and sends it on return', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, DECK);
    fake.seat();
    fake.receive(state(view(false)));
    fake.setStatus({ state: 'waiting', delayMs: 500, code: 1006 });
    client.setDeck(OTHER);
    fake.seat();
    fake.receive(state(view(true)));
    expect(decks(fake.sent)).toEqual([
      { t: 'deck', ...DECK },
      { t: 'deck', ...OTHER },
    ]);
  });

  it('can join without a deck and choose one later', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    fake.seat();
    fake.receive(state(view(false)));
    expect(fake.sent).toEqual([]);
    client.setDeck(DECK);
    expect(decks(fake.sent)).toHaveLength(1);
  });
});

describe('what the screens get', () => {
  it('keeps the latest view and tells listeners about views and status', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    let changes = 0;
    client.onChange(() => (changes += 1));
    expect(client.view).toBeNull();
    fake.seat();
    const latest = view(false);
    fake.receive(state(latest));
    expect(client.view).toBe(latest);
    expect(changes).toBeGreaterThanOrEqual(2);
    expect(client.status).toEqual({ state: 'joined' });
  });

  it('passes server errors on, and nothing else', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    const got: string[] = [];
    client.onError((text) => got.push(text));
    fake.receive({ t: 'error', text: 'The room is full.' });
    fake.receive({ t: 'log', text: 'Bob joined' });
    expect(got).toEqual(['The room is full.']);
  });

  it('says so when an action cannot be sent', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    const got: string[] = [];
    client.onError((text) => got.push(text));
    expect(client.send({ t: 'draw', n: 1 })).toBe(false);
    expect(got).toEqual(['Not connected, so that was not sent. Try again once you are reconnected.']);
  });

  it('leaving closes the connection and stops reporting', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    let changes = 0;
    client.onChange(() => (changes += 1));
    client.leave();
    fake.setStatus({ state: 'closed' });
    fake.receive(state(view(false)));
    expect(fake.isClosed()).toBe(true);
    expect(changes).toBe(0);
  });
});

describe('leaving the seat', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function leaving(state_: PlayerView | null, connected = true) {
    const fake = fakeConnection();
    const keys = new Map([['ABCD', 'k']]);
    const forgotten: string[] = [];
    const seats = {
      seatKey: (room: string) => keys.get(room),
      forgetSeatKey: (room: string) => {
        forgotten.push(room);
        keys.delete(room);
      },
    };
    const client = createRoomClient(fake.conn, null, seats);
    fake.seat();
    if (state_) fake.receive(state(state_));
    if (!connected) fake.setStatus({ state: 'waiting', delayMs: 500, code: 1006 });
    client.leave();
    return { fake, forgotten, keys };
  }

  it('in the lobby asks to leave but keeps the key until the server has freed the seat', () => {
    const { fake, forgotten } = leaving(view(true));
    expect(fake.sent).toEqual([{ t: 'leave' }]);
    expect(forgotten).toEqual([]);
    expect(fake.isClosed()).toBe(false);
    fake.setStatus({ state: 'waiting', delayMs: 500, code: 1000 }); // the server closed the socket: done
    expect(forgotten).toEqual(['ABCD']);
    expect(fake.isClosed()).toBe(true);
  });

  it('keeps the key when the answer never comes, so the player can still return', () => {
    const { fake, forgotten } = leaving(view(true));
    vi.advanceTimersByTime(5000);
    expect(forgotten).toEqual([]);
    expect(fake.isClosed()).toBe(true);
  });

  it('keeps the key when the connection drops before the server confirmed', () => {
    const { fake, forgotten } = leaving(view(true));
    fake.setStatus({ state: 'waiting', delayMs: 500, code: 1006 });
    expect(forgotten).toEqual([]);
    expect(fake.isClosed()).toBe(true);
  });

  it('does not forget a newer key that a quick rejoin stored meanwhile', () => {
    const { fake, forgotten, keys } = leaving(view(true));
    keys.set('ABCD', 'newer');
    fake.setStatus({ state: 'waiting', delayMs: 500, code: 1000 });
    expect(forgotten).toEqual([]);
    expect(keys.get('ABCD')).toBe('newer');
  });

  it('in a started game keeps the seat and the key', () => {
    const { fake, forgotten } = leaving(view(true, true));
    expect(fake.sent).toEqual([]);
    expect(forgotten).toEqual([]);
    expect(fake.isClosed()).toBe(true);
  });

  it('keeps the key when there is no connection to say so on', () => {
    const { fake, forgotten } = leaving(view(true), false);
    expect(fake.sent).toEqual([]);
    expect(forgotten).toEqual([]);
    expect(fake.isClosed()).toBe(true);
  });

  it('keeps the key when it is not yet known whether the game has started', () => {
    const { fake, forgotten } = leaving(null);
    expect(fake.sent).toEqual([]);
    expect(forgotten).toEqual([]);
    expect(fake.isClosed()).toBe(true);
  });
});

describe('a seat that was lost', () => {
  it('says the old game is gone and drops the old view', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    let changes = 0;
    client.onChange(() => (changes += 1));
    fake.seat();
    fake.receive(state(view(true, true)));
    expect(client.notice).toBeNull();
    fake.seat(true);
    expect(client.notice).toBe('The host restarted, so the old game is gone. You are in a new game in room ABCD.');
    expect(client.view).toBeNull();
    expect(changes).toBeGreaterThan(1);
  });

  it('says nothing for an ordinary seat', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    fake.seat();
    expect(client.notice).toBeNull();
  });
});

describe('the outcome of the last send', () => {
  it('is recorded, so a typed message can stay in its box when it did not go', () => {
    const fake = fakeConnection();
    const client = createRoomClient(fake.conn, null);
    client.send({ t: 'chat', text: 'hi' });
    expect(lastSendWent()).toBe(false);
    fake.seat();
    client.send({ t: 'chat', text: 'hi' });
    expect(lastSendWent()).toBe(true);
  });
});
