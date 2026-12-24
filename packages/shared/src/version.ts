// The app's version, the same number as the desktop app's (packages/desktop). A client says which
// version it is when it connects, as a websocket subprotocol, and a server turns away a client older
// than itself: the two would not agree on the messages. A newer client is let in, so a game under
// way is not cut off when a player updates before the host does.

// Only the one field is named, so builds carry the number and not the rest of the file.
import { version } from '../../../package.json';

/**
 * The one place the version is written is the "version" of the package.json at the top of the repo;
 * the desktop app takes it from there too (tauri.conf.json points at that file).
 */
export const APP_VERSION: string = version;

const PREFIX = 'proxytable.v';

/** The websocket subprotocol a client of this version offers. */
export function versionProtocol(version: string = APP_VERSION): string {
  return PREFIX + version;
}

/** The version in a Sec-WebSocket-Protocol header; null when the client named none. */
export function versionFromProtocols(header: string | undefined): string | null {
  for (const offered of (header ?? '').split(',')) {
    const name = offered.trim();
    if (name.startsWith(PREFIX) && /^\d+(\.\d+)*$/.test(name.slice(PREFIX.length))) return name.slice(PREFIX.length);
  }
  return null;
}

/** Below zero when `a` is older than `b`, zero when the same, above when newer: number by number. */
export function compareVersions(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => v.split('.').map((n) => Number.parseInt(n, 10) || 0)) as [number[], number[]];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const difference = (x[i] ?? 0) - (y[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/** What a turned-away client is told. Clients older than this check show it as any other server message. */
export function outdatedText(serverVersion: string): string {
  return `This game is on Proxy Table ${serverVersion}, which is newer than your copy. Close Proxy Table and open it again to update (in a browser, reload the page).`;
}
