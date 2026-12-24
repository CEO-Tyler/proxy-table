import { describe, expect, it } from 'vitest';
import { isDesktopApp, serverChoice, socketUrl } from './serverAddress.js';

describe('socketUrl', () => {
  it.each([
    ['table.example.ts.net', 'wss://table.example.ts.net/ws'],
    ['https://table.example.ts.net/', 'wss://table.example.ts.net/ws'],
    ['https://table.example.ts.net/?room=abc', 'wss://table.example.ts.net/ws'],
    ['http://table.example.net', 'ws://table.example.net/ws'],
    ['192.168.1.20:8787', 'ws://192.168.1.20:8787/ws'],
    ['192.168.1.20', 'ws://192.168.1.20/ws'],
    ['localhost:8787', 'ws://localhost:8787/ws'],
    ['gamebox', 'ws://gamebox/ws'],
    ['table.example.net:8443', 'ws://table.example.net:8443/ws'],
    ['https://table.example.net:8443', 'wss://table.example.net:8443/ws'],
    ['wss://table.example.net/ws', 'wss://table.example.net/ws'],
    ['  Table.Example.net  ', 'wss://Table.Example.net/ws'],
  ])('%s', (typed, url) => {
    expect(socketUrl(typed)).toBe(url);
  });

  it.each(['', '   ', 'ftp://table.example.net', 'not an address', 'http://', 'a b.net', 'javascript:alert(1)'])('refuses %j', (typed) => {
    expect(socketUrl(typed)).toBeNull();
  });
});

describe('serverChoice', () => {
  const page = { protocol: 'https:', host: 'table.example.net' };
  const store = (first: Record<string, string> = {}) => {
    const kept = new Map(Object.entries(first));
    return { kept, getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
  };

  it('in a browser the server is whoever served the page, and nothing is asked', () => {
    const choice = serverChoice(page, store(), false);
    expect(choice).toMatchObject({ asks: false, url: 'wss://table.example.net/ws' });
    expect(choice.set('other.example.net')).toBe(false);
    expect(choice.url).toBe('wss://table.example.net/ws');
  });

  it('the desktop app has no server until the player names one, and remembers it', () => {
    const s = store();
    const choice = serverChoice({ protocol: 'http:', host: 'tauri.localhost' }, s, true);
    expect(choice).toMatchObject({ asks: true, typed: '', url: null });
    expect(choice.set('nonsense address')).toBe(false);
    expect(choice.url).toBeNull();
    expect(choice.set(' host.example.ts.net ')).toBe(true);
    expect(choice).toMatchObject({ typed: 'host.example.ts.net', url: 'wss://host.example.ts.net/ws' });
    expect(serverChoice(page, s, true).url).toBe('wss://host.example.ts.net/ws');
  });

  it('works without storage', () => {
    const choice = serverChoice(page, null, true);
    expect(choice.set('192.168.1.20:8787')).toBe(true);
    expect(choice.url).toBe('ws://192.168.1.20:8787/ws');
  });
});

describe('isDesktopApp', () => {
  it('goes by the object the shell puts on the page', () => {
    expect(isDesktopApp({})).toBe(false);
    expect(isDesktopApp({ __TAURI_INTERNALS__: {} })).toBe(true);
  });
});
