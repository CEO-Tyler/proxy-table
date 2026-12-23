// The group's list of game servers: a text file in the shared card folder with one address a line
// (the friends who host, each with their own Tailscale address). The desktop app asks every one of
// them for its rooms, so whoever is hosting tonight shows up without anyone passing a link around.
import { socketUrl } from '../net/serverAddress.js';

export interface Host {
  /** The line as written, for showing. */
  label: string;
  /** Its websocket address. */
  url: string;
}

export interface HostList {
  hosts: Host[];
  /** Lines that are not addresses, for whoever keeps the file. */
  unread: string[];
}

/** Blank lines and lines starting with # are ignored; an address listed twice counts once. */
export function parseHosts(text: string): HostList {
  const out: HostList = { hosts: [], unread: [] };
  const seen = new Set<string>();
  // Notepad may put a byte-order mark at the start of the file.
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const url = socketUrl(line);
    if (url === null) out.unread.push(line);
    else if (!seen.has(url.toLowerCase())) {
      seen.add(url.toLowerCase());
      out.hosts.push({ label: line, url });
    }
  }
  return out;
}
