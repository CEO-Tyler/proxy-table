// A client older than the server is turned away at the door; one already in is left alone.
import { APP_VERSION, outdatedText, versionProtocol } from '@proxytable/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startServer, type RunningServer } from './server.js';

let server: RunningServer | undefined;
afterEach(async () => {
  await server?.close();
  server = undefined;
});

function knock(port: number, protocols?: string): Promise<{ messages: { t: string; text?: string; code?: string }[]; closed: number | null; ws: WebSocket }> {
  return new Promise((resolve) => {
    const ws = protocols === undefined ? new WebSocket(`ws://127.0.0.1:${port}/ws`) : new WebSocket(`ws://127.0.0.1:${port}/ws`, protocols);
    const seen = { messages: [] as { t: string; text?: string; code?: string }[], closed: null as number | null, ws };
    ws.on('open', () => ws.send(JSON.stringify({ t: 'rooms' })));
    ws.on('message', (data) => {
      seen.messages.push(JSON.parse(String(data)));
      if (seen.messages.at(-1)?.t === 'roomList') resolve(seen);
    });
    ws.on('close', (code) => {
      seen.closed = code;
      resolve(seen);
    });
    ws.on('error', () => resolve(seen));
  });
}

describe('a server that asks for a version', () => {
  it('turns away an older client and one that names no version, telling each to update', async () => {
    server = await startServer({ port: 0, host: '127.0.0.1', minClientVersion: '1.4.0' });
    for (const offered of [versionProtocol('1.3.9'), undefined]) {
      const seen = await knock(server.port, offered);
      expect(seen.messages).toEqual([{ t: 'error', text: outdatedText('1.4.0'), code: 'outdated' }]);
      expect(seen.closed).toBe(4010);
    }
  });

  it('lets in the same version and a newer one', async () => {
    server = await startServer({ port: 0, host: '127.0.0.1', minClientVersion: '1.4.0' });
    for (const offered of [versionProtocol('1.4.0'), versionProtocol('1.10.0')]) {
      const seen = await knock(server.port, offered);
      expect(seen.messages.map((m) => m.t)).toEqual(['roomList']);
      seen.ws.close();
    }
  });

  it('asks for nothing unless told to, and this build offers its own version', async () => {
    server = await startServer({ port: 0, host: '127.0.0.1' });
    expect((await knock(server.port)).messages.map((m) => m.t)).toEqual(['roomList']);
    expect(versionProtocol()).toBe(`proxytable.v${APP_VERSION}`);
  });
});
