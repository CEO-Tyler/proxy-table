// Serves the built web client over HTTP from the same port as the websocket: from a folder on disk,
// or from files held in memory (the ones built into ProxyTable.exe).
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
};

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad request',
  403: 'Forbidden',
  404: 'Not found',
  405: 'Method not allowed',
  500: 'Server error',
};

type Handler = (req: IncomingMessage, res: ServerResponse) => void;

function plain(res: ServerResponse, status: number, extra: Record<string, string> = {}): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(`${STATUS_TEXT[status] ?? 'Error'}\n`);
}

/** A name starting with a dot (.env, .git) is never served: the web client has none. */
const isDotName = (segment: string): boolean => segment.startsWith('.');

/**
 * The path segments a request target names, or an HTTP status when the target is refused: 400 for
 * undecodable or suspicious characters, 403 for any attempt to climb out, 404 for a dot-file.
 */
function parseTarget(requestTarget: string): string[] | 400 | 403 | 404 {
  const cut = requestTarget.search(/[?#]/);
  const rawPath = cut < 0 ? requestTarget : requestTarget.slice(0, cut);
  let decoded: string;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return 400;
  }
  // NUL, backslashes and colons (Windows drive letters, alternate data streams) have no place in a URL path.
  if (!decoded.startsWith('/') || /[\0\\:]/.test(decoded)) return 400;
  const segments = decoded.split('/').filter((s) => s !== '' && s !== '.');
  if (segments.some((s) => /^\.{2,}$/.test(s))) return 403;
  if (segments.some(isDotName)) return 404;
  return segments;
}

/** A path with an extension names a file: when it is missing, the app must not answer in its place. */
const hasExtension = (segments: readonly string[]): boolean => path.extname(segments.at(-1) ?? '') !== '';

/** Maps a request target onto a path under `root`, or an HTTP status when it is refused. */
export function locate(root: string, requestTarget: string): { file: string; hasExt: boolean } | 400 | 403 | 404 {
  const segments = parseTarget(requestTarget);
  if (typeof segments === 'number') return segments;
  const file = path.join(root, ...segments);
  if (file !== root && !file.startsWith(root + path.sep)) return 403;
  return { file, hasExt: hasExtension(segments) };
}

/** Answers anything that is not a GET or HEAD; true when it did. */
function refusedMethod(req: IncomingMessage, res: ServerResponse): boolean {
  if (req.method === 'GET' || req.method === 'HEAD') return false;
  plain(res, 405, { Allow: 'GET, HEAD' });
  return true;
}

/** `hashed`: the file is under assets/, where Vite names everything by content hash. */
function writeFileHead(res: ServerResponse, name: string, size: number, hashed: boolean): void {
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(name).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': size,
    'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  });
}

/**
 * The file's details when it may be served: a regular file whose real location, after any
 * symbolic links, is still inside `root` and is no dot-file there. Null otherwise.
 */
async function servable(root: string, file: string) {
  try {
    const [info, realRoot, realFile] = await Promise.all([stat(file), realpath(root), realpath(file)]);
    const inside = path.relative(realRoot, realFile);
    if (!info.isFile() || inside === '' || path.isAbsolute(inside) || inside.split(path.sep).some(isDotName)) return null;
    return info;
  } catch {
    return null;
  }
}

/** GET/HEAD handler: files under staticDir, and index.html for unknown paths without an extension. */
export function createStaticHandler(staticDir: string): Handler {
  const root = path.resolve(staticDir);
  const assets = path.join(root, 'assets') + path.sep;

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (refusedMethod(req, res)) return;
    const target = locate(root, req.url ?? '/');
    if (typeof target === 'number') return plain(res, target);

    let file = target.file;
    let info = await servable(root, file);
    if (!info) {
      if (target.hasExt) return plain(res, 404); // a missing asset must not come back as HTML
      file = path.join(root, 'index.html'); // client-side route: let the app handle it
      info = await servable(root, file);
      if (!info) return plain(res, 404);
    }
    writeFileHead(res, file, info.size, file.startsWith(assets));
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    pipeline(createReadStream(file), res, () => {});
  }

  return (req, res) => {
    handle(req, res).catch(() => plain(res, 500));
  };
}

/**
 * The same, for files held in memory. Keys are paths below the web root with forward slashes
 * ("assets/app.js"); only a key that is present can ever be served, and nothing is read from disk.
 */
export function createAssetHandler(files: ReadonlyMap<string, Uint8Array>): Handler {
  return (req, res) => {
    if (refusedMethod(req, res)) return;
    const segments = parseTarget(req.url ?? '/');
    if (typeof segments === 'number') return plain(res, segments);

    let name = segments.join('/');
    let body = files.get(name);
    if (!body) {
      if (hasExtension(segments)) return plain(res, 404);
      name = 'index.html';
      body = files.get(name);
      if (!body) return plain(res, 404);
    }
    writeFileHead(res, name, body.byteLength, name.startsWith('assets/'));
    res.end(req.method === 'HEAD' ? undefined : body);
  };
}

/** Where the web client's files sit among the executable's assets (see scripts/build-server.mjs). */
const WEB_PREFIX = 'web/';

/** The web client's files out of a program's embedded assets, ready for createAssetHandler. */
export function webFiles(keys: readonly string[], read: (key: string) => ArrayBuffer): Map<string, Uint8Array> {
  return new Map(
    keys.filter((key) => key.startsWith(WEB_PREFIX)).map((key) => [key.slice(WEB_PREFIX.length), new Uint8Array(read(key))]),
  );
}
