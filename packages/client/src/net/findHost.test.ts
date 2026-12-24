import { describe, expect, it, vi } from 'vitest';
import type { SocketLike } from './connection.js';
import { firstAnswering, probeServer } from './findHost.js';

function fakeSocket() {
  const ws = { sent: [] as string[], closed: false, send: (d: string) => void ws.sent.push(d), close: () => void (ws.closed = true), onopen: null, onmessage: null, onclose: null, onerror: null } as SocketLike & { sent: string[]; closed: boolean };
  return ws;
}

describe('probeServer', () => {
  it('is true once the server lists its rooms, and hangs up', async () => {
    const ws = fakeSocket();
    const answer = probeServer('wss://a.example/ws', { createSocket: () => ws });
    ws.onopen?.();
    expect(ws.sent).toEqual(['{"t":"rooms"}']);
    ws.onmessage?.({ data: '{"t":"roomList","rooms":[]}' });
    expect(await answer).toBe(true);
    expect(ws.closed).toBe(true);
  });

  it('is false when the connection drops, nothing useful comes in time, or no socket can be made', async () => {
    const dropped = fakeSocket();
    const first = probeServer('wss://a.example/ws', { createSocket: () => dropped });
    dropped.onclose?.({ code: 1006 });
    expect(await first).toBe(false);
    vi.useFakeTimers();
    const silent = fakeSocket();
    const second = probeServer('wss://a.example/ws', { createSocket: () => silent, timeoutMs: 4000 });
    silent.onmessage?.({ data: '<html>not a game server</html>' });
    await vi.advanceTimersByTimeAsync(4000);
    expect(await second).toBe(false);
    expect(silent.closed).toBe(true);
    vi.useRealTimers();
    expect(await probeServer('nonsense', { createSocket: () => { throw new Error('bad address'); } })).toBe(false);
  });
});

describe('firstAnswering', () => {
  it('is the first in the list that answers, even when a later one answers sooner', async () => {
    const answers: Record<string, [boolean, number]> = { a: [false, 5], b: [true, 30], c: [true, 1] };
    const probe = (url: string) => new Promise<boolean>((r) => setTimeout(() => r(answers[url]![0]), answers[url]![1]));
    expect(await firstAnswering(['a', 'b', 'c'], probe)).toBe('b');
    expect(await firstAnswering(['a'], probe)).toBeNull();
    expect(await firstAnswering([], probe)).toBeNull();
    expect(await firstAnswering(['x', 'c'], (url) => (url === 'x' ? Promise.reject(new Error('boom')) : probe(url)))).toBe('c');
  });
});
