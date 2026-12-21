// The waiting room: the room code and its copy button, the seat plates, and Start.
import { DEFAULT_SETTINGS, type PlayerView } from '@proxytable/shared';
import { describe, expect, it, vi } from 'vitest';
import { asFake, type FakeElement } from '../testing/fakeDom.js';
import { deckIndex, makeView, playerSummary, useFakeDom } from '../testing/tableKit.js';
import { copyElementText, type CopyEnv } from './copyText.js';
import { createWaitingRoom } from './waitingRoom.js';

useFakeDom({ toFake: ['setTimeout', 'clearTimeout'] });

/** A copy environment that records what it was asked to do. */
function fakeCopy(select: boolean, copy: boolean) {
  const selected: unknown[] = [];
  const env: CopyEnv = {
    select: (el) => (selected.push(el), select),
    copy: () => copy,
  };
  return { env, selected };
}

function room(copy?: CopyEnv) {
  const starts: number[] = [];
  const w = createWaitingRoom({
    index: deckIndex(),
    room: 'QWER',
    page: { origin: 'http://table:8787', hostname: 'table' },
    deck: null,
    onStart: () => starts.push(1),
    onDeck: () => {},
    onSettings: () => {},
    onLeave: () => {},
    ...(copy ? { copy } : {}),
  });
  return { w, root: asFake(w.element), starts };
}

const view = (seats: [string, boolean, boolean?][], seat = 0): PlayerView =>
  makeView({
    seat,
    started: false,
    turn: null,
    settings: DEFAULT_SETTINGS,
    players: seats.map(([name, hasDeck, connected = true], i) =>
      playerSummary(i, {}, { name, hasDeck, connected, ...(hasDeck ? { commanders: [{ name: `Leader of ${name}`, set: '', num: '' }] } : {}) }),
    ),
  });
const plates = (root: FakeElement): FakeElement[] => root.elements().filter((el) => el.tagName === 'li' && el.className.includes('ptl-plate'));

describe('the room code', () => {
  it('is shown large with a copy button that copies over plain http', () => {
    const { env, selected } = fakeCopy(true, true);
    const { root } = room(env);
    const code = root.find('code', (el) => el.className === 'room-code-big');
    expect(code.textContent).toBe('QWER');
    root.button('Copy code').click();
    expect(selected).toEqual([code]);
    expect(root.find('note', (el) => el.className === 'ptl-copied').textContent).toBe('Copied');
    vi.advanceTimersByTime(3000);
    expect(root.find('note', (el) => el.className === 'ptl-copied').textContent).toBe('');
  });

  it('is left selected for Ctrl+C when the browser will not copy', () => {
    const { root } = room(fakeCopy(true, false).env);
    root.button('Copy code').click();
    expect(root.find('note', (el) => el.className === 'ptl-copied').textContent).toBe('Selected: press Ctrl+C');
  });
});

describe('copyElementText', () => {
  it('selects first, then copies; says what happened', () => {
    const el = {} as HTMLElement;
    expect(copyElementText(el, fakeCopy(true, true).env)).toBe('copied');
    expect(copyElementText(el, fakeCopy(true, false).env)).toBe('selected');
    expect(copyElementText(el, fakeCopy(false, true).env)).toBe('failed');
  });
});

describe('the seat plates', () => {
  it('show each seat: name, you, host, deck chosen or not, connected or not, commanders; then the open seats', () => {
    const { w, root } = room();
    w.update(view([['Ann', true], ['Bob', false, false]], 1), true);
    const [ann, bob, ...open] = plates(root);
    expect(ann!.className).toContain('ready');
    expect(ann!.textContent).toContain('Host');
    expect(ann!.textContent).not.toContain('You');
    expect(ann!.textContent).toContain('Deck chosen');
    expect(ann!.textContent).toContain('Connected');
    expect(ann!.textContent).toContain('Leader of Ann');
    expect(bob!.className).toContain('choosing');
    expect(bob!.className).toContain('offline');
    expect(bob!.className).toContain('you');
    expect(bob!.textContent).toContain('You');
    expect(bob!.textContent).toContain('Choosing a deck…');
    expect(bob!.textContent).toContain('Disconnected');
    expect(open.map((p) => p.textContent)).toEqual(['Open seat', 'Open seat']);
    expect(root.textContent).toContain('2 of 4 seats');
  });
});

describe('Start', () => {
  it('says who it is waiting for, and is explained while it cannot be pressed', () => {
    const { w, root, starts } = room();
    w.update(view([['Ann', true], ['Bob', false]]), true);
    const start = root.button('Start game');
    expect(start.disabled).toBe(true);
    expect(root.find('text', (el) => el.className.startsWith('start-text')).textContent).toBe('Waiting for a deck from Bob.');
    expect(start.title).toBe('Waiting for a deck from Bob.');
    start.click();
    expect(starts).toEqual([]);

    w.update(view([['Ann', true], ['Bob', true]]), true);
    expect(start.disabled).toBe(false);
    start.click();
    expect(starts).toEqual([1]);
  });

  it('waits for the connection, and says so', () => {
    const { w, root } = room();
    w.update(view([['Ann', true], ['Bob', true]]), false);
    expect(root.button('Start game').disabled).toBe(true);
    expect(root.textContent).toContain('Start works again once the connection is back.');
  });
});
