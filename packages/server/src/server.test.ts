import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket, type ClientOptions } from 'ws';
import type { CardRef, PlayerView, ServerMsg } from '@proxytable/shared';
import { ManualClock } from './clock.js';
import { startServer, type RunningServer, type ServerOptions } from './server.js';

// ---- harness ---------------------------------------------------------------------------------

const servers: RunningServer[] = [];
const clients: TestClient[] = [];
const tempDirs: string[] = [];

afterEach(async () => {
  for (const c of clients.splice(0)) c.ws.terminate();
  await Promise.all(servers.splice(0).map((s) => s.close()));
  for (const d of tempDirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function boot(opts: Partial<ServerOptions> = {}): Promise<RunningServer> {
  const server = await startServer({ port: 0, host: '127.0.0.1', ...opts });
  servers.push(server);
  return server;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * A server whose clock and timers move only when the test says: no timing test depends on load.
 * Pings are off unless asked for, since one advance can span several ping intervals.
 */
async function bootClocked(opts: Partial<ServerOptions> = {}): Promise<{ server: RunningServer; clock: ManualClock }> {
  const clock = new ManualClock();
  return { server: await boot({ now: clock.now, timers: clock, pingIntervalMs: 0, ...opts }), clock };
}

const isReply = (m: ServerMsg) => m.t === 'seat' || m.t === 'error';

/** A websocket client that remembers every raw frame it receives, so tests can search the payloads. */
class TestClient {
  readonly frames: string[] = [];
  readonly msgs: ServerMsg[] = [];
  closeInfo: { code: number; reason: string } | null = null;
  seat = -1;
  seatKey = '';
  private readonly waiters = new Set<() => void>();

  private constructor(readonly ws: WebSocket) {
    ws.on('message', (data, isBinary) => {
      const text = isBinary ? '<binary>' : data.toString();
      this.frames.push(text);
      this.msgs.push(JSON.parse(text) as ServerMsg);
      this.wake();
    });
    ws.on('close', (code, reason) => {
      this.closeInfo = { code, reason: reason.toString() };
      this.wake();
    });
    ws.on('error', () => {});
  }

  static connect(server: RunningServer, opts?: ClientOptions): Promise<TestClient> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}`, opts);
      const client = new TestClient(ws);
      clients.push(client);
      ws.once('open', () => resolve(client));
      ws.once('error', reject);
    });
  }

  private wake(): void {
    for (const w of [...this.waiters]) w();
  }

  send(msg: unknown): void {
    this.ws.send(JSON.stringify(msg));
  }

  /** Resolves when cond() is true (checked on every received frame and on close). */
  until(cond: () => boolean, what: string, timeoutMs = 3000): Promise<void> {
    const ok = () => {
      try {
        return cond();
      } catch {
        return false;
      }
    };
    if (ok()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const check = () => {
        if (ok()) {
          cleanup();
          resolve();
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`timed out waiting for ${what}`));
      }, timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        this.waiters.delete(check);
      };
      this.waiters.add(check);
    });
  }

  /** Sends a join and resolves with the server's `seat` or `error` reply (after the first state). */
  async join(room: unknown, name: string, seatKey?: unknown): Promise<ServerMsg> {
    const mark = this.msgs.length;
    this.send({ t: 'join', room, name, ...(seatKey === undefined ? {} : { seatKey }) });
    await this.until(() => this.msgs.slice(mark).some(isReply), 'a reply to join');
    const reply = this.msgs.slice(mark).find(isReply)!;
    if (reply.t === 'seat') {
      this.seat = reply.seat;
      this.seatKey = reply.seatKey;
      await this.until(() => this.msgs.slice(mark).some((m) => m.t === 'state'), 'state after seat');
    }
    return reply;
  }

  get view(): PlayerView {
    for (let i = this.msgs.length - 1; i >= 0; i--) {
      const m = this.msgs[i];
      if (m?.t === 'state') return m.view;
    }
    throw new Error('no state received yet');
  }

  errorsSince(mark: number): string[] {
    return this.msgs.slice(mark).flatMap((m) => (m.t === 'error' ? [m.text] : []));
  }

  closed(): Promise<{ code: number; reason: string }> {
    return this.until(() => this.closeInfo !== null, 'the socket to close').then(() => this.closeInfo!);
  }
}

/** 60 uniquely, fixed-width named cards, so a name can be searched for in raw frames. */
function deck(tag: string): { t: 'deck'; cards: CardRef[]; commanders: CardRef[] } {
  const cards = Array.from({ length: 60 }, (_, i) => ({ name: `${tag}-card-${String(i).padStart(3, '0')}`, set: 'TST', num: String(i) }));
  return { t: 'deck', cards, commanders: [] };
}

/** Two players (Ann = seat 0, Bob = seat 1) in a started game. */
async function startedPair(server: RunningServer, room = 'ABCD') {
  const a = await TestClient.connect(server);
  const b = await TestClient.connect(server);
  await a.join(room, 'Ann');
  await b.join(room, 'Bob');
  a.send(deck('ALPHA'));
  b.send(deck('BRAVO'));
  await a.until(() => a.view.players.every((p) => p.hasDeck), 'both decks');
  a.send({ t: 'start' });
  await Promise.all([a.until(() => a.view.started, 'start (a)'), b.until(() => b.view.started, 'start (b)')]);
  return { a, b };
}

/** Polls until cond() holds (server-side effects such as a close being processed have no client event). */
async function eventually(cond: () => boolean, what: string, timeoutMs = 3000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!cond()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await sleep(10);
  }
}

/** Sends a chat from `from` and waits until every `to` has seen it, so everything earlier has been delivered. */
async function syncThrough(from: TestClient, to: TestClient | TestClient[], text: string): Promise<void> {
  from.send({ t: 'chat', text });
  for (const c of Array.isArray(to) ? to : [to]) {
    await c.until(() => c.msgs.some((m) => m.t === 'log' && m.text.endsWith(`: ${text}`)), `chat "${text}"`);
    await c.until(() => c.view.log.some((l) => l.endsWith(`: ${text}`)), `state with "${text}"`);
  }
}

function rawRequest(port: number, rawPath: string, method = 'GET') {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: rawPath, method, agent: false }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    });
    req.on('error', reject);
    req.end();
  });
}

// ---- a scripted game over real sockets -------------------------------------------------------

describe('rooms and play over websockets', () => {
  it('carries a settings change to everyone in the lobby', async () => {
    const server = await boot();
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await a.join('ABCD', 'Ann');
    await b.join('ABCD', 'Bob');
    const mark = b.msgs.length;
    b.send({ t: 'settings', startingLife: 20, autoDraw: false });
    await a.until(() => a.view.settings.startingLife === 20 && a.view.settings.autoDraw === false, 'Ann to see the settings');
    expect(b.errorsSince(mark)).toEqual([]);
  });

  it('gives a closed tab its seat back by name, and nobody else its hand', async () => {
    const { a, b } = await startedPair(await boot());
    const server = servers.at(-1)!;
    const hand = b.view.hand;
    b.ws.terminate();
    await a.until(() => a.view.players[1]!.connected === false, 'Bob to be gone');
    const mark = a.frames.length;

    const c = await TestClient.connect(server);
    expect(await c.join('ABCD', ' bob ')).toMatchObject({ t: 'seat', seat: 1 });
    expect(c.seatKey).not.toBe(b.seatKey);
    expect(c.view.hand).toEqual(hand);
    await a.until(() => a.view.players[1]!.connected, 'Ann to see Bob back');
    await a.until(() => a.msgs.some((m) => m.t === 'log' && m.text === "Bob's seat was rejoined from a new browser"), 'the log line');
    expect(a.frames.slice(mark).join('')).not.toContain('BRAVO-card-');
    expect(c.frames.join('')).not.toContain('ALPHA-card-');

    // The old key is dead: with the seat in use it gets nothing.
    const d = await TestClient.connect(server);
    expect(await d.join('ABCD', 'Bob', b.seatKey)).toMatchObject({ t: 'error', text: expect.stringMatching(/still connected/i) });
    expect(d.msgs.some((m) => m.t === 'state')).toBe(false);
  });

  it('relays an attack declaration as a cue to both players', async () => {
    const { a, b } = await startedPair(await boot());
    const [from, to] = a.view.turn!.activeSeat === 0 ? [a, b] : [b, a];
    from.send({ t: 'attack', seat: to.seat });
    const cue = { t: 'cue', cue: 'attack', from: from.seat, to: to.seat };
    for (const c of [a, b]) await c.until(() => c.msgs.some((m) => m.t === 'cue'), 'the attack cue');
    for (const c of [a, b]) expect(c.msgs.filter((m) => m.t === 'cue')).toEqual([cue]);
  });

  it('carries a transform to the other player', async () => {
    const { a, b } = await startedPair(await boot());
    a.send({ t: 'move', iid: a.view.hand[0]!.iid, to: 'battlefield' });
    await a.until(() => a.view.players[0]!.zones.battlefield.length === 1, 'the card on the battlefield');
    const mark = a.msgs.length;
    const face = { name: 'Night Side', set: '', num: '' };
    a.send({ t: 'transform', iid: a.view.players[0]!.zones.battlefield[0]!.iid, ref: face });
    await b.until(() => b.view.players[0]!.zones.battlefield[0]!.transformed === true, 'Bob to see the other face');
    expect(b.view.players[0]!.zones.battlefield[0]!.ref).toEqual(face);
    expect(a.errorsSince(mark)).toEqual([]);
  });

  it('plays a scripted game and never shows either player the other private cards', async () => {
    const server = await boot();
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);

    // The room code is normalised to upper case, so both land in the same room.
    expect(await a.join('abcd', 'Ann')).toMatchObject({ t: 'seat', seat: 0 });
    expect(await b.join('ABCD', 'Bob')).toMatchObject({ t: 'seat', seat: 1 });
    expect(a.seatKey).not.toBe(b.seatKey);
    expect(a.seatKey.length).toBeGreaterThan(8);
    expect(a.msgs.slice(0, 2).map((m) => m.t)).toEqual(['seat', 'state']); // seat first, then the first state
    await a.until(() => a.view.players.length === 2, 'Bob to appear in the room');
    expect(a.view.players.map((p) => p.name)).toEqual(['Ann', 'Bob']);

    a.send(deck('ALPHA'));
    b.send(deck('BRAVO'));
    await a.until(() => a.view.players.every((p) => p.hasDeck), 'both decks');
    a.send({ t: 'start' });
    const players = [a, b];
    await Promise.all(players.map((p) => p.until(() => p.view.started && p.view.hand.length === 7, 'a started game')));

    // Both draw, then play and tap their first hand card.
    for (const p of players) p.send({ t: 'draw', n: 1 });
    await Promise.all(players.map((p) => p.until(() => p.view.hand.length === 8, 'a hand of 8')));
    const played: string[][] = [[], []];
    for (const p of players) {
      const card = p.view.hand[0]!;
      played[p.seat]!.push(card.ref!.name);
      p.send({ t: 'move', iid: card.iid, to: 'battlefield', pos: { x: 10, y: 20 } });
    }
    await Promise.all(players.map((p) => p.until(() => p.view.players.every((s) => s.zones.battlefield.length === 1), 'both battlefields')));
    for (const p of players) {
      p.send({ t: 'tap', iid: p.view.players[p.seat]!.zones.battlefield[0]!.iid, tapped: true });
    }
    await Promise.all(players.map((p) => p.until(() => p.view.players.every((s) => s.zones.battlefield[0]?.tapped === true), 'both tapped')));

    // The active player passes the turn, then the next one does.
    const first = a.view.turn!.activeSeat;
    players[first]!.send({ t: 'passTurn' });
    await Promise.all(players.map((p) => p.until(() => p.view.turn?.number === 2 && p.view.turn.activeSeat === 1 - first, 'turn 2')));
    players[1 - first]!.send({ t: 'passTurn' });
    await Promise.all(players.map((p) => p.until(() => p.view.turn?.number === 3, 'turn 3')));

    // Bob reaches for Ann's battlefield card: refused, and only Bob hears about it.
    const aMark = a.msgs.length;
    const bMark = b.msgs.length;
    const annsCard = b.view.players[0]!.zones.battlefield[0]!;
    b.send({ t: 'move', iid: annsCard.iid, to: 'hand' });
    await syncThrough(b, [a, b], 'sync');
    expect(b.errorsSince(bMark)).toEqual(['You can only act on your own cards.']);
    expect(a.errorsSince(aMark)).toEqual([]);
    expect(a.view.players[0]!.zones.battlefield).toHaveLength(1);

    // Every frame a client received was its own view, with only its own hand.
    for (const c of players) {
      for (const m of c.msgs) {
        if (m.t !== 'state') continue;
        expect(m.view.seat).toBe(c.seat);
        expect(m.view.hand.every((h) => h.owner === c.seat)).toBe(true);
      }
    }
    // The only card names of the other deck that ever crossed the wire are the cards that player
    // played face-up. Hand and library names never did.
    const namesIn = (c: TestClient, tag: string) => new Set(c.frames.join('\n').match(new RegExp(`${tag}-card-\\d{3}`, 'g')));
    expect(namesIn(b, 'ALPHA')).toEqual(new Set(played[0]));
    expect(namesIn(a, 'BRAVO')).toEqual(new Set(played[1]));
    expect(namesIn(a, 'ALPHA').size).toBeGreaterThan(8); // a does see its own cards (hand + library draws)
  });

  it('forwards log lines to everyone and the game log is part of every state', async () => {
    const server = await boot();
    const { a, b } = await startedPair(server);
    a.send({ t: 'chat', text: 'hello table' });
    await b.until(() => b.msgs.some((m) => m.t === 'log' && m.text === 'Ann: hello table'), 'the chat log line');
    await b.until(() => b.view.log.at(-1) === 'Ann: hello table', 'state carrying the chat');
    await a.until(() => a.msgs.some((m) => m.t === 'log' && m.text === 'Ann: hello table'), 'own chat log line');
  });

  it('refuses a fifth player in a full room with an error and no seat', async () => {
    const server = await boot();
    const seated: TestClient[] = [];
    for (let i = 0; i < 4; i++) {
      const c = await TestClient.connect(server);
      expect(await c.join('FULL', `P${i}`)).toMatchObject({ t: 'seat', seat: i });
      seated.push(c);
    }
    const fifth = await TestClient.connect(server);
    const reply = await fifth.join('FULL', 'Late');
    expect(reply).toMatchObject({ t: 'error', text: expect.stringMatching(/full/i) });
    expect(fifth.msgs.some((m) => m.t === 'seat' || m.t === 'state')).toBe(false);
    expect(fifth.ws.readyState).toBe(WebSocket.OPEN); // a refused join does not drop the socket
    // It can still try another room.
    expect(await fifth.join('FREE', 'Late')).toMatchObject({ t: 'seat', seat: 0 });
    expect(server.roomCount()).toBe(2);
  });

  it('rejects invalid room codes and bad join fields without creating a room', async () => {
    const server = await boot();
    const c = await TestClient.connect(server);
    for (const room of ['ab1d', 'abcde', 'abc', '', '   ', 'AB D', 'ÄBCD', 'ıııı', 123, null, undefined, ['ABCD'], { toString: 'ABCD' }]) {
      const reply = await c.join(room, 'Ann');
      expect(reply).toMatchObject({ t: 'error', text: expect.stringMatching(/room code/i) });
    }
    expect(await c.join('ABCD', 'Ann', 42)).toMatchObject({ t: 'error' });
    expect(await c.join('ABCD', 'Ann', 'x'.repeat(500))).toMatchObject({ t: 'error' });
    expect(server.roomCount()).toBe(0);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    // Whitespace around a valid code is forgiven.
    expect(await c.join(' abcd ', 'Ann')).toMatchObject({ t: 'seat', seat: 0 });
    expect(server.roomCount()).toBe(1);
  });

  it('answers any game message before join, and a second join, with an error', async () => {
    const server = await boot();
    const c = await TestClient.connect(server);
    c.send({ t: 'draw', n: 1 });
    await c.until(() => c.msgs.length === 1, 'an error');
    expect(c.msgs[0]).toMatchObject({ t: 'error', text: expect.stringMatching(/join/i) });
    await c.join('ABCD', 'Ann');
    const mark = c.msgs.length;
    expect(await c.join('WXYZ', 'Ann')).toMatchObject({ t: 'error', text: 'Already seated.' });
    expect(c.errorsSince(mark)).toEqual(['Already seated.']);
    expect(server.roomCount()).toBe(1);
  });

  it('limits the number of open rooms', async () => {
    const server = await boot({ maxRooms: 1 });
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await a.join('ONEE', 'Ann');
    expect(await b.join('TWOO', 'Bob')).toMatchObject({ t: 'error', text: expect.stringMatching(/rooms/i) });
    expect(await b.join('ONEE', 'Bob')).toMatchObject({ t: 'seat', seat: 1 });
    expect(server.roomCount()).toBe(1);
  });
});

describe('what a message sends back', () => {
  it('drops a client that stops reading, mid-broadcast, and the others still get every update', async () => {
    const server = await boot({ rateLimit: { perSecond: 1e6, burst: 1e6 } });
    const [a, b, c] = [await TestClient.connect(server), await TestClient.connect(server), await TestClient.connect(server)];
    await a.join('ABCD', 'Ann');
    await b.join('ABCD', 'Bob'); // seat 1: in the middle of every broadcast
    await c.join('ABCD', 'Cy');
    await syncThrough(a, [a, b, c], 'ready');
    const socket = (b.ws as unknown as { _socket: { pause(): void; resume(): void } })._socket;
    socket.pause(); // Bob's tab stops reading; the server buffers for him until it gives up

    const text = 'x'.repeat(490);
    let sent = 0;
    while (c.view.players[1]!.connected && sent < 5000) {
      for (let i = 0; i < 50; i++) a.send({ t: 'chat', text: `${text} ${sent++}` });
      await syncThrough(a, [a, c], `batch ${sent}`);
    }
    expect(c.view.players[1]!.connected).toBe(false);
    const lines = (client: TestClient) => client.msgs.filter((m) => m.t === 'log' && m.text.startsWith(`Ann: ${text} `)).length;
    expect(lines(a)).toBe(sent);
    expect(lines(c)).toBe(sent);
    socket.resume();
    expect((await b.closed()).code).toBe(1006);
  });

  it('answers a refused message with the error alone, to the sender alone', async () => {
    const { a, b } = await startedPair(await boot());
    await syncThrough(a, [a, b], 'before');
    const aMark = a.msgs.length;
    const bMark = b.msgs.length;
    b.send({ t: 'move', iid: 'no-such-card', to: 'hand' }); // refused
    b.send({ t: 'draw', n: 0 }); // refused
    await syncThrough(b, [a, b], 'after');
    expect(b.msgs.slice(bMark).map((m) => m.t)).toEqual(['error', 'error', 'log', 'state']);
    expect(a.msgs.slice(aMark).map((m) => m.t)).toEqual(['log', 'state']);
  });

  it('sends nothing at all for a message that changes nothing anyone can see', async () => {
    const { a, b } = await startedPair(await boot());
    await syncThrough(a, [a, b], 'before');
    const aMark = a.msgs.length;
    const bMark = b.msgs.length;
    a.send({ t: 'closeLook' }); // nothing was being looked at
    a.send({ t: 'hideRevealed' }); // nothing was revealed
    await syncThrough(a, [a, b], 'after');
    expect(a.msgs.slice(aMark).map((m) => m.t)).toEqual(['log', 'state']);
    expect(b.msgs.slice(bMark).map((m) => m.t)).toEqual(['log', 'state']);
  });

  it('still sends a change to everyone, including a change only the sender can see', async () => {
    const { a, b } = await startedPair(await boot());
    await syncThrough(a, [a, b], 'before');
    const bMark = b.msgs.length;
    a.send({ t: 'look', n: 2 }); // logged, so both get a state
    await a.until(() => a.view.looking.length === 2, 'the looked-at cards');
    await b.until(() => b.msgs.slice(bMark).some((m) => m.t === 'state'), 'a state for Bob');
    const mark = a.msgs.length;
    a.send({ t: 'closeLook' }); // only Ann's own view changes
    await a.until(() => a.view.looking.length === 0, 'the look closed');
    expect(a.msgs.slice(mark).map((m) => m.t)).toEqual(['state']);
  });
});

// ---- hostile input ---------------------------------------------------------------------------

describe('bad input never reaches the game', () => {
  it('answers non-JSON, non-object, unknown and binary frames with an error and keeps the socket', async () => {
    const server = await boot({ maxStrikes: 1000 });
    const c = await TestClient.connect(server);
    const junk = ['not json', '{"t":', '[]', '"join"', '42', 'null', 'true', '{}', '{"t":7}', '{"t":"__proto__"}', '{"t":"nonsense"}'];
    for (const text of junk) c.ws.send(text);
    c.ws.send(Buffer.from([1, 2, 3]));
    await c.until(() => c.msgs.length === junk.length + 1, 'an error per frame');
    expect(c.msgs.every((m) => m.t === 'error')).toBe(true);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    expect(await c.join('ABCD', 'Ann')).toMatchObject({ t: 'seat' }); // still usable
  });

  it('drops junk and oversize messages before the game: nobody else sees a thing', async () => {
    const server = await boot({ maxStrikes: 1000 });
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await a.join('ABCD', 'Ann');
    await b.join('ABCD', 'Bob');
    await syncThrough(a, b, 'warmup');

    const aMark = a.msgs.length;
    const bMark = b.msgs.length;
    a.ws.send('not json');
    a.ws.send('{"t":"nonsense"}');
    a.ws.send('[1,2,3]');
    // Valid chat the game would happily log, but 70 KB is over the 64 KB limit.
    a.send({ t: 'chat', text: 'oversize but valid', pad: 'x'.repeat(70 * 1024) });
    await syncThrough(a, b, 'sentinel');

    const errs = a.errorsSince(aMark);
    expect(errs).toHaveLength(4);
    expect(errs.some((e) => /too large/i.test(e))).toBe(true);
    // Everything Bob received since is the sentinel's own log line and state: the junk was never
    // handed to the game (anything that reaches it is broadcast).
    expect(b.msgs.slice(bMark).map((m) => m.t)).toEqual(['log', 'state']);
    expect(b.frames.join('\n')).not.toContain('oversize but valid');
  });

  it('closes a socket that sends a frame far beyond the limit', async () => {
    const server = await boot();
    const c = await TestClient.connect(server);
    c.ws.send('x'.repeat(2 * 1024 * 1024));
    expect((await c.closed()).code).toBe(1009);
  });

  it('rate limits per socket: extra messages get an error and are dropped', async () => {
    const { server, clock } = await bootClocked({ rateLimit: { perSecond: 1, burst: 3 }, maxStrikes: 1000 });
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await a.join('ABCD', 'Ann'); // one token spent, two left: the clock stands still, so none come back
    await b.join('ABCD', 'Bob');

    const mark = a.msgs.length;
    for (let i = 0; i < 10; i++) a.send({ t: 'chat', text: `spam ${i}` });
    await a.until(() => a.errorsSince(mark).length === 8, 'rate limit errors');
    await b.until(() => b.msgs.filter((m) => m.t === 'log' && /Ann: spam/.test(m.text)).length === 2, 'the two that fit');
    expect(a.errorsSince(mark).every((e) => /slow down/i.test(e))).toBe(true);

    // A second later one token has come back.
    clock.advance(1000);
    await syncThrough(a, b, 'refilled');
    expect(a.errorsSince(mark)).toHaveLength(8);
  });

  it('counts every click of a very fast burst under the default limits', async () => {
    const { a, b } = await startedPair(await boot());
    const mark = a.msgs.length;
    for (let i = 0; i < 40; i++) a.send({ t: 'life', delta: -1 }); // far faster than anyone clicks
    await b.until(() => b.view.players[0]!.life === 0, 'all forty to arrive');
    expect(a.errorsSince(mark)).toEqual([]);
    expect(a.closeInfo).toBeNull();
  });

  it('closes a socket that keeps sending bad messages (1008)', async () => {
    const server = await boot({ maxStrikes: 5 });
    const c = await TestClient.connect(server);
    for (let i = 0; i < 8; i++) c.ws.send('not json');
    expect((await c.closed()).code).toBe(1008);

    // Flooding past the rate limit counts as abuse too.
    const { server: strict } = await bootClocked({ rateLimit: { perSecond: 1, burst: 3 }, maxStrikes: 5 });
    const flood = await TestClient.connect(strict);
    await flood.join('ABCD', 'Ann');
    for (let i = 0; i < 40; i++) flood.send({ t: 'chat', text: `flood ${i}` });
    expect((await flood.closed()).code).toBe(1008);
  });

  it('forgives old strikes: only sustained abuse closes the socket', async () => {
    const { server, clock } = await bootClocked({ maxStrikes: 3, strikeForgiveMs: 100 });
    const c = await TestClient.connect(server);
    c.ws.send('not json');
    c.ws.send('not json'); // two strikes, one short of closing
    await c.until(() => c.msgs.length === 2, 'two errors');
    clock.advance(350); // both forgiven by now
    c.ws.send('not json');
    c.ws.send('not json');
    await c.until(() => c.msgs.length === 4, 'two more errors');
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    for (let i = 0; i < 4; i++) c.ws.send('not json'); // a burst is not forgiven
    expect((await c.closed()).code).toBe(1008);
  });

  it('keeps a seat for the player whose socket was closed for abuse', async () => {
    const server = await boot({ maxStrikes: 3 });
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await a.join('ABCD', 'Ann');
    await b.join('ABCD', 'Bob');
    for (let i = 0; i < 5; i++) a.ws.send('not json');
    expect((await a.closed()).code).toBe(1008);
    await b.until(() => b.view.players[0]!.connected === false, 'Ann shown disconnected');
    const back = await TestClient.connect(server);
    expect(await back.join('ABCD', 'Ann', a.seatKey)).toMatchObject({ t: 'seat', seat: 0, seatKey: a.seatKey });
  });
});

// ---- seats, reconnects, room lifetime --------------------------------------------------------

describe('seats and reconnects', () => {
  it('a join with a seat key that is already connected takes the seat and closes the old socket', async () => {
    const server = await boot();
    const old = await TestClient.connect(server);
    const other = await TestClient.connect(server);
    await old.join('ROOM', 'Ann');
    await other.join('ROOM', 'Bob');

    const fresh = await TestClient.connect(server);
    const reply = await fresh.join('ROOM', 'Ann again', old.seatKey);
    expect(reply).toMatchObject({ t: 'seat', seat: 0, seatKey: old.seatKey });

    const closed = await old.closed();
    expect(closed.code).toBe(4001);
    expect(old.msgs.at(-1)).toMatchObject({ t: 'error', text: expect.stringMatching(/another connection/i) });

    // The old socket closing must not mark the seat disconnected for anyone.
    await syncThrough(fresh, other, 'still here');
    expect(other.view.players[0]).toMatchObject({ name: 'Ann again', connected: true });
    expect(other.msgs.filter((m) => m.t === 'state').every((m) => m.t === 'state' && m.view.players[0]!.connected)).toBe(true);
    expect(fresh.view.seat).toBe(0);
    // Only the new socket drives the seat now.
    const mark = other.msgs.length;
    fresh.send({ t: 'chat', text: 'from the new socket' });
    await other.until(() => other.msgs.slice(mark).some((m) => m.t === 'log' && /new socket/.test(m.text)), 'chat from the new socket');
  });

  it('shows a dropped player as disconnected and restores their seat and cards with the seat key', async () => {
    const server = await boot();
    const { a, b } = await startedPair(server);
    a.send({ t: 'draw', n: 2 });
    await a.until(() => a.view.hand.length === 9, 'a hand of 9');
    const handBefore = a.view.hand;
    const turnBefore = a.view.turn;

    a.ws.close();
    await a.closed();
    await b.until(() => b.view.players[0]!.connected === false, 'Ann shown as disconnected');
    expect(b.msgs.some((m) => m.t === 'log' && /Ann disconnected/.test(m.text))).toBe(true);
    expect(b.view.started).toBe(true); // the game state is kept

    const back = await TestClient.connect(server);
    expect(await back.join('abcd', 'Ann', a.seatKey)).toMatchObject({ t: 'seat', seat: 0, seatKey: a.seatKey });
    expect(back.view.hand).toEqual(handBefore);
    expect(back.view.turn).toEqual(turnBefore);
    expect(back.view.players.map((p) => p.connected)).toEqual([true, true]);
    await b.until(() => b.view.players[0]!.connected === true, 'Ann shown as connected again');
    expect(b.msgs.some((m) => m.t === 'log' && /Ann reconnected/.test(m.text))).toBe(true);

    // After the start, an unknown seat key does not get in.
    const stranger = await TestClient.connect(server);
    expect(await stranger.join('ABCD', 'Cy', 'not-a-seat-key')).toMatchObject({ t: 'error', text: expect.stringMatching(/started/i) });
  });

  it('frees the seat of a player who leaves the lobby, who can then come back as new', async () => {
    const server = await boot();
    const [a, b, c] = [await TestClient.connect(server), await TestClient.connect(server), await TestClient.connect(server)];
    await a.join('ROOM', 'Ann');
    await b.join('ROOM', 'Bob');
    await c.join('ROOM', 'Cy');
    await a.until(() => a.view.players.length === 3, 'three players');

    b.send({ t: 'leave' });
    expect((await b.closed()).code).toBe(1000);
    await a.until(() => a.view.players.length === 2, 'two players');
    expect(a.view.players.map((p) => [p.seat, p.name, p.connected])).toEqual([
      [0, 'Ann', true],
      [1, 'Cy', true],
    ]);
    // Cy moved down a seat and still drives their own.
    await c.until(() => c.view.seat === 1, 'the new seat number');
    c.send(deck('CHARLIE'));
    await a.until(() => a.view.players[1]!.hasDeck, "Cy's deck");
    expect(a.view.players[0]!.hasDeck).toBe(false);

    const back = await TestClient.connect(server);
    const reply = await back.join('ROOM', 'Bob', b.seatKey);
    expect(reply).toMatchObject({ t: 'seat', seat: 2 });
    expect(back.seatKey).not.toBe(b.seatKey);
  });

  it('keeps the seat of a player who leaves a started game', async () => {
    const { server, clock } = await bootClocked({ seatGraceMs: 30_000 });
    const { a, b } = await startedPair(server);
    b.send({ t: 'leave' });
    b.ws.close();
    await a.until(() => a.view.players[1]!.connected === false, 'Bob shown as disconnected');
    clock.advance(10 * 30_000);
    await syncThrough(a, a, 'still two');
    expect(a.view.players).toHaveLength(2);

    const back = await TestClient.connect(server);
    expect(await back.join('ABCD', 'Bob', b.seatKey)).toMatchObject({ t: 'seat', seat: 1, seatKey: b.seatKey });
  });

  it('frees a lobby seat whose socket closed, after seatGraceMs', async () => {
    const { server, clock } = await bootClocked({ seatGraceMs: 60_000 });
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await a.join('ROOM', 'Ann');
    await b.join('ROOM', 'Bob');
    await a.until(() => a.view.players.length === 2, 'two players');
    b.ws.close();
    await a.until(() => a.view.players[1]?.connected === false, 'Bob shown as disconnected'); // the countdown is running
    clock.advance(60_000 - 1);
    await syncThrough(a, a, 'not yet');
    expect(a.view.players).toHaveLength(2);
    clock.advance(1);
    await a.until(() => a.view.players.length === 1, "Bob's seat freed");
    expect(a.msgs.some((m) => m.t === 'log' && m.text === 'Bob left')).toBe(true);
  });

  it('terminates a client that stops answering pings and shows its seat as disconnected', async () => {
    const { server, clock } = await bootClocked({ pingIntervalMs: 30_000 });
    const mute = await TestClient.connect(server, { autoPong: false });
    const live = await TestClient.connect(server);
    await mute.join('ABCD', 'Ann');
    await live.join('ABCD', 'Bob');

    const pinged = new Promise((resolve) => live.ws.once('ping', resolve));
    clock.advance(30_000); // every socket is pinged
    await pinged;
    // The live client answered with a pong at once. The server's answer to a ping of its own, sent
    // after that pong, proves the server has read the pong (a ping does not count as being alive).
    await new Promise((resolve) => {
      live.ws.once('pong', resolve);
      live.ws.ping();
    });
    expect(mute.closeInfo).toBeNull();

    clock.advance(30_000); // the silent one missed a whole interval
    expect((await mute.closed()).code).toBe(1006);
    await live.until(() => live.view.players[0]!.connected === false, 'the silent client dropped');
    expect(live.view.players[1]!.connected).toBe(true); // the one that answers pings stays
    expect(live.ws.readyState).toBe(WebSocket.OPEN);
  });

  it('deletes a room once every seat has been disconnected for roomTtlMs', async () => {
    const { server, clock } = await bootClocked({ roomTtlMs: 60_000 }); // a lobby: unstartedRoomTtlMs is capped at this
    const a = await TestClient.connect(server);
    await a.join('ABCD', 'Ann');
    expect(server.roomCount()).toBe(1);
    a.ws.close();
    await eventually(() => server.stats().emptyRooms === 1, 'the room to be empty');
    clock.advance(60_000 - 1);
    expect(server.roomCount()).toBe(1); // not yet
    clock.advance(1);
    expect(server.roomCount()).toBe(0);

    // The same code starts a fresh room afterwards (the old seat key means nothing).
    const again = await TestClient.connect(server);
    const reply = await again.join('ABCD', 'Ann', a.seatKey);
    expect(reply).toMatchObject({ t: 'seat', seat: 0 });
    expect((reply as { seatKey: string }).seatKey).not.toBe(a.seatKey);
    expect(again.view.started).toBe(false);
  });

  it('keeps a room while anyone is connected and when its players return in time', async () => {
    const TTL = 60_000;
    // The seats are held longer than the room, so the lobby keeps both of them throughout.
    const { server, clock } = await bootClocked({ roomTtlMs: TTL, unstartedRoomTtlMs: TTL, seatGraceMs: 10 * TTL });
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await a.join('ABCD', 'Ann');
    await b.join('ABCD', 'Bob');

    a.ws.close(); // Bob is still there
    await b.until(() => b.view.players[0]!.connected === false, 'Ann shown as disconnected');
    clock.advance(2 * TTL);
    expect(server.roomCount()).toBe(1);

    b.ws.close(); // now the room is empty, and the clock starts
    await eventually(() => server.stats().emptyRooms === 1, 'the room to be empty');
    clock.advance(TTL / 2);
    const back = await TestClient.connect(server);
    expect(await back.join('ABCD', 'Ann', a.seatKey)).toMatchObject({ t: 'seat', seat: 0 });
    clock.advance(2 * TTL); // would have expired by now if the clock had not been cancelled
    expect(server.roomCount()).toBe(1);

    back.ws.close();
    await eventually(() => server.stats().emptyRooms === 1, 'the room to be empty again');
    clock.advance(TTL);
    expect(server.roomCount()).toBe(0);
  });

  it('a seat key from another room opens nothing of the seat it belongs to', async () => {
    const server = await boot();
    const { a } = await startedPair(server, 'GAME');
    const other = await TestClient.connect(server);
    await other.join('OTHR', 'Cy');

    // Into a started game: refused, and no state at all.
    const intruder = await TestClient.connect(server);
    expect(await intruder.join('GAME', 'Cy', other.seatKey)).toMatchObject({ t: 'error', text: expect.stringMatching(/started/i) });
    expect(intruder.msgs.some((m) => m.t === 'state')).toBe(false);

    // Into a lobby: just a new seat with a new key; Ann's seat, hand and key stay hers.
    const stray = await TestClient.connect(server);
    expect(await stray.join('OTHR', 'Ann', a.seatKey)).toMatchObject({ t: 'seat', seat: 1 });
    expect(stray.seatKey).not.toBe(a.seatKey);
    expect(stray.view.hand).toEqual([]);
    expect(stray.frames.join('')).not.toContain('ALPHA-card-');
    await syncThrough(a, a, 'still mine');
    expect(a.view.players[0]!.connected).toBe(true);
  });

  it('close() leaves no timer behind, also for lobby seats whose sockets it closes', async () => {
    const { server, clock } = await bootClocked({ pingIntervalMs: 30_000 });
    const a = await TestClient.connect(server);
    const b = await TestClient.connect(server);
    await TestClient.connect(server); // never joins: its join timer is running
    await a.join('ABCD', 'Ann');
    await b.join('ABCD', 'Bob');
    expect(clock.pending).toBeGreaterThan(0);
    await server.close();
    expect(clock.pending).toBe(0);
  });

  it('close() disconnects clients, frees the port and may be called twice', async () => {
    const server = await boot();
    const c = await TestClient.connect(server);
    await c.join('ABCD', 'Ann');
    await server.close();
    expect((await c.closed()).code).toBe(1001);
    await expect(rawRequest(server.port, '/')).rejects.toThrow();
    await server.close();
  });
});

// ---- static files ----------------------------------------------------------------------------

describe('static files', () => {
  function makeSite() {
    const base = mkdtempSync(path.join(tmpdir(), 'proxytable-static-'));
    tempDirs.push(base);
    const root = path.join(base, 'site');
    mkdirSync(path.join(root, 'assets'), { recursive: true });
    writeFileSync(path.join(root, 'index.html'), '<!doctype html><title>SPA-MARKER</title>');
    writeFileSync(path.join(root, 'assets', 'app-1a2b3c.js'), 'console.log("APP-MARKER")');
    writeFileSync(path.join(root, 'assets', 'style.css'), 'body{margin:0}');
    writeFileSync(path.join(root, 'assets', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    writeFileSync(path.join(base, 'package.json'), '{"secret":"OUTSIDE-MARKER"}'); // one level above the root
    return root;
  }

  it('serves index.html, assets with content types, and a SPA fallback for extensionless paths', async () => {
    const server = await boot({ staticDir: makeSite() });

    const home = await rawRequest(server.port, '/');
    expect(home.status).toBe(200);
    expect(home.headers['content-type']).toMatch(/^text\/html/);
    expect(home.body).toContain('SPA-MARKER');

    const js = await rawRequest(server.port, '/assets/app-1a2b3c.js?v=1');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toMatch(/^text\/javascript/);
    expect(js.headers['x-content-type-options']).toBe('nosniff');
    expect(js.body).toContain('APP-MARKER');

    expect((await rawRequest(server.port, '/assets/style.css')).headers['content-type']).toMatch(/^text\/css/);
    expect((await rawRequest(server.port, '/assets/logo.svg')).headers['content-type']).toBe('image/svg+xml');

    for (const route of ['/room/ABCD', '/lobby', '/assets']) {
      const r = await rawRequest(server.port, route);
      expect(r.status, route).toBe(200);
      expect(r.body, route).toContain('SPA-MARKER');
    }

    const missing = await rawRequest(server.port, '/assets/gone.js');
    expect(missing.status).toBe(404);
    expect(missing.body).not.toContain('SPA-MARKER');

    const head = await rawRequest(server.port, '/assets/app-1a2b3c.js', 'HEAD');
    expect(head.status).toBe(200);
    expect(head.body).toBe('');
    expect(Number(head.headers['content-length'])).toBeGreaterThan(0);

    expect((await rawRequest(server.port, '/', 'POST')).status).toBe(405);
  });

  it('never serves a file outside the static directory', async () => {
    const server = await boot({ staticDir: makeSite() });
    const attempts = [
      '/../package.json',
      '/assets/../../package.json',
      '/..%2fpackage.json',
      '/%2e%2e/package.json',
      '/%2e%2e%2fpackage.json',
      '/..%5cpackage.json',
      '/assets/..%2f..%2fpackage.json',
      '/assets/%2e%2e/%2e%2e/package.json',
      '/....//package.json',
      '/%00',
      '/index.html%00.png',
      '/C:/Windows/win.ini',
      '/%ZZ',
    ];
    for (const attempt of attempts) {
      const r = await rawRequest(server.port, attempt);
      expect([400, 403, 404], attempt).toContain(r.status);
      expect(r.body, attempt).not.toContain('OUTSIDE-MARKER');
    }
    // The literal request from the brief.
    expect([403, 404]).toContain((await rawRequest(server.port, '/../package.json')).status);
  });

  it('serves no dot-file or dot-folder', async () => {
    const root = makeSite();
    writeFileSync(path.join(root, '.env'), 'DOT-MARKER');
    mkdirSync(path.join(root, '.git'));
    writeFileSync(path.join(root, '.git', 'config'), 'DOT-MARKER');
    writeFileSync(path.join(root, 'assets', '.hidden.js'), 'DOT-MARKER');
    const server = await boot({ staticDir: root });
    for (const attempt of ['/.env', '/%2eenv', '/.git/config', '/.git/', '/assets/.hidden.js', '/assets/%2Ehidden.js', '/.git']) {
      const r = await rawRequest(server.port, attempt);
      expect(r.status, attempt).toBe(404);
      expect(r.body, attempt).not.toContain('DOT-MARKER');
    }
  });

  it('follows no symbolic link out of the static directory, but does follow one inside it', async (ctx) => {
    const root = makeSite();
    try {
      symlinkSync(path.join(root, '..', 'package.json'), path.join(root, 'outside.json'));
      symlinkSync(path.join(root, '..'), path.join(root, 'up'), 'dir');
      symlinkSync(path.join(root, 'assets', 'app-1a2b3c.js'), path.join(root, 'alias.js'));
    } catch {
      ctx.skip(); // making links needs extra rights on some Windows setups
    }
    const server = await boot({ staticDir: root });
    for (const attempt of ['/outside.json', '/up/package.json']) {
      const r = await rawRequest(server.port, attempt);
      expect(r.status, attempt).toBe(404);
      expect(r.body, attempt).not.toContain('OUTSIDE-MARKER');
    }
    // An extensionless path through an outside link gets the app, never the file.
    const route = await rawRequest(server.port, '/up');
    expect(route.body).toContain('SPA-MARKER');
    const inside = await rawRequest(server.port, '/alias.js');
    expect(inside.status).toBe(200);
    expect(inside.body).toContain('APP-MARKER');
  });

  it('serves the websocket on the same port, and answers 404 over HTTP without a staticDir', async () => {
    const withSite = await boot({ staticDir: makeSite() });
    const c = await TestClient.connect(withSite);
    expect(await c.join('ABCD', 'Ann')).toMatchObject({ t: 'seat', seat: 0 });

    const bare = await boot();
    expect((await rawRequest(bare.port, '/')).status).toBe(404);
    expect((await rawRequest(bare.port, '/index.html')).status).toBe(404);
  });
});

// ---- room creation, idle rooms and connection limits -----------------------------------------

describe('room and connection limits', () => {
  it('deletes an empty lobby after unstartedRoomTtlMs, but a started game only after roomTtlMs', async () => {
    const MIN = 60_000;
    const { server, clock } = await bootClocked({ roomTtlMs: 30 * MIN, unstartedRoomTtlMs: 2 * MIN });
    const { a, b } = await startedPair(server, 'GAME');
    const lobby = await TestClient.connect(server);
    await lobby.join('LOBB', 'Cy');
    expect(server.roomCount()).toBe(2);

    a.ws.close();
    b.ws.close();
    lobby.ws.close();
    await eventually(() => server.stats().emptyRooms === 2, 'both rooms to be empty');
    clock.advance(2 * MIN - 1);
    expect(server.roomCount()).toBe(2);
    clock.advance(1);
    expect(server.roomCount()).toBe(1); // the lobby went
    // The started game is still there: its player can come back.
    const back = await TestClient.connect(server);
    expect(await back.join('GAME', 'Ann', a.seatKey)).toMatchObject({ t: 'seat', seat: 0, seatKey: a.seatKey });
    back.ws.close();
    await eventually(() => server.stats().emptyRooms === 1, 'the game to be empty again');
    clock.advance(30 * MIN - 1);
    expect(server.roomCount()).toBe(1);
    clock.advance(1);
    expect(server.roomCount()).toBe(0);
  });

  it('at maxRooms, a new room evicts the oldest empty unstarted one and the join succeeds', async () => {
    const server = await boot({ maxRooms: 3 });
    const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(() => TestClient.connect(server)));
    await a!.join('AAAA', 'Ann');
    await b!.join('BBBB', 'Bob');
    await c!.join('CCCC', 'Cy');
    a!.ws.close();
    b!.ws.close();
    await eventually(() => server.stats().emptyRooms === 2, 'both lobbies to be empty');

    expect(await d!.join('DDDD', 'Di')).toMatchObject({ t: 'seat', seat: 0 });
    expect(server.stats()).toMatchObject({ rooms: 3, emptyRooms: 1 });

    // BBBB survived (its player can return); AAAA, the oldest, was evicted.
    const b2 = await TestClient.connect(server);
    expect(await b2.join('BBBB', 'Bob', b!.seatKey)).toMatchObject({ t: 'seat', seat: 0, seatKey: b!.seatKey });
    const a2 = await TestClient.connect(server);
    expect(await a2.join('AAAA', 'Ann', a!.seatKey)).toMatchObject({ t: 'error', text: expect.stringMatching(/too many rooms/i) });
  });

  it('at maxRooms with no empty lobby, evicts the started game everyone left; refuses when every room is in use', async () => {
    const server = await boot({ maxRooms: 2 });
    const lone = await TestClient.connect(server);
    await lone.join('LONE', 'Ann');
    const { a, b } = await startedPair(server, 'GAME');

    const late = await TestClient.connect(server);
    expect(await late.join('NEWW', 'Cy')).toMatchObject({ t: 'error', text: expect.stringMatching(/too many rooms/i) });
    expect(server.roomCount()).toBe(2);

    a.ws.close();
    b.ws.close();
    await eventually(() => server.stats().emptyRooms === 1, 'the game room to be empty');
    expect(await late.join('NEWW', 'Cy')).toMatchObject({ t: 'seat', seat: 0 });
    expect(server.roomCount()).toBe(2);
    // GAME went to make room: its old key starts nothing.
    const back = await TestClient.connect(server);
    expect(await back.join('GAME', 'Ann', a.seatKey)).toMatchObject({ t: 'error', text: expect.stringMatching(/too many rooms/i) });
  });

  it('keeps a started game with one seat for soloRoomTtlMs once its player has gone', async () => {
    const MIN = 60_000;
    const { server, clock } = await bootClocked({ roomTtlMs: 30 * MIN, soloRoomTtlMs: 5 * MIN });
    const a = await TestClient.connect(server);
    await a.join('SOLO', 'Ann');
    a.send(deck('ALPHA'));
    a.send({ t: 'start' });
    await a.until(() => a.view.started, 'the start');
    a.ws.close();
    await eventually(() => server.stats().emptyRooms === 1, 'the room to be empty');
    clock.advance(5 * MIN - 1);
    expect(server.roomCount()).toBe(1);
    clock.advance(1);
    expect(server.roomCount()).toBe(0);
  });

  it('closes a socket that has not joined within joinTimeoutMs (4000) and leaves joined ones alone', async () => {
    const { server, clock } = await bootClocked({ joinTimeoutMs: 10_000 });
    const idle = await TestClient.connect(server);
    const joined = await TestClient.connect(server);
    await joined.join('ABCD', 'Ann');

    clock.advance(10_000 - 1);
    // Still open: the server still answers it (a closing socket's messages are ignored).
    idle.send({ t: 'draw', n: 1 });
    await idle.until(() => idle.msgs.length === 1, 'an answer');
    expect(idle.closeInfo).toBeNull();

    clock.advance(1);
    expect((await idle.closed()).code).toBe(4000);
    expect(idle.msgs.at(-1)).toMatchObject({ t: 'error', text: expect.stringMatching(/join/i) });
    clock.advance(10 * 10_000);
    await syncThrough(joined, joined, 'still here');
    expect(joined.ws.readyState).toBe(WebSocket.OPEN); // its timer was cancelled by the join
    await eventually(() => server.stats().sockets === 1, 'the idle socket to be gone');
  });

  it('gives a socket whose join was refused a fresh joinTimeoutMs to try again', async () => {
    const { server, clock } = await bootClocked({ joinTimeoutMs: 10_000 });
    const c = await TestClient.connect(server);
    clock.advance(9_000);
    expect(await c.join('ab1d', 'Ann')).toMatchObject({ t: 'error' }); // refused: bad code
    clock.advance(9_000); // 18 s after connecting, 9 s after the refusal
    expect(await c.join('ABCD', 'Ann')).toMatchObject({ t: 'seat', seat: 0 });
    clock.advance(60_000);
    await syncThrough(c, c, 'seated');
    expect(c.closeInfo).toBeNull();

    // A refusal is not a way to stay unjoined for ever: the new window runs out too.
    const d = await TestClient.connect(server);
    expect(await d.join('ab1d', 'Dee')).toMatchObject({ t: 'error' });
    clock.advance(10_000);
    expect((await d.closed()).code).toBe(4000);
  });

  it('caps open sockets per address: the excess gets an error and a close, and room frees up when one leaves', async () => {
    const server = await boot({ maxSocketsPerAddress: 2 });
    const c1 = await TestClient.connect(server);
    const c2 = await TestClient.connect(server);
    const c3 = await TestClient.connect(server);
    expect((await c3.closed()).code).toBe(1008);
    expect(c3.msgs).toEqual([{ t: 'error', text: expect.stringMatching(/too many connections/i) }]);
    expect(server.stats().sockets).toBe(2); // the refused socket was never counted
    expect(await c1.join('ABCD', 'Ann')).toMatchObject({ t: 'seat', seat: 0 }); // the others are unaffected
    expect(c2.ws.readyState).toBe(WebSocket.OPEN);

    c1.ws.close();
    await eventually(() => server.stats().sockets === 1, 'the first socket to be released');
    const c4 = await TestClient.connect(server);
    expect(await c4.join('ABCD', 'Bob')).toMatchObject({ t: 'seat', seat: 1 });
  });

  it('ignores X-Forwarded-For: the TCP peer address is what is counted', async () => {
    const server = await boot({ maxSocketsPerAddress: 2, maxRoomCreatesPerMinute: 1 });
    const forwarded = (ip: string) => ({ headers: { 'X-Forwarded-For': ip } });
    const c1 = await TestClient.connect(server, forwarded('203.0.113.1'));
    const c2 = await TestClient.connect(server, forwarded('203.0.113.2'));
    const c3 = await TestClient.connect(server, forwarded('203.0.113.3'));
    expect((await c3.closed()).code).toBe(1008); // all three are 127.0.0.1
    expect(await c1.join('AAAA', 'Ann')).toMatchObject({ t: 'seat' });
    expect(await c2.join('BBBB', 'Bob')).toMatchObject({ t: 'error', text: expect.stringMatching(/created too many rooms/i) });
  });

  it('caps room creations per address per minute, and recovers when the window passes', async () => {
    let now = 5_000_000;
    const server = await boot({ maxRoomCreatesPerMinute: 2, now: () => now });
    const [a, b, c, d] = await Promise.all([1, 2, 3, 4].map(() => TestClient.connect(server)));
    await a!.join('AAAA', 'Ann');
    await b!.join('BBBB', 'Bob');

    expect(await c!.join('CCCC', 'Cy')).toMatchObject({ t: 'error', text: expect.stringMatching(/created too many rooms/i) });
    expect(server.roomCount()).toBe(2);
    // Joining a room that already exists is not a creation.
    expect(await c!.join('AAAA', 'Cy')).toMatchObject({ t: 'seat', seat: 1 });
    expect(server.roomCount()).toBe(2);

    now += 61_000;
    expect(await d!.join('CCCC', 'Di')).toMatchObject({ t: 'seat', seat: 0 });
    expect(server.roomCount()).toBe(3);
  });
});
