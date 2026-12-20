import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startFromEnv, waitForEnter, type CliOptions } from './cli.js';
import { startServer, type RunningServer, type ServerOptions } from './server.js';
import { webFiles } from './staticFiles.js';

const closers: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

const SITE = new Map<string, Uint8Array>([['index.html', Buffer.from('<title>BUILT-IN</title>')]]);

/** A new folder, holding a web client when `page` is given. */
function folder(page?: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'proxytable-cli-'));
  if (page !== undefined) writeFileSync(path.join(dir, 'index.html'), page);
  closers.push(async () => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** Runs startFromEnv on the loopback interface, recording what it prints and passes to the server. */
async function run(env: Record<string, string>, extra: Partial<CliOptions> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const started: ServerOptions[] = [];
  const server = await startFromEnv({
    env,
    client: { staticAssets: SITE },
    host: '127.0.0.1',
    out: (line) => out.push(line),
    err: (line) => err.push(line),
    addresses: () => ['192.168.1.20'],
    start: (options) => {
      started.push(options);
      return startServer(options);
    },
    ...extra,
  });
  if (server) closers.push(() => server.close());
  return { server, out: out.join('\n'), err: err.join('\n'), started };
}

function body(server: RunningServer): Promise<string> {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: server.port, path: '/' }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    }).on('error', reject);
  });
}

describe('startFromEnv', () => {
  it('starts the server, shows the addresses and serves the built-in client', async () => {
    const { server, out, err } = await run({ PORT: '0' });
    expect(err).toBe('');
    expect(out).toContain(`On this computer: http://localhost:${server!.port}`);
    expect(out).toContain(`On your network:  http://192.168.1.20:${server!.port}`);
    expect(await body(server!)).toContain('BUILT-IN');
  });

  it('says so when there is no network address', async () => {
    const { out } = await run({ PORT: '0' }, { addresses: () => [] });
    expect(out).toContain('no network address found');
  });

  it('passes the limits from the environment to the server', async () => {
    const { started } = await run({
      PORT: '0',
      MAX_ROOMS: '7',
      ROOM_TTL_MS: '5000',
      MAX_SOCKETS_PER_ADDRESS: '9',
      MAX_ROOM_CREATES_PER_MINUTE: '3',
    });
    expect(started).toHaveLength(1);
    expect(started[0]).toMatchObject({ port: 0, maxRooms: 7, roomTtlMs: 5000, maxSocketsPerAddress: 9, maxRoomCreatesPerMinute: 3 });
  });

  it('serves STATIC_DIR instead of the built-in client when it is set', async () => {
    const dir = folder('<title>OWN</title>');
    const { server, started, out, err } = await run({ PORT: '0', STATIC_DIR: ` ${dir} ` });
    expect(started[0]!.staticDir).toBe(dir);
    expect(started[0]!.staticAssets).toBeUndefined();
    expect(out).toContain(`Serving the web client from ${dir}`);
    expect(err).toBe('');
    expect(await body(server!)).toContain('OWN');
  });

  it.each([
    ['an empty folder', () => folder()],
    ['a folder that is not there', () => path.join(folder(), 'nowhere')],
  ])('says clearly when STATIC_DIR is %s', async (_, make) => {
    const dir = make();
    const { server, out, err } = await run({ PORT: '0', STATIC_DIR: dir });
    expect(server).not.toBeNull();
    expect(err).toContain(`STATIC_DIR is "${dir}", which has no index.html`);
    expect(err).toContain('unset STATIC_DIR');
    expect(out).not.toContain('Serving the web client');
  });

  it('listens on HOST alone when it is set, and says so', async () => {
    const { server, started, out } = await run({ PORT: '0', HOST: '127.0.0.1' }, { host: undefined });
    expect(started[0]!.host).toBe('127.0.0.1');
    expect(out).toContain(`Only on 127.0.0.1 (the HOST setting): http://127.0.0.1:${server!.port}`);
    expect(out).not.toContain('192.168.1.20');
    expect(out).not.toContain('same Wi-Fi');
  });

  it('names HOST when the server cannot listen there', async () => {
    const refused = Object.assign(new Error('getaddrinfo ENOTFOUND nowhere'), { code: 'ENOTFOUND' });
    const { server, err } = await run({ PORT: '0', HOST: 'nowhere' }, { start: () => Promise.reject(refused) });
    expect(server).toBeNull();
    expect(err).toContain('Could not listen on "nowhere" (the HOST setting): getaddrinfo ENOTFOUND nowhere');
  });

  it('brackets an IPv6 HOST in the address', async () => {
    const fake = { port: 8787, close: async () => {} } as unknown as RunningServer;
    const { out } = await run({ HOST: '::1' }, { start: async () => fake });
    expect(out).toContain('http://[::1]:8787');
  });

  it.each(['0.0.0.0', '::'])('shows the network addresses as usual for HOST=%s, which is every interface', async (every) => {
    const fake = { port: 8787, close: async () => {} } as unknown as RunningServer;
    const { out } = await run({ HOST: every }, { start: async () => fake });
    expect(out).toContain('On your network:  http://192.168.1.20:8787');
    expect(out).not.toContain('HOST setting');
  });

  it('serves a client folder when that is what it was given', async () => {
    const { started } = await run({ PORT: '0' }, { client: { staticDir: path.resolve('dist') } });
    expect(started[0]!.staticDir).toBe(path.resolve('dist'));
  });

  it('warns when there is no web client at all', async () => {
    const { out } = await run({ PORT: '0' }, { client: undefined });
    expect(out).toContain('No built web client found');
  });

  it('starts nothing and names every bad setting', async () => {
    const { server, err, started } = await run({ PORT: 'eighty', MAX_ROOMS: '0' });
    expect(server).toBeNull();
    expect(started).toEqual([]);
    expect(err).toContain('PORT must be a whole number');
    expect(err).toContain('MAX_ROOMS must be a whole number');
  });

  it('explains a port that is already in use', async () => {
    const blocker = http.createServer();
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve));
    closers.push(() => new Promise<void>((resolve) => blocker.close(() => resolve())));
    const port = (blocker.address() as { port: number }).port;

    const { server, err } = await run({ PORT: String(port) });
    expect(server).toBeNull();
    expect(err).toContain(`Port ${port} is already in use`);
    expect(err).toContain('already running in another window');
  });

  it('reports any other start failure with its reason', async () => {
    const { server, err } = await run({ PORT: '0' }, { start: () => Promise.reject(new Error('boom')) });
    expect(server).toBeNull();
    expect(err).toContain('Could not start the server: boom');
  });
});

describe('waitForEnter', () => {
  const settled = async (promise: Promise<void>): Promise<boolean> => {
    let done = false;
    void promise.then(() => (done = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    return done;
  };

  it('holds a console window open until Enter', async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true });
    const printed: string[] = [];
    const waiting = waitForEnter(input, (line) => printed.push(line));
    expect(await settled(waiting)).toBe(false);
    expect(printed.join('\n')).toContain('Press Enter to close this window');
    input.write('\n');
    expect(await settled(waiting)).toBe(true);
  });

  it('gives up waiting when the input ends', async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true });
    const waiting = waitForEnter(input, () => {});
    input.end();
    expect(await settled(waiting)).toBe(true);
  });

  it('does not wait when nobody is at a console (a script or a service)', async () => {
    const printed: string[] = [];
    expect(await settled(waitForEnter(new PassThrough(), (line) => printed.push(line)))).toBe(true);
    expect(printed).toEqual([]);
  });
});

describe('webFiles', () => {
  it('takes the web/ assets, under their path below the web root', () => {
    const bytes: Record<string, string> = { 'web/index.html': 'page', 'web/assets/a.js': 'code', 'other.txt': 'no' };
    const files = webFiles(Object.keys(bytes), (key) => new TextEncoder().encode(bytes[key]).buffer as ArrayBuffer);
    expect([...files.keys()].sort()).toEqual(['assets/a.js', 'index.html']);
    expect(Buffer.from(files.get('assets/a.js')!).toString()).toBe('code');
  });
});
