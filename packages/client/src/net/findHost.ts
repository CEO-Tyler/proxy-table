// Which of the group's game servers to use: the first in the list that answers. Everyone has the
// same list in the same order, so everyone lands on the same server.
import type { SocketLike } from './connection.js';
import { versionProtocol } from '@proxytable/shared';

export interface ProbeDeps {
  createSocket?: (url: string) => SocketLike;
  timeoutMs?: number;
}

/** True when a game server at `url` answers in time, with its room list or by saying this app is too old for it. */
export function probeServer(url: string, deps: ProbeDeps = {}): Promise<boolean> {
  const createSocket = deps.createSocket ?? ((to: string) => new WebSocket(to, versionProtocol()) as unknown as SocketLike);
  return new Promise((resolve) => {
    let ws: SocketLike;
    let settled = false;
    const finish = (answer: boolean): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws?.close(1000);
      } catch {
        // Already gone.
      }
      resolve(answer);
    };
    const timer = setTimeout(() => finish(false), deps.timeoutMs ?? 4000);
    try {
      ws = createSocket(url);
    } catch {
      return finish(false);
    }
    ws.onopen = () => ws.send(JSON.stringify({ t: 'rooms' }));
    ws.onmessage = (event) => {
      try {
        if (typeof event.data !== 'string') return;
        const message = JSON.parse(event.data) as { t?: unknown; code?: unknown } | null;
        // A server that says this app is too old is a server all the same: it is chosen, and its message shown.
        if (message?.t === 'roomList' || (message?.t === 'error' && message.code === 'outdated')) finish(true);
      } catch {
        // Not a game server's answer; the timer decides.
      }
    };
    ws.onclose = () => finish(false);
    ws.onerror = () => {};
  });
}

/** All are asked at once; the answer is the first in list order that answered, known as soon as those before it have failed. */
export async function firstAnswering(urls: readonly string[], probe: (url: string) => Promise<boolean> = probeServer): Promise<string | null> {
  const asked = urls.map((url) => probe(url).catch(() => false));
  for (const [i, answer] of asked.entries()) if (await answer) return urls[i]!;
  return null;
}
