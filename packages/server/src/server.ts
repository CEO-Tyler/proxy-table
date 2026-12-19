// HTTP + WebSocket transport. One port serves the web client (when staticDir is given) and the
// game websocket. All game rules live in Game; this file only does framing, rooms, abuse limits
// and fan-out of per-seat views.
import http from 'node:http';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import type { ClientMsg, ServerMsg } from '@proxytable/shared';
import { Game } from './game.js';
import { TokenBucket } from './rateLimit.js';
import { Room, RoomRegistry, type Peer } from './rooms.js';
import { createStaticHandler } from './staticFiles.js';

export interface ServerOptions {
  /** 0 picks a free port; the bound port is returned. */
  port: number;
  /** Serve the built web client from this directory on the same port. */
  staticDir?: string;
  /** Interface to bind; default: all of them. */
  host?: string;
  /** How long a room with every seat disconnected survives. Default 30 minutes. */
  roomTtlMs?: number;
  /** Most rooms open at once. Default 500. */
  maxRooms?: number;
  /** Largest accepted message in bytes. Default 64 KiB. */
  maxMessageBytes?: number;
  /** Per-socket limit: `burst` messages at once, refilled at `perSecond`. Default 30/s, burst 60. */
  rateLimit?: { perSecond?: number; burst?: number };
  /** Recent bad or over-limit messages tolerated per socket before it is closed (1008). Default 20. */
  maxStrikes?: number;
  /** A strike is forgiven this long after it was given, so only sustained abuse closes a socket. Default 10 s. */
  strikeForgiveMs?: number;
  /** Ping interval; a socket that misses a whole interval is dropped. 0 turns it off. Default 30 s. */
  pingIntervalMs?: number;
  /** Uniform [0, 1) source for shuffles, dice and the first player. Default: crypto. */
  rng?: () => number;
}

export interface RunningServer {
  /** The port actually bound (useful with port 0). */
  port: number;
  /** Rooms currently open. */
  roomCount(): number;
  /** Disconnects everyone and stops listening. Safe to call more than once. */
  close(): Promise<void>;
}

/** Close code sent to a socket whose seat was taken over; a client must not auto-reconnect on it. */
export const CLOSE_TAKEN_OVER = 4001;
const CLOSE_ABUSE = 1008;
/** ws drops a socket that sends a frame beyond this many times maxMessageBytes (close code 1009). */
const HARD_LIMIT_FACTOR = 16;
/** A client that lets this much pile up unread is dropped instead of buffered forever. */
const MAX_BUFFERED_BYTES = 8 * 1024 * 1024;
const MAX_SEAT_KEY_LENGTH = 100;

/** Every ClientMsg type; the Record type makes the compiler flag one that is added but missing here. */
const CLIENT_TYPES: Record<ClientMsg['t'], true> = {
  join: true,
  deck: true,
  start: true,
  draw: true,
  mulligan: true,
  shuffle: true,
  move: true,
  tap: true,
  faceDown: true,
  life: true,
  counter: true,
  token: true,
  passTurn: true,
  phase: true,
  look: true,
  closeLook: true,
  mill: true,
  reveal: true,
  hideRevealed: true,
  undo: true,
  chat: true,
  die: true,
};

function secureRandom(): number {
  return globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! / 2 ** 32;
}

/** "abcd" or " AbCd " become "ABCD"; anything but exactly four ASCII letters is null. */
export function normalizeRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim();
  return /^[A-Za-z]{4}$/.test(code) ? code.toUpperCase() : null;
}

class Conn implements Peer {
  room: Room | null = null;
  seat = -1;
  /** Answered the last ping (or sent anything) since the previous one went out. */
  alive = true;
  /** Recent bad messages; leaks away at one per strikeForgiveMs. */
  strikes = 0;
  lastStrikeAt = 0;

  constructor(
    readonly ws: WebSocket,
    readonly bucket: TokenBucket,
  ) {}

  send(msg: ServerMsg): void {
    if (this.ws.readyState !== WebSocket.OPEN) return;
    if (this.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      this.ws.terminate();
      return;
    }
    this.ws.send(JSON.stringify(msg));
  }

  evict(): void {
    this.room = null;
    this.seat = -1;
    this.send({ t: 'error', text: 'This seat was taken over by another connection.' });
    this.ws.close(CLOSE_TAKEN_OVER, 'Seat taken over');
  }
}

export async function startServer(opts: ServerOptions): Promise<RunningServer> {
  const maxMessageBytes = opts.maxMessageBytes ?? 64 * 1024;
  const maxStrikes = opts.maxStrikes ?? 20;
  const strikeForgiveMs = opts.strikeForgiveMs ?? 10_000;
  const perSecond = opts.rateLimit?.perSecond ?? 30;
  const burst = opts.rateLimit?.burst ?? perSecond * 2;
  const pingIntervalMs = opts.pingIntervalMs ?? 30_000;
  const rng = opts.rng ?? secureRandom;

  const registry = new RoomRegistry({
    ttlMs: opts.roomTtlMs ?? 30 * 60_000,
    maxRooms: opts.maxRooms ?? 500,
    makeGame: () => new Game({ rng }),
  });

  const httpServer = http.createServer(opts.staticDir ? createStaticHandler(opts.staticDir) : notFound);
  const wss = new WebSocketServer({ server: httpServer, maxPayload: maxMessageBytes * HARD_LIMIT_FACTOR });
  wss.on('error', () => {}); // listen failures reach the caller through httpServer below
  const conns = new Set<Conn>();

  // ---- messages --------------------------------------------------------------------------------

  /** A bad message: tell the sender, count a strike, and close the socket at the limit. */
  function abuse(conn: Conn, text: string): void {
    conn.send({ t: 'error', text });
    const now = Date.now();
    conn.strikes = Math.max(0, conn.strikes - (now - conn.lastStrikeAt) / strikeForgiveMs) + 1;
    conn.lastStrikeAt = now;
    if (conn.strikes >= maxStrikes) conn.ws.close(CLOSE_ABUSE, 'Too many bad messages');
  }

  function onMessage(conn: Conn, data: RawData, isBinary: boolean): void {
    if (conn.ws.readyState !== WebSocket.OPEN) return; // closing: ignore what is still in flight
    conn.alive = true;
    if (!conn.bucket.take()) return abuse(conn, 'Too many messages; slow down.');
    if (isBinary) return abuse(conn, 'Messages must be JSON text.');
    const bytes = Buffer.isBuffer(data) ? data : Array.isArray(data) ? Buffer.concat(data) : Buffer.from(data);
    if (bytes.length > maxMessageBytes) return abuse(conn, `Message too large (limit ${maxMessageBytes} bytes).`);

    let msg: unknown;
    try {
      msg = JSON.parse(bytes.toString('utf8'));
    } catch {
      return abuse(conn, 'Messages must be valid JSON.');
    }
    if (typeof msg !== 'object' || msg === null || Array.isArray(msg)) return abuse(conn, 'Malformed message.');
    const type = (msg as { t?: unknown }).t;
    if (typeof type !== 'string' || !Object.hasOwn(CLIENT_TYPES, type)) return abuse(conn, 'Unknown message type.');

    const room = conn.room;
    if (!room) {
      if (type !== 'join') return abuse(conn, 'Join a room first.');
      return join(conn, msg as Record<string, unknown>);
    }
    // From here Game validates every field itself; it refuses (and reports) rather than throws.
    room.game.applyMessage(conn.seat, msg as ClientMsg);
    room.broadcast();
  }

  function reply(conn: Conn, text: string): void {
    conn.send({ t: 'error', text });
  }

  function join(conn: Conn, m: Record<string, unknown>): void {
    const code = normalizeRoomCode(m.room);
    if (code === null) return reply(conn, 'Room code must be 4 letters (A to Z).');
    const seatKey = m.seatKey;
    if (seatKey !== undefined && (typeof seatKey !== 'string' || seatKey === '' || seatKey.length > MAX_SEAT_KEY_LENGTH)) {
      return reply(conn, 'Bad seat key.');
    }

    let room = registry.get(code) ?? null;
    const isNew = room === null;
    if (!room) {
      room = registry.create(code);
      if (!room) return reply(conn, 'The server has too many rooms open right now; try again later.');
    }
    const joined = room.game.join(typeof m.name === 'string' ? m.name : '', seatKey);
    if ('error' in joined) {
      if (isNew) registry.discard(room);
      return reply(conn, joined.error);
    }

    // A seat key that is already connected means a refresh or a second tab: the newest one wins.
    room.attach(joined.seat, conn)?.evict();
    conn.room = room;
    conn.seat = joined.seat;
    registry.activate(room);

    // The joiner gets its key and a full state; the join log line is already in that state's log.
    room.game.takeMessages(joined.seat);
    conn.send({ t: 'seat', seatKey: joined.seatKey, seat: joined.seat });
    conn.send({ t: 'state', view: room.game.viewFor(joined.seat) });
    room.broadcast(conn);
  }

  function onClose(conn: Conn): void {
    conns.delete(conn);
    const { room, seat } = conn;
    conn.room = null;
    // A seat taken over by a newer socket is not disconnected: only the current holder counts.
    if (!room || !room.detach(seat, conn)) return;
    room.game.disconnect(seat);
    room.broadcast();
    registry.release(room);
  }

  wss.on('connection', (ws) => {
    const conn = new Conn(ws, new TokenBucket(perSecond, burst));
    conns.add(conn);
    ws.on('pong', () => {
      conn.alive = true;
    });
    ws.on('message', (data, isBinary) => {
      try {
        onMessage(conn, data, isBinary);
      } catch (err) {
        // A bug here must cost one message, not the whole server.
        console.error('Unexpected error handling a message:', err);
        reply(conn, 'The server could not handle that message.');
      }
    });
    ws.on('error', () => {}); // always followed by 'close'
    ws.on('close', () => onClose(conn));
  });

  // ---- lifecycle -------------------------------------------------------------------------------

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(opts.port, opts.host, () => {
      httpServer.off('error', reject);
      resolve();
    });
  });
  const address = httpServer.address();

  // Half-open sockets (a laptop lid closed, wifi gone) never send a close frame; pings find them.
  const pinger =
    pingIntervalMs > 0
      ? setInterval(() => {
          for (const conn of conns) {
            if (!conn.alive) {
              conn.ws.terminate();
              continue;
            }
            conn.alive = false;
            conn.ws.ping();
          }
        }, pingIntervalMs)
      : undefined;
  pinger?.unref();

  let closing: Promise<void> | undefined;
  async function shutdown(): Promise<void> {
    if (pinger) clearInterval(pinger);
    registry.dispose();
    for (const conn of conns) conn.ws.close(1001, 'Server shutting down');
    const force = setTimeout(() => {
      for (const conn of conns) conn.ws.terminate();
    }, 1000);
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    clearTimeout(force);
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
      httpServer.closeAllConnections();
    });
  }

  return {
    port: typeof address === 'object' && address ? address.port : opts.port,
    roomCount: () => registry.size,
    close: () => (closing ??= shutdown()),
  };
}

function notFound(_req: http.IncomingMessage, res: http.ServerResponse): void {
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Proxy Table game server. No web client is served from here.\n');
}
