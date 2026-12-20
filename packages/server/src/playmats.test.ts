import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { PLAYMAT_LIMITS, type Playmat, type ServerMsg } from '@proxytable/shared';
import { pngUrl } from '../../shared/src/playmatSamples.js';
import { Game } from './game.js';
import { PlaymatBudget } from './playmats.js';
import { RoomRegistry } from './rooms.js';
import { startServer, type RunningServer, type ServerOptions } from './server.js';

const servers: RunningServer[] = [];
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await Promise.all(servers.splice(0).map((s) => s.close()));
});

type Mat = Extract<ServerMsg, { t: 'playmat' }>;

async function boot(opts: Partial<ServerOptions> = {}): Promise<RunningServer> {
  const server = await startServer({ port: 0, host: '127.0.0.1', ...opts });
  servers.push(server);
  return server;
}

/** Joins a room; `mats` collects the playmat messages, `errors` the error texts. */
async function join(server: RunningServer, name: string, room = 'ABCD', seatKey?: string) {
  const ws = new WebSocket(`ws://127.0.0.1:${server.port}`);
  sockets.push(ws);
  const got: ServerMsg[] = [];
  ws.on('message', (data) => got.push(JSON.parse(data.toString()) as ServerMsg));
  ws.on('error', () => {});
  await new Promise((resolve) => ws.once('open', resolve));
  const client = {
    ws,
    got,
    get mats(): Mat[] {
      return got.filter((m): m is Mat => m.t === 'playmat');
    },
    get errors(): string[] {
      return got.flatMap((m) => (m.t === 'error' ? [m.text] : []));
    },
    get seatKey(): string {
      return got.flatMap((m) => (m.t === 'seat' ? [m.seatKey] : []))[0]!;
    },
    send: (m: unknown) => ws.send(JSON.stringify(m)),
    mat: (mat: unknown, hideOthers = false) => ws.send(JSON.stringify({ t: 'playmat', mat, hideOthers })),
    /** Resolves once everything sent so far has been handled and answered. */
    async sync(): Promise<void> {
      const text = `sync-${Math.random()}`;
      ws.send(JSON.stringify({ t: 'chat', text }));
      await until(() => got.some((m) => m.t === 'log' && m.text.endsWith(text)), 'chat echo');
    },
  };
  client.send({ t: 'join', room, name, ...(seatKey ? { seatKey } : {}) });
  await until(() => got.some((m) => m.t === 'state'), 'join');
  return client;
}

async function until(cond: () => boolean, what: string): Promise<void> {
  const deadline = Date.now() + 3000;
  while (!cond()) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

const preset: Playmat = { kind: 'preset', id: 'ember', fit: 'cover' };
const picture = (total = 64): Playmat => ({ kind: 'image', data: pngUrl(100, 100, total), fit: 'contain' });

describe('playmats over websockets', () => {
  it('sends a change to the others only, and never inside a state', async () => {
    const server = await boot();
    const a = await join(server, 'Ann');
    const b = await join(server, 'Bob');
    a.mat(null);
    b.mat(null);
    await b.sync();
    const big = picture(PLAYMAT_LIMITS.maxImageBytes); // far above the 64 KiB of other messages
    a.mat(big);
    await until(() => b.mats.length === 1, 'the mat');
    expect(b.mats[0]).toEqual({ t: 'playmat', seat: 0, mat: big });
    await a.sync();
    await b.sync();
    expect(a.mats).toEqual([]);
    expect(a.errors).toEqual([]);
    for (const m of [...a.got, ...b.got]) if (m.t === 'state') expect(JSON.stringify(m)).not.toContain('data:image');
  });

  it('gives late joiners and returning players every mat', async () => {
    const server = await boot();
    const a = await join(server, 'Ann');
    a.mat(preset);
    await a.sync();
    const b = await join(server, 'Bob');
    b.mat(null);
    await until(() => b.mats.length === 1, 'the mat already there');
    b.ws.close();
    await until(() => b.ws.readyState === WebSocket.CLOSED, 'close');
    const back = await join(server, 'Bob', 'ABCD', b.seatKey);
    back.mat(null);
    await until(() => back.mats.length === 1, 'the mat again');
    expect(back.mats[0]).toEqual({ t: 'playmat', seat: 0, mat: preset });
  });

  it('keeps mats from a player who hides them, and sends them all when asked again', async () => {
    const server = await boot();
    const a = await join(server, 'Ann');
    const b = await join(server, 'Bob');
    b.mat(null, true);
    a.mat(preset);
    await a.sync();
    await b.sync();
    expect(b.mats).toEqual([]);
    b.send({ t: 'playmat', hideOthers: false });
    await until(() => b.mats.length === 1, 'the mat');
  });

  it('moves mats down with their seats in a lobby', async () => {
    const server = await boot();
    const a = await join(server, 'Ann');
    const b = await join(server, 'Bob');
    const c = await join(server, 'Cat');
    b.mat(preset);
    c.mat(null);
    await c.sync();
    a.send({ t: 'leave' });
    await until(() => c.mats.some((m) => m.removed === true), 'the removal');
    expect(c.mats.at(-1)).toEqual({ t: 'playmat', seat: 0, mat: null, removed: true });
    const d = await join(server, 'Dan');
    d.mat(null);
    await until(() => d.mats.length === 1, 'the moved mat');
    expect(d.mats[0]).toEqual({ t: 'playmat', seat: 0, mat: preset });
  });

  it('refuses bad mats and keeps the good one', async () => {
    const server = await boot();
    const a = await join(server, 'Ann');
    const b = await join(server, 'Bob');
    b.mat(null);
    a.mat(preset);
    await until(() => b.mats.length === 1, 'the mat');
    a.mat({ kind: 'image', data: 'data:image/png;base64,AAAA', fit: 'cover' });
    a.mat({ kind: 'preset', id: 'url(x)', fit: 'cover' });
    a.send({ t: 'playmat', mat: null });
    await until(() => a.errors.length === 3, 'three refusals');
    await b.sync();
    expect(b.mats).toHaveLength(1);
  });

  it('allows the larger size for playmat messages only', async () => {
    const server = await boot();
    const a = await join(server, 'Ann');
    const filler = 'x'.repeat(70_000);
    a.send({ t: 'chat', text: filler });
    a.ws.send(`{"t":"playmat","hideOthers":false,"t":"chat","text":"${filler}"}`);
    a.ws.send(`{"t":"playmat","hideOthers":false,"mat":"${'x'.repeat(PLAYMAT_LIMITS.maxMessageBytes)}"}`);
    await until(() => a.errors.length === 3, 'three refusals');
    for (const error of a.errors) expect(error).toMatch(/too large/i);
  });

  it('limits how often one socket may change its mat', async () => {
    let time = 0;
    const server = await boot({ now: () => time });
    const a = await join(server, 'Ann');
    for (let i = 0; i < 9; i += 1) a.mat(preset);
    await until(() => a.errors.length === 1, 'the limit');
    expect(a.errors[0]).toMatch(/playmat/i);
    time += 2000;
    a.mat(null);
    await a.sync();
    expect(a.errors).toHaveLength(1);
  });

  it('gives each room only its share of the picture memory', async () => {
    const size = (picture(1000) as { data: string }).data.length;
    const server = await boot({ maxPlaymatBytesPerRoom: size + 10 });
    const a = await join(server, 'Ann', 'AAAA');
    const b = await join(server, 'Bob', 'AAAA');
    const c = await join(server, 'Cat', 'CCCC');
    a.mat(picture(1000));
    await a.sync();
    b.mat(picture(1000));
    await until(() => b.errors.length === 1, 'no room in this room');
    expect(b.errors[0]).toMatch(/this room/i);
    c.mat(picture(1000)); // another room has its own share
    await c.sync();
    expect(c.errors).toEqual([]);
    a.mat(preset); // Ann's picture gives its share back
    await a.sync();
    b.mat(picture(1000));
    await b.sync();
    expect(b.errors).toHaveLength(1);
  });

  it('frees a room\'s pictures once nobody is connected; players send their own again on return', async () => {
    const size = (picture(1000) as { data: string }).data.length;
    const server = await boot({ maxPlaymatBytes: size + 10 });
    const a = await join(server, 'Ann', 'AAAA');
    a.mat(picture(1000));
    await a.sync();
    a.ws.close();
    await until(() => server.stats().emptyRooms === 1, 'the room to be empty');
    const b = await join(server, 'Bob', 'BBBB');
    b.mat(picture(1000)); // fits: the empty room holds nothing
    await b.sync();
    expect(b.errors).toEqual([]);
  });

  it('bounds the picture memory of all rooms together', async () => {
    const size = (picture(1000) as { data: string }).data.length;
    const server = await boot({ maxPlaymatBytes: size + 10 });
    const a = await join(server, 'Ann', 'AAAA');
    const b = await join(server, 'Bob', 'BBBB');
    a.mat(picture(1000));
    await a.sync();
    b.mat(picture(1000));
    await until(() => b.errors.length === 1, 'no room');
    expect(b.errors[0]).toMatch(/no room/);
    b.mat(preset);
    a.mat(null);
    await a.sync();
    b.mat(picture(1000));
    await b.sync();
    expect(b.errors).toHaveLength(1);
  });
});

describe('playmat memory', () => {
  it('is returned when the last connection leaves a room', () => {
    const budget = new PlaymatBudget();
    const registry = new RoomRegistry({ ttlMs: 1000, unstartedTtlMs: 1000, maxRooms: 5, seatGraceMs: 1000, playmatBudget: budget, makeGame: () => new Game({ rng: () => 0.5 }) });
    const room = registry.create('ABCD')!;
    room.game.join('Ann');
    const peer = { send: () => {}, evict: () => {}, playmat: { wants: false, bucket: { take: () => true } } };
    room.attach(0, peer as never);
    room.playmats.receive(0, peer as never, { hideOthers: false, mat: picture() });
    expect(budget.used).toBeGreaterThan(0);
    room.detach(0, peer as never);
    registry.release(room);
    expect(budget.used).toBe(0);
    registry.dispose();
  });

  it('is returned when a room is dropped', () => {
    const budget = new PlaymatBudget();
    const registry = new RoomRegistry({ ttlMs: 1000, unstartedTtlMs: 1000, maxRooms: 5, seatGraceMs: 1000, playmatBudget: budget, makeGame: () => new Game({ rng: () => 0.5 }) });
    const room = registry.create('ABCD')!;
    const peer = { send: () => {}, playmat: { wants: false, bucket: { take: () => true } } };
    room.playmats.receive(0, peer as never, { hideOthers: false, mat: picture() });
    expect(budget.used).toBeGreaterThan(0);
    registry.discard(room);
    expect(budget.used).toBe(0);
  });
});
