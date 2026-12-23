import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { APP_VERSION } from '@proxytable/shared';
import { expect, it } from 'vitest';

const read = (path: string): string => readFileSync(fileURLToPath(new URL(`../../../../${path}`, import.meta.url)), 'utf8');

it('the version is written once, in the top package.json, and the desktop app reads it from there', () => {
  const version = (JSON.parse(read('package.json')) as { version: string }).version;
  expect(version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(APP_VERSION).toBe(version);
  expect((JSON.parse(read('packages/desktop/src-tauri/tauri.conf.json')) as { version: string }).version).toBe('../../../package.json');
  // Only the number is taken from that file: a build must not carry the rest of it.
  expect(read('packages/shared/src/version.ts')).toContain("import { version } from '../../../package.json';");
});
