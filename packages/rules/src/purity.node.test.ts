// The package must stay pure (CLAUDE.md): no Node or DOM APIs, no dependency but
// @proxytable/shared, no randomness or clock of its own. The type check already hides host
// types from the sources (tsconfig "types": []); this scans the files themselves, which also
// catches what types cannot (Math.random and Date are part of the language).
//
// This is the one file that may use Node: it is named *.node.test.ts and is type-checked by
// tsconfig.test.json.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = dirname(fileURLToPath(import.meta.url));

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return filesUnder(path);
    return entry.name.endsWith('.ts') ? [path] : [];
  });
}

const ALL = filesUnder(SRC).map((path) => ({ name: relative(SRC, path).replaceAll('\\', '/'), text: readFileSync(path, 'utf8') }));
const isTest = (name: string): boolean => name.endsWith('.test.ts');
const SOURCES = ALL.filter((f) => !isTest(f.name));
/** This file is left out of the scan of tests: its scanner samples are import statements in strings. */
const TESTS = ALL.filter((f) => isTest(f.name) && f.name !== 'purity.node.test.ts');

/** Every module specifier a file imports or re-exports, static or dynamic. */
function specifiers(text: string): string[] {
  const found: string[] = [];
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
    /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) found.push(match[1] as string);
  }
  return found;
}

/** Code with comments and string contents removed, so that prose about "Date" or "window" is not a finding. */
function codeOnly(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, "''");
}

describe('the specifier scanner', () => {
  it.each<[string, string[]]>([
    ["import { a } from './a.js';", ['./a.js']],
    ["import type { A } from '@proxytable/shared';", ['@proxytable/shared']],
    ["import * as fs from 'node:fs';", ['node:fs']],
    ["import 'side-effect';", ['side-effect']],
    ["export * from './b.js';\nexport type * from \"./c.js\";", ['./b.js', './c.js']],
    ["export { x as y } from './d.js';", ['./d.js']],
    ["import {\n  a,\n  b,\n} from './multi.js';", ['./multi.js']],
    ["const m = await import('ws');", ['ws']],
    ["const fs = require('fs');", ['fs']],
    ["const text = 'not an import';", []],
  ])('%s', (text, expected) => {
    expect(specifiers(text)).toStrictEqual(expected);
  });
});

describe('purity of packages/rules', () => {
  it('finds the sources', () => {
    const names = SOURCES.map((f) => f.name);
    for (const expected of ['index.ts', 'state.ts', 'ir.ts', 'contracts.ts', 'testing/scenario.ts']) expect(names).toContain(expected);
    expect(TESTS.length).toBeGreaterThan(5);
  });

  it.each(SOURCES.map((f) => [f.name, f] as const))('%s imports only its own package and @proxytable/shared', (_name, file) => {
    for (const spec of specifiers(file.text)) {
      const ok = spec === '@proxytable/shared' || ((spec.startsWith('./') || spec.startsWith('../')) && !spec.includes('packages/'));
      expect(ok, 'import of ' + spec).toBe(true);
    }
  });

  it.each(SOURCES.map((f) => [f.name, f] as const))('%s stays inside packages/rules/src', (name, file) => {
    const depth = name.split('/').length - 1;
    for (const spec of specifiers(file.text).filter((s) => s.startsWith('.'))) {
      const ups = spec.split('/').filter((part) => part === '..').length;
      expect(ups, 'import of ' + spec).toBeLessThanOrEqual(depth);
    }
  });

  it.each(TESTS.map((f) => [f.name, f] as const))('test %s adds only vitest (and Node, in *.node.test.ts)', (name, file) => {
    for (const spec of specifiers(file.text)) {
      const node = spec.startsWith('node:') && name.endsWith('.node.test.ts');
      const ok = spec === 'vitest' || spec === '@proxytable/shared' || spec.startsWith('./') || spec.startsWith('../') || node;
      expect(ok, 'import of ' + spec).toBe(true);
    }
  });

  // Host and non-deterministic APIs, as they would appear in code.
  const BANNED: [string, RegExp][] = [
    ['Math.random', /\bMath\s*\.\s*random\b/],
    ['Date', /\bDate\s*\.\s*now\b|\bnew\s+Date\b|\bDate\s*\(/],
    ['performance', /\bperformance\s*\./],
    ['crypto', /\bcrypto\s*\.|\bglobalThis\s*\.\s*crypto\b/],
    ['structuredClone', /\bstructuredClone\s*\(/],
    ['timers', /\b(?:setTimeout|setInterval|setImmediate|queueMicrotask|requestAnimationFrame)\s*\(/],
    ['process', /\bprocess\s*\.\s*(?:env|argv|cwd|exit|platform|hrtime|stdout|stderr|nextTick)\b/],
    ['Buffer', /\bBuffer\s*\.\s*(?:from|alloc)\b/],
    ['the DOM', /\b(?:window|document|navigator|localStorage|sessionStorage|location)\s*\./],
    ['network', /\bfetch\s*\(|\bnew\s+(?:WebSocket|XMLHttpRequest)\b/],
    ['console', /\bconsole\s*\.\s*(?:log|warn|error|info|debug)\b/],
    ['atob and btoa', /\b(?:atob|btoa)\s*\(/],
    ['eval', /\beval\s*\(|\bnew\s+Function\b/],
  ];

  it.each(BANNED)('no source uses %s', (_label, pattern) => {
    const offenders = SOURCES.filter((f) => !f.name.endsWith('.d.ts') && pattern.test(codeOnly(f.text))).map((f) => f.name);
    expect(offenders).toStrictEqual([]);
  });

  it('the scan for banned APIs sees through comments and strings but not code', () => {
    const date = BANNED.find(([label]) => label === 'Date')![1];
    expect(date.test(codeOnly("// new Date() in a comment\nconst s = 'Date.now()';"))).toBe(false);
    expect(date.test(codeOnly('const t = Date.now();'))).toBe(true);
    expect(BANNED.find(([label]) => label === 'Math.random')![1].test(codeOnly('x = Math.random()'))).toBe(true);
  });

  it('package.json depends on nothing but @proxytable/shared', () => {
    const pkg = JSON.parse(readFileSync(join(SRC, '..', 'package.json'), 'utf8')) as Record<string, Record<string, string> | undefined>;
    expect(Object.keys(pkg.dependencies ?? {})).toStrictEqual(['@proxytable/shared']);
    expect(Object.keys(pkg.devDependencies ?? {})).toStrictEqual([]);
    expect(Object.keys(pkg.peerDependencies ?? {})).toStrictEqual([]);
  });

  it('the type check gives the sources no host types', () => {
    const tsconfig = JSON.parse(readFileSync(join(SRC, '..', 'tsconfig.json'), 'utf8')) as { compilerOptions: { types: string[]; lib: string[] } };
    expect(tsconfig.compilerOptions.types).toStrictEqual([]);
    expect(tsconfig.compilerOptions.lib).toStrictEqual(['ES2022']);
  });
});
