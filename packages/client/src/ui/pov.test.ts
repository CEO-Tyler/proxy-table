// Watching from a player's side: choosing whose, their hand when they allow it, and the card they
// point at; and the player's side of it, the permission and the pointing.
import { DEFAULT_SETTINGS } from '@proxytable/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardIndex } from '../data/cardIndex.js';
import { demoIndex } from '../demo/demoCards.js';
import { setPref } from '../prefs.js';
import { asElement, FakeElement } from '../testing/fakeDom.js';
import { seatView } from '../testing/rulesKit.js';
import { cardView, makeView, playerSummary, useFakeDom } from '../testing/tableKit.js';
import './attackControl.js';
import { enterLobby } from './lobby.js';
import { Overrides } from './overrides.js';
import { createWatchShare, SHARE_PREF } from './watchShare.js';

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
  receive(msg: unknown): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
}

const index = { ...demoIndex(), listDecks: async () => [], loadDeck: async () => ({}) } as unknown as CardIndex;
const ROOM = { id: 'QWER', name: "Bea's room", mode: 'manual' as const, host: 'Bea', seats: [{ name: 'Bea', connected: true }], spectators: 0, started: true, turn: 1, createdAt: 0 };
const socket = (): FakeWebSocket => FakeWebSocket.all.at(-1)!;
let root: FakeElement;

useFakeDom({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
beforeEach(async () => {
  FakeWebSocket.all = [];
  setPref(SHARE_PREF, undefined);
  vi.stubGlobal('WebSocket', FakeWebSocket);
  vi.stubGlobal('location', { protocol: 'http:', host: 'table:8787', origin: 'http://table:8787', hostname: 'table', search: '' });
  root = new FakeElement('div');
  enterLobby({ root: asElement(root), index, overrides: new Overrides(null) });
  await vi.advanceTimersByTimeAsync(0);
});

const players = [playerSummary(0, {}, { name: 'Ann' }), playerSummary(1, {}, { name: 'Bea' })];

async function watch(rules: boolean): Promise<FakeWebSocket> {
  const feed = socket();
  feed.onopen?.();
  feed.receive({ t: 'roomList', rooms: [{ ...ROOM, mode: rules ? 'rules' : 'manual' }], now: 0 });
  root.button('Watch').click();
  await vi.advanceTimersByTimeAsync(0);
  const ws = socket();
  ws.onopen?.();
  ws.receive({ t: 'spectator', room: 'QWER' });
  ws.receive({ t: 'state', view: makeView({ seat: -1, players, settings: { ...DEFAULT_SETTINGS, mode: rules ? 'rules' : 'manual' } }) });
  return ws;
}
const all = (cls: string): FakeElement[] => root.elements().filter((el) => el.classList.contains(cls));
/** What the empty hand strip says (drawn by CSS from this attribute). */
const strip = (): string => root.elements().map((el) => el.dataset.empty ?? '').join(' ');
const choose = (name: string): void => all('pov-choice').find((b) => b.textContent === name)!.click();
const followed = (ws: FakeWebSocket): unknown[] => ws.sent.filter((m) => m.t === 'pov').map((m) => m.seat);

describe('watching from a side', () => {
  it('offers every player, follows the one chosen and can go back to the whole table', async () => {
    const ws = await watch(false);
    expect(all('pov-choice').map((b) => b.textContent)).toEqual(['Whole table', 'Ann', 'Bea']);
    expect(followed(ws)).toEqual([]);
    choose('Bea');
    expect(followed(ws)).toEqual([1]);
    expect(strip()).toContain('Bea keeps their hand private');
    choose('Whole table');
    expect(followed(ws)).toEqual([1, null]);
    expect(strip()).not.toContain('keeps their hand private');
  });

  it('draws the chosen side without treating it as the watcher\'s own', async () => {
    const ws = await watch(false);
    ws.receive({ t: 'state', view: makeView({ seat: -1, players, turn: { number: 1, activeSeat: 0, phase: 'Main1' } }) });
    const main = all('table')[0]!;
    expect(main.classList.contains('watching')).toBe(true);
    choose('Ann');
    expect(main.classList.contains('watching')).toBe(false);
    expect(all('pt-attack')).toHaveLength(0);
    expect(root.textContent).not.toContain('Your turn');
    expect(root.textContent).toContain("Ann's turn");
    choose('Whole table');
    expect(main.classList.contains('watching')).toBe(true);
  });

  it('shows the hand that is sent, and lights the card pointed at', async () => {
    const ws = await watch(false);
    choose('Ann');
    const card = cardView('Plains', { iid: 'h1' });
    ws.receive({ t: 'pov', seat: 0, shared: true, hand: [card], objects: [], pointing: 'h1' });
    const shown = root.elements().filter((el) => el.dataset.iid === 'h1');
    expect(shown).toHaveLength(1);
    expect(shown[0]!.classList.contains('pov-point')).toBe(true);
    ws.receive({ t: 'pov', seat: 0, shared: true, hand: [card], objects: [], pointing: null });
    expect(all('pov-point')).toHaveLength(0);
  });

  it('starts a rules game on the first player\'s side', async () => {
    const ws = await watch(true);
    ws.receive({ t: 'rulesView', view: seatView({ viewer: null }), v: 1 });
    expect(followed(ws)).toEqual([0]);
    choose('Bea');
    expect(followed(ws)).toEqual([0, 1]);
  });
});

describe('being watched', () => {
  const sent: unknown[] = [];
  const send = (m: unknown): boolean => (sent.push(m), true);
  const room = (spectators: number) => ({ t: 'room' as const, id: 'QWER', name: 'x', mode: 'manual' as const, spectators });
  beforeEach(() => (sent.length = 0));

  it('says whether the hand may be seen: no until the player ticks it', () => {
    const share = createWatchShare();
    share.onServerMessage({ t: 'seat', seatKey: 'k', seat: 0 }, send);
    expect(sent).toEqual([{ t: 'share', on: false }]);
    setPref(SHARE_PREF, true);
    expect(sent.at(-1)).toEqual({ t: 'share', on: true });
    share.destroy();
  });

  it('points only while somebody watches, and not too often', async () => {
    const share = createWatchShare(() => Date.now());
    share.onServerMessage({ t: 'seat', seatKey: 'k', seat: 0 }, send);
    share.point('a');
    expect(sent.filter((m) => (m as { t: string }).t === 'point')).toEqual([]);
    share.onServerMessage(room(1), send);
    share.point('a');
    share.point('b');
    share.point('c');
    await vi.advanceTimersByTimeAsync(500);
    expect(sent.filter((m) => (m as { t: string }).t === 'point')).toEqual([{ t: 'point', iid: 'a' }, { t: 'point', iid: 'c' }]);
    share.destroy();
  });
});
