import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '@proxytable/shared';
import { expect, it } from 'vitest';

const read = (path: string): string => readFileSync(fileURLToPath(new URL(`../../../desktop/${path}`, import.meta.url)), 'utf8');

it('the version the client and server tell each other is the desktop app\'s version, everywhere it is written', () => {
  expect((JSON.parse(read('src-tauri/tauri.conf.json')) as { version: string }).version).toBe(APP_VERSION);
  expect((JSON.parse(read('package.json')) as { version: string }).version).toBe(APP_VERSION);
  expect(/^version = "([^"]+)"/m.exec(read('src-tauri/Cargo.toml'))?.[1]).toBe(APP_VERSION);
});
