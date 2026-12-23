// What both command line entries do (main.ts for `npm run server`, seaMain.ts for ProxyTable.exe):
// read the settings, start the server, and say where to find it or why it could not start.
import { existsSync } from 'node:fs';
import { APP_VERSION } from '@proxytable/shared';
import path from 'node:path';
import { readConfig } from './config.js';
import { lanAddresses } from './lan.js';
import { startServer, type RunningServer, type ServerOptions } from './server.js';

/** The web client to serve when STATIC_DIR is not set: a folder, or files held in memory. */
export type WebClient = { staticDir: string } | { staticAssets: ReadonlyMap<string, Uint8Array> };

export interface CliOptions {
  env: Record<string, string | undefined>;
  /** undefined: there is no built client, so only the game websocket is served. */
  client: WebClient | undefined;
  out: (line: string) => void;
  err: (line: string) => void;
  /** Interface to bind when the HOST setting names none; default: all of them. */
  host?: string;
  /** This machine's network addresses. Default: lanAddresses. */
  addresses?: () => string[];
  /** Default: startServer. */
  start?: (options: ServerOptions) => Promise<RunningServer>;
}

/** Null when the server could not be started; the reason has then been written to `err`. */
export async function startFromEnv(options: CliOptions): Promise<RunningServer | null> {
  const { env, out, err } = options;
  const read = readConfig(env);
  if (!read.ok) {
    for (const error of read.errors) err(error);
    return null;
  }
  const { port, staticDir, limits } = read.config;
  const client: WebClient | undefined = staticDir ? { staticDir } : options.client;
  const host = read.config.host ?? options.host;
  // The HOST setting, unless it names every interface, which is the default anyway.
  const only = ['0.0.0.0', '::', undefined].includes(read.config.host) ? undefined : read.config.host;

  let server: RunningServer;
  try {
    // A real server turns away clients older than itself; the page it serves is always its own version.
    server = await (options.start ?? startServer)({ port, ...limits, ...client, ...(host ? { host } : {}), minClientVersion: APP_VERSION });
  } catch (error) {
    err(
      (error as NodeJS.ErrnoException).code === 'EADDRINUSE'
        ? `Port ${port} is already in use. Is the server already running in another window? Close it, or pick another port with the PORT setting (for example PORT=9000).`
        : only
          ? `Could not listen on "${only}" (the HOST setting): ${(error as Error).message}`
          : `Could not start the server: ${(error as Error).message}`,
    );
    return null;
  }

  out('Proxy Table server is running.');
  if (only) {
    out(`  Only on ${only} (the HOST setting): http://${only.includes(':') ? `[${only}]` : only}:${server.port}`);
  } else {
    out(`  On this computer: http://localhost:${server.port}`);
    const addresses = (options.addresses ?? lanAddresses)();
    for (const address of addresses) out(`  On your network:  http://${address}:${server.port}`);
    if (addresses.length === 0) out('  (no network address found; friends cannot reach this machine)');
  }
  if (client === undefined) out('No built web client found (packages/client/dist); only the game websocket is served.');
  else if (!('staticDir' in client)) out('Serving the built-in web client.');
  else if (!staticDir || existsSync(path.join(staticDir, 'index.html'))) out(`Serving the web client from ${client.staticDir}`);
  else err(`STATIC_DIR is "${staticDir}", which has no index.html, so there is no web page to open. Point it at a built web client, or unset STATIC_DIR to use the usual one.`);
  if (!only) out('Friends on the same Wi-Fi open an "On your network" address. To play over the internet, see PLAYING.md.');
  out('Keep this window open while you play. Press Ctrl+C or close the window to stop.');
  return server;
}

/**
 * Holds a console window open until Enter, so an error can be read before a double-clicked program
 * disappears. Returns at once when input is not a console (run from a script or a service).
 */
export function waitForEnter(input: NodeJS.ReadableStream & { isTTY?: boolean }, out: (line: string) => void): Promise<void> {
  if (!input.isTTY) return Promise.resolve();
  out('\nPress Enter to close this window.');
  return new Promise((resolve) => {
    input.once('data', () => resolve());
    input.once('end', () => resolve());
    input.once('error', () => resolve());
    input.resume();
  });
}
