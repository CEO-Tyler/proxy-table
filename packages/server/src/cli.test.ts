import http from 'node:http';
import { writeFileSync } from 'node:fs';
import { PassThrough } from 'node:stream';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { startFromEnv, waitForEnter, type CliOptions } from './cli.js';
import { startServer, type RunningServer, type ServerOptions } from './server.js';
import { webFiles } from './staticFiles.js';
import { request, tempDir } from './testkit.js';

const closers: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const close of closers.splice(0)) await close();
});

const SITE = new Map<string, Uint8Array>([['index.html', Buffer.from('<title>BUILT-IN</title>')]]);
/** Stands in for a server that started on port 8787. */
const fake = async () => ({ port: 8787, close: async () => {} }) as unknown as RunningServer;

/** A new folder, holding a web client when `page` is given. */
function folder(page?: string): string {
  const dir = tempDir('proxytable-cli-');
  if (page !== undefined) writeFileSync(path.join(dir, 'index.html'), page);
  return dir;
}

/** Runs startFromEnv on the loopback interface, recording what it prints and passes to the server. */
async function run(env: Record<string, string>, extra: Partial<CliOptions> = {}) {
  const [out, err, started]: [string[], string[], ServerOptions[]] = [[], [], []];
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

const page = async (server: RunningServer | null) => (await request(server!.port, '/')).body;

describe('startFromEnv', () => {
  it('starts the server, shows the addresses and serves the built-in client', async () => {
    const { server, out, err } = await run({ PORT: '0' });
    expect(err).toBe('');
    expect(out).toContain(`On this computer: http://localhost:${server!.port}`);
    expect(out).toContain(`On your network:  http://192.168.1.20:${server!.port}`);
    expect(await page(server)).toContain('BUILT-IN');
  });

  it.each<[string, Record<string, string>, Partial<CliOptions>, string[], string[]]>([
    ['no network address', { PORT: '0' }, { addresses: () => [] }, ['no network address found'], []],
    ['no web client at all', { PORT: '0' }, { client: undefined }, ['No built web client found'], []],
    ['an IPv6 HOST, in brackets', { HOST: '::1' }, { start: fake }, ['http://[::1]:8787'], []],
    ['HOST=0.0.0.0 (every interface)', { HOST: '0.0.0.0' }, { start: fake }, ['On your network:  http://192.168.1.20:8787'], ['HOST setting']],
    ['HOST=:: (every interface)', { HOST: '::' }, { start: fake }, ['On your network:  http://192.168.1.20:8787'], ['HOST setting']],
  ])('says what it should for %s', async (_, env, extra, says, never) => {
    const { out } = await run(env, extra);
    for (const text of says) expect(out).toContain(text);
    for (const text of never) expect(out).not.toContain(text);
  });

  it('passes the limits from the environment to the server', async () => {
    const { started } = await run({ PORT: '0', MAX_ROOMS: '7', ROOM_TTL_MS: '5000', MAX_SOCKETS_PER_ADDRESS: '9', MAX_ROOM_CREATES_PER_MINUTE: '3' });
    expect(started).toEqual([expect.objectContaining({ port: 0, maxRooms: 7, roomTtlMs: 5000, maxSocketsPerAddress: 9, maxRoomCreatesPerMinute: 3 })]);
  });

  it('serves STATIC_DIR instead of the built-in client when it is set', async () => {
    const dir = folder('<title>OWN</title>');
    const { server, started, out, err } = await run({ PORT: '0', STATIC_DIR: ` ${dir} ` });
    expect(started[0]!.staticDir).toBe(dir);
    expect(started[0]!.staticAssets).toBeUndefined();
    expect(out).toContain(`Serving the web client from ${dir}`);
    expect(err).toBe('');
    expect(await page(server)).toContain('OWN');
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

  it('serves a client folder when that is what it was given', async () => {
    const { started } = await run({ PORT: '0' }, { client: { staticDir: path.resolve('dist') } });
    expect(started[0]!.staticDir).toBe(path.resolve('dist'));
  });

  it('listens on HOST alone when it is set, and says so', async () => {
    const { server, started, out } = await run({ PORT: '0', HOST: '127.0.0.1' }, { host: undefined });
    expect(started[0]!.host).toBe('127.0.0.1');
    expect(out).toContain(`Only on 127.0.0.1 (the HOST setting): http://127.0.0.1:${server!.port}`);
    expect(out).not.toMatch(/192\.168\.1\.20|same Wi-Fi/);
  });

  it('starts nothing and names every bad setting', async () => {
    const { server, err, started } = await run({ PORT: 'eighty', MAX_ROOMS: '0' });
    expect([server, started]).toEqual([null, []]);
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

  it.each([
    ['names HOST when the server cannot listen there', { HOST: 'nowhere' }, Object.assign(new Error('getaddrinfo ENOTFOUND nowhere'), { code: 'ENOTFOUND' }), 'Could not listen on "nowhere" (the HOST setting): getaddrinfo ENOTFOUND nowhere'],
    ['reports any other start failure with its reason', {}, new Error('boom'), 'Could not start the server: boom'],
  ])('%s', async (_, env, failure, says) => {
    const { server, err } = await run({ PORT: '0', ...env }, { start: () => Promise.reject(failure) });
    expect(server).toBeNull();
    expect(err).toContain(says);
  });
});

describe('waitForEnter', () => {
  const settled = async (promise: Promise<void>): Promise<boolean> => {
    let done = false;
    void promise.then(() => (done = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    return done;
  };
  const tty = () => Object.assign(new PassThrough(), { isTTY: true });

  it('holds a console window open until Enter, or until the input ends', async () => {
    const input = tty();
    const printed: string[] = [];
    const waiting = waitForEnter(input, (line) => printed.push(line));
    expect(await settled(waiting)).toBe(false);
    expect(printed.join('\n')).toContain('Press Enter to close this window');
    input.write('\n');
    expect(await settled(waiting)).toBe(true);

    const ending = tty();
    const waitingToo = waitForEnter(ending, () => {});
    ending.end();
    expect(await settled(waitingToo)).toBe(true);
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
