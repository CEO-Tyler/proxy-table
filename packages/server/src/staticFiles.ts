// Serves the built web client over HTTP from the same port as the websocket.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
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

function plain(res: ServerResponse, status: number, extra: Record<string, string> = {}): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(`${STATUS_TEXT[status] ?? 'Error'}\n`);
}

/**
 * Maps a request target onto a path under `root`. Returns an HTTP status when the target is
 * refused: 400 for undecodable or suspicious characters, 403 for any attempt to climb out.
 */
export function locate(root: string, requestTarget: string): { file: string; hasExt: boolean } | 400 | 403 {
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
  const file = path.join(root, ...segments);
  if (file !== root && !file.startsWith(root + path.sep)) return 403;
  return { file, hasExt: path.extname(segments.at(-1) ?? '') !== '' };
}

async function fileInfo(file: string) {
  try {
    const info = await stat(file);
    return info.isFile() ? info : null;
  } catch {
    return null;
  }
}

/** GET/HEAD handler: files under staticDir, and index.html for unknown paths without an extension. */
export function createStaticHandler(staticDir: string): (req: IncomingMessage, res: ServerResponse) => void {
  const root = path.resolve(staticDir);
  const assets = path.join(root, 'assets') + path.sep;

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== 'GET' && req.method !== 'HEAD') return plain(res, 405, { Allow: 'GET, HEAD' });
    const target = locate(root, req.url ?? '/');
    if (typeof target === 'number') return plain(res, target);

    let file = target.file;
    let info = await fileInfo(file);
    if (!info) {
      if (target.hasExt) return plain(res, 404); // a missing asset must not come back as HTML
      file = path.join(root, 'index.html'); // client-side route: let the app handle it
      info = await fileInfo(file);
      if (!info) return plain(res, 404);
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
      'Content-Length': info.size,
      // Vite names everything under assets/ by content hash; the rest must be revalidated.
      'Cache-Control': file.startsWith(assets) ? 'public, max-age=31536000, immutable' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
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
