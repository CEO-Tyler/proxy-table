// The web client over HTTP on the game's port: from a folder (STATIC_DIR) or from memory (the files
// built into ProxyTable.exe). Both go through the same path checks and headers.
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { boot, connect, request, tempDir } from './testkit.js';

const FILES: Record<string, string> = {
  'index.html': '<!doctype html><title>SPA-MARKER</title>',
  'assets/app-1a2b3c.js': 'console.log("APP-MARKER é")',
  'assets/style.css': 'body{margin:0}',
  'assets/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
  // Never served: dot-files, even ones that are there.
  '.env': 'DOT-MARKER',
  '.git/config': 'DOT-MARKER',
  'assets/.hidden.js': 'DOT-MARKER',
};
const OUTSIDE = '{"secret":"OUTSIDE-MARKER"}';

/** site/ holding FILES, with a package.json one level above it. */
function makeSite(): string {
  const base = tempDir('proxytable-static-');
  const root = path.join(base, 'site');
  for (const [name, text] of Object.entries(FILES)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  }
  writeFileSync(path.join(base, 'package.json'), OUTSIDE);
  return root;
}

/** The same files in memory, plus one whose key climbs out. */
const inMemory = () => new Map(Object.entries({ ...FILES, '../package.json': OUTSIDE }).map(([k, v]) => [k, Buffer.from(v)]));

const REFUSED: [string, number][] = [
  ...['/../package.json', '/assets/../../package.json', '/..%2fpackage.json', '/%2e%2e/package.json', '/%2e%2e%2fpackage.json'].map((t) => [t, 403]),
  ...['/assets/..%2f..%2fpackage.json', '/assets/%2e%2e/%2e%2e/package.json', '/....//package.json'].map((t) => [t, 403]),
  ...['/..%5cpackage.json', '/C:/Windows/win.ini', '/%00', '/index.html%00.png', '/%ZZ'].map((t) => [t, 400]),
  ...['/.env', '/%2eenv', '/%2Eenv', '/.env/', '/.git', '/.git/', '/.git/config', '/assets/.hidden.js', '/assets/%2Ehidden.js'].map((t) => [t, 404]),
] as [string, number][];

describe.each([
  ['a folder', () => boot({ staticDir: makeSite() })],
  ['memory', () => boot({ staticAssets: inMemory() })],
])('the web client from %s', (_, start) => {
  it('serves index.html and assets with their types, sizes and caching', async () => {
    const { port } = await start();
    const home = await request(port, '/');
    expect(home).toMatchObject({ status: 200, body: FILES['index.html'] });
    expect(home.headers).toMatchObject({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });

    const js = await request(port, '/assets/app-1a2b3c.js?v=1');
    expect(js).toMatchObject({ status: 200, body: FILES['assets/app-1a2b3c.js'] });
    expect(js.headers).toMatchObject({
      'content-type': 'text/javascript; charset=utf-8',
      'cache-control': 'public, max-age=31536000, immutable',
      'content-length': String(Buffer.byteLength(FILES['assets/app-1a2b3c.js']!)),
    });
    expect((await request(port, '/assets/style.css')).headers['content-type']).toBe('text/css; charset=utf-8');
    expect((await request(port, '/assets/logo.svg')).headers['content-type']).toBe('image/svg+xml');
  });

  it('answers client-side routes with the app, missing files with 404, HEAD without a body and POST with 405', async () => {
    const { port } = await start();
    for (const route of ['/room/ABCD', '/lobby', '/assets', '/assets/', '/__proto__', '/constructor']) {
      expect(await request(port, route), route).toMatchObject({ status: 200, body: FILES['index.html'] });
    }
    const missing = await request(port, '/assets/gone.js');
    expect(missing.status).toBe(404);
    expect(missing.body).not.toContain('SPA-MARKER');

    const head = await request(port, '/assets/app-1a2b3c.js', 'HEAD');
    expect(head).toMatchObject({ status: 200, body: '' });
    expect(Number(head.headers['content-length'])).toBeGreaterThan(0);
    const post = await request(port, '/', 'POST');
    expect(post.status).toBe(405);
    expect(post.headers.allow).toBe('GET, HEAD');
  });

  it('refuses a climb out (403), odd characters (400) and dot-files (404), and serves nothing it should not', async () => {
    const { port } = await start();
    for (const [target, status] of REFUSED) {
      const r = await request(port, target);
      expect(r.status, target).toBe(status);
      expect(r.body, target).not.toMatch(/OUTSIDE-MARKER|DOT-MARKER/);
    }
  });

  it('serves the websocket on the same port', async () => {
    const c = await connect(await start());
    expect(await c.join('ABCD', 'Ann')).toMatchObject({ t: 'seat', seat: 0 });
  });
});

describe('the web client', () => {
  it('follows no symbolic link out of the static directory, but does follow one inside it', async (ctx) => {
    const root = makeSite();
    try {
      symlinkSync(path.join(root, '..', 'package.json'), path.join(root, 'outside.json'));
      symlinkSync(path.join(root, '..'), path.join(root, 'up'), 'dir');
      symlinkSync(path.join(root, 'assets', 'app-1a2b3c.js'), path.join(root, 'alias.js'));
    } catch {
      ctx.skip(); // making links needs extra rights on some Windows setups
    }
    const { port } = await boot({ staticDir: root });
    for (const attempt of ['/outside.json', '/up/package.json']) {
      const r = await request(port, attempt);
      expect(r.status, attempt).toBe(404);
      expect(r.body, attempt).not.toContain('OUTSIDE-MARKER');
    }
    expect((await request(port, '/up')).body).toContain('SPA-MARKER'); // an extensionless path gets the app, never the file
    expect(await request(port, '/alias.js')).toMatchObject({ status: 200, body: FILES['assets/app-1a2b3c.js'] });
  });

  it('answers 404 with no index.html to fall back to, or no client at all', async () => {
    expect((await request((await boot({ staticAssets: new Map() })).port, '/')).status).toBe(404);
    const bare = await boot();
    expect((await request(bare.port, '/')).status).toBe(404);
    expect((await request(bare.port, '/index.html')).status).toBe(404);
  });
});
