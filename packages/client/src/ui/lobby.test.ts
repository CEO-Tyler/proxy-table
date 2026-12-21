// The lobby's screen changes: join form, waiting room, a refusal, a lost seat, leaving. The server is
// a fake socket; nothing here draws a table.
import type { ServerMsg } from '@proxytable/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardIndex } from '../data/cardIndex.js';
import { asElement, FakeElement, type FakeText } from '../testing/fakeDom.js';
import { lobbyView, useFakeDom } from '../testing/tableKit.js';
import { enterLobby } from './lobby.js';
import type { Overrides } from './overrides.js';

class FakeWebSocket {
  static all: FakeWebSocket[] = [];
  readonly sent: Record<string, unknown>[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  constructor(readonly url: string) {
    FakeWebSocket.all.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(): void {}
  receive(msg: ServerMsg): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

const index = { byName: new Map(), warnings: [], findCard: () => undefined, listDecks: async () => [], loadDeck: async () => ({}) } as unknown as CardIndex;

let root: FakeElement;
const socket = (): FakeWebSocket => FakeWebSocket.all.at(-1)!;
/** What a player can read: text under a hidden element is left out. */
const visible = (el: FakeElement): string => (el.hidden ? '' : el.childNodes.map((n) => (n instanceof FakeElement ? visible(n) : (n as FakeText).data)).join(''));
const text = (): string => visible(root);
const byClass = (cls: string) => root.find(cls, (el) => el.className === cls);
/** The seat plates shown, as "name [tags]". */
const plates = (): string[] =>
  root
    .elements()
    .filter((el) => el.tagName === 'li' && el.className.includes('ptl-plate') && !el.className.includes('open'))
    .map((li) => {
      const name = li.find('name', (el) => el.className === 'seat-name').textContent;
      const tags = li.elements().filter((el) => el.className.startsWith('ptl-tag')).map((el) => el.textContent);
      return [name, ...tags].join(' ');
    });

useFakeDom({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
beforeEach(() => {
  FakeWebSocket.all = [];
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubGlobal('location', { protocol: 'http:', host: 'table:8787', origin: 'http://table:8787', hostname: 'table' });
  root = new FakeElement('div');
  enterLobby({ root: asElement(root), index, overrides: {} as Overrides });
});

/** Fills the join form and submits it. */
async function joinRoom(code = 'ABCD'): Promise<void> {
  await vi.advanceTimersByTimeAsync(0);
  byClass('name-input').value = 'Ann';
  byClass('room-code-input').value = code;
  byClass('room-code-input').dispatch('input');
  byClass('name-input').dispatch('input');
  root.find('join form', (el) => el.tagName === 'form').dispatch('submit');
  await vi.advanceTimersByTimeAsync(0);
}
/** Joins, and has the server seat the player with `key`. */
async function seated(key = 'key-1'): Promise<void> {
  await joinRoom();
  socket().onopen?.();
  socket().receive({ t: 'seat', seatKey: key, seat: 0 });
  socket().receive({ t: 'state', view: lobbyView() });
}
/** The connection drops and comes back; the server answers with `key`. */
async function reconnect(key: string): Promise<void> {
  socket().onclose?.({ code: 1006 });
  await vi.advanceTimersByTimeAsync(500);
  socket().onopen?.();
  expect(socket().sent[0]).toMatchObject({ t: 'join', seatKey: 'key-1' });
  socket().receive({ t: 'seat', seatKey: key, seat: 0 });
  socket().receive({ t: 'state', view: lobbyView() });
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
    socket().receive({ t: 'seat', seatKey: 'key-1', seat: 0 });
    socket().receive({ t: 'state', view: lobbyView() });
    expect(text()).not.toContain('Joining room');
    expect(plates()).toEqual(['Ann You Host']);
  });

  it('a refused join never shows "Joining room…" next to the refusal, and ends on the join form', async () => {
    await joinRoom();
    socket().onopen?.();
    socket().receive({ t: 'error', text: 'The room is full.' });
    expect(text()).toContain('The room is full.');
    expect(text()).not.toContain('Joining room');
    await vi.advanceTimersByTimeAsync(1000); // the connection closes the socket itself
    socket().onclose?.({ code: 1000 });
    expect(text()).toContain('Your name');
    expect(text()).toContain('The room is full.');
    expect(text()).not.toContain('Leave room');
  });

  it('explains it when the host restarted and the old seat is gone', async () => {
    await seated();
    await reconnect('key-2');
    expect(text()).toContain('The host restarted, so the old game is gone.');
    expect(plates()).toEqual(['Ann You Host']);
  });

  it('says nothing of a restart when the seat simply came back', async () => {
    await seated();
    await reconnect('key-1');
    expect(text()).not.toContain('host restarted');
  });

  it('Leave room goes back to the join form and gives the lobby seat up first', async () => {
    await seated();
    const leaving = socket();
    root.button('Leave room').click();
    expect(text()).toContain('Your name');
    expect(leaving.sent.at(-1)).toEqual({ t: 'leave' });
  });
});
