// The lobby's screen changes: join form, waiting room, a refusal, a lost seat, leaving. The server is
// a fake socket; nothing here draws a table.
import type { PlayerView, ServerMsg } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardIndex } from '../data/cardIndex.js';
import { asElement, asFake, fakeGlobals, FakeElement, type FakeText } from '../testing/fakeDom.js';
import { enterLobby } from './lobby.js';
import type { Overrides } from './overrides.js';

class FakeWebSocket {
  static all: FakeWebSocket[] = [];
  readonly sent: Record<string, unknown>[] = [];
  closedByClient = false;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(readonly url: string) {
    FakeWebSocket.all.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(): void {
    this.closedByClient = true;
  }
  receive(msg: ServerMsg): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  seat(key = 'key-1'): void {
    this.receive({ t: 'seat', seatKey: key, seat: 0 });
  }
  drop(code: number): void {
    this.onclose?.({ code });
  }
}

const lobbyView = (): PlayerView => ({
  seat: 0,
  started: false,
  turn: null,
  players: [
    {
      seat: 0,
      name: 'Ann',
      connected: true,
      life: 40,
      counters: {},
      handCount: 0,
      libraryCount: 0,
      zones: { battlefield: [], graveyard: [], exile: [], command: [] },
      hasDeck: false,
      mulligans: 0,
      owedBottom: 0,
    },
  ],
  hand: [],
  looking: [],
  revealed: [],
  log: [],
  settings: { startingLife: 40, autoUntap: true, autoDraw: true, skipFirstDraw: true },
});

const index = {
  byName: new Map(),
  warnings: [],
  findCard: () => undefined,
  listDecks: async () => [],
  loadDeck: async () => {
    throw new Error('no decks');
  },
} as unknown as CardIndex;

let root: FakeElement;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const socket = (): FakeWebSocket => FakeWebSocket.all[FakeWebSocket.all.length - 1]!;
/** What a player can read: text under a hidden element is left out. */
function visible(el: FakeElement): string {
  if (el.hidden) return '';
  return el.childNodes.map((n) => (n instanceof FakeElement ? visible(n) : (n as FakeText).data)).join('');
}
const text = (): string => visible(root);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  FakeWebSocket.all = [];
  const globals = fakeGlobals();
  for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubGlobal('location', { protocol: 'http:', host: 'table:8787', origin: 'http://table:8787', hostname: 'table' });
  root = asFake(globals.document.createElement('div') as unknown as Element);
  enterLobby({ root: asElement(root), index, overrides: {} as Overrides });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function joinRoom(code = 'ABCD'): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  root.find('name box', (el) => el.className === 'name-input').value = 'Ann';
  const room = root.find('room code box', (el) => el.className === 'room-code-input');
  room.value = code;
  room.dispatch('input');
  root.find('name box', (el) => el.className === 'name-input').dispatch('input');
  root.dispatch('submit');
  root.find('join form', (el) => el.tagName === 'form').dispatch('submit');
  await vi.advanceTimersByTimeAsync(0);
}

describe('the lobby screens', () => {
  it('starts on the join form', () => {
    expect(text()).toContain('Your name');
    expect(text()).toContain('Room code');
    expect(FakeWebSocket.all).toHaveLength(0);
  });

  it('goes to the waiting room on joining, and shows the seat once the server answers', async () => {
    await joinRoom();
    expect(text()).toContain('Joining room ABCD…');
    socket().onopen?.();
    expect(socket().sent[0]).toMatchObject({ t: 'join', room: 'ABCD', name: 'Ann' });
    socket().seat();
    socket().receive({ t: 'state', view: lobbyView() });
    expect(text()).not.toContain('Joining room');
    expect(text()).toContain('1. Ann (you)');
  });

  it('a refused join never shows "Joining room…" next to the refusal', async () => {
    await joinRoom();
    socket().onopen?.();
    socket().receive({ t: 'error', text: 'The room is full.' });
    expect(text()).toContain('The room is full.');
    expect(text()).not.toContain('Joining room');
    await vi.advanceTimersByTimeAsync(1000); // the connection closes the socket itself
    socket().drop(1000);
    // Back on the join form with the reason, and no waiting room left.
    expect(text()).toContain('Your name');
    expect(text()).toContain('The room is full.');
    expect(text()).not.toContain('Joining room');
    expect(text()).not.toContain('Leave room');
  });

  it('explains it when the host restarted and the old seat is gone', async () => {
    await joinRoom();
    socket().onopen?.();
    socket().seat('key-1');
    socket().receive({ t: 'state', view: lobbyView() });
    socket().drop(1006);
    await vi.advanceTimersByTimeAsync(500);
    socket().onopen?.();
    expect(socket().sent[0]).toMatchObject({ t: 'join', seatKey: 'key-1' });
    socket().seat('key-2'); // the restarted server did not know key-1
    socket().receive({ t: 'state', view: lobbyView() });
    expect(text()).toContain('The host restarted, so the old game is gone.');
    expect(text()).toContain('1. Ann (you)');
  });

  it('does not say that when the seat simply came back', async () => {
    await joinRoom();
    socket().onopen?.();
    socket().seat('key-1');
    socket().receive({ t: 'state', view: lobbyView() });
    socket().drop(1006);
    await vi.advanceTimersByTimeAsync(500);
    socket().onopen?.();
    socket().seat('key-1');
    socket().receive({ t: 'state', view: lobbyView() });
    expect(text()).not.toContain('host restarted');
  });

  it('Leave room goes back to the join form and gives the lobby seat up first', async () => {
    await joinRoom();
    socket().onopen?.();
    socket().seat();
    socket().receive({ t: 'state', view: lobbyView() });
    const leaving = socket();
    root.button('Leave room').click();
    expect(text()).toContain('Your name');
    expect(leaving.sent.at(-1)).toEqual({ t: 'leave' });
  });
});
