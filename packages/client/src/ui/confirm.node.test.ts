// The desktop app's window.confirm() returns a promise (and alert and prompt are no better), so
// client code asks on the page instead: askConfirm in confirm.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('no browser dialogs', () => {
  it('client code never calls window.confirm, alert or prompt', () => {
    const src = new URL('../', import.meta.url);
    const offenders = readdirSync(src, { recursive: true, encoding: 'utf8' })
      .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts'))
      .filter((file) => /window\.(confirm|alert|prompt)\s*\(|(^|[^.\w])(confirm|alert)\s*\(/m.test(readFileSync(new URL(file.replaceAll('\\', '/'), src), 'utf8').replace(/\/\/.*$/gm, '')));
    expect(offenders).toEqual([]);
  });
});
