// Serving the web client from memory (the files built into ProxyTable.exe).
import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { startServer, type RunningServer } from './server.js';

const servers: RunningServer[] = [];
const sockets: WebSocket[] = [];

afterEach(async () => {
  for (const ws of sockets.splice(0)) ws.terminate();
  await Promise.all(servers.splice(0).map((s) => s.close()));
});

const SITE = new Map<string, Uint8Array>([
  ['index.html', Buffer.from('<!doctype html><title>SPA-MARKER</title>')],
  ['assets/app-1a2b3c.js', Buffer.from('console.log("APP-MARKER é")')],
  ['assets/style.css', Buffer.from('body{margin:0}')],
]);

async function boot(staticAssets: ReadonlyMap<string, Uint8Array> = SITE): Promise<number> {
  const server = await startServer({ port: 0, host: '127.0.0.1', staticAssets });
  servers.push(server);
  return server.port;
}

/** `target` goes on the wire exactly as written: no client-side cleaning of dots or escapes. */
function request(port: number, target: string, method = 'GET') {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }>((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: target, method }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('embedded web client', () => {
  it('serves index.html and assets with their types, sizes and caching', async () => {
    const port = await boot();

    const home = await request(port, '/');
    expect(home.status).toBe(200);
    expect(home.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(home.headers['cache-control']).toBe('no-cache');
    expect(home.headers['x-content-type-options']).toBe('nosniff');
    expect(home.body).toContain('SPA-MARKER');

    const js = await request(port, '/assets/app-1a2b3c.js?v=1');
    expect(js.status).toBe(200);
    expect(js.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(js.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(Number(js.headers['content-length'])).toBe(SITE.get('assets/app-1a2b3c.js')!.byteLength);
    expect(js.body).toBe('console.log("APP-MARKER é")');

    expect((await request(port, '/assets/style.css')).headers['content-type']).toBe('text/css; charset=utf-8');
  });

  it('answers client-side routes with the app and missing files with 404', async () => {
    const port = await boot();
    for (const route of ['/room/ABCD', '/lobby', '/assets', '/assets/', '/__proto__', '/constructor']) {
      const r = await request(port, route);
      expect(r.status, route).toBe(200);
      expect(r.body, route).toContain('SPA-MARKER');
    }
    const missing = await request(port, '/assets/gone.js');
    expect(missing.status).toBe(404);
    expect(missing.body).not.toContain('SPA-MARKER');
  });

  it('supports HEAD and refuses other methods', async () => {
    const port = await boot();
    const head = await request(port, '/', 'HEAD');
    expect(head.status).toBe(200);
    expect(head.body).toBe('');
    expect(Number(head.headers['content-length'])).toBeGreaterThan(0);

    const post = await request(port, '/', 'POST');
    expect(post.status).toBe(405);
    expect(post.headers.allow).toBe('GET, HEAD');
  });

  it('refuses the same suspicious paths the folder server refuses', async () => {
    const port = await boot(new Map([...SITE, ['../secret.txt', Buffer.from('OUTSIDE-MARKER')]]));
    const refused: [string, number][] = [
      ['/../secret.txt', 403],
      ['/assets/../../secret.txt', 403],
      ['/..%2fsecret.txt', 403],
      ['/%2e%2e/secret.txt', 403],
      ['/....//secret.txt', 403],
      ['/..%5csecret.txt', 400],
      ['/C:/Windows/win.ini', 400],
      ['/index.html%00.png', 400],
      ['/%ZZ', 400],
    ];
    for (const [target, status] of refused) {
      const r = await request(port, target);
      expect(r.status, target).toBe(status);
      expect(r.body, target).not.toContain('OUTSIDE-MARKER');
    }
  });

  it('serves no dot-file, even one that is among the files', async () => {
    const port = await boot(new Map([...SITE, ['.env', Buffer.from('DOT-MARKER')], ['assets/.x.js', Buffer.from('DOT-MARKER')]]));
    for (const target of ['/.env', '/%2Eenv', '/assets/.x.js', '/.env/']) {
      const r = await request(port, target);
      expect(r.status, target).toBe(404);
      expect(r.body, target).not.toContain('DOT-MARKER');
    }
  });

  it('answers 404 when there is no index.html to fall back to', async () => {
    const port = await boot(new Map());
    expect((await request(port, '/')).status).toBe(404);
  });

  it('serves the websocket on the same port', async () => {
    const port = await boot();
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    sockets.push(ws);
    const reply = await new Promise<string>((resolve, reject) => {
      ws.once('error', reject);
      ws.once('open', () => ws.send(JSON.stringify({ t: 'join', room: 'ABCD', name: 'Ann' })));
      ws.once('message', (data) => resolve(data.toString()));
    });
    expect(JSON.parse(reply)).toMatchObject({ t: 'seat', seat: 0 });
  });
});
