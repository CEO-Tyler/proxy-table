// Opt-in: the compiler over the player's own Cockatrice folder, when COCKATRICE_DIR points at one
// (as packages/shared's real-data tests do). Reads every custom set there, and an evenly spread
// sample of cards.xml when present, without naming any. It fails only if the compiler throws or
// reports a compiler error; it prints the coverage report for whoever runs it (vitest shows it with
// --silent=false).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Card } from '@proxytable/shared';
import { parseCardDatabase } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { coverage, formatCoverage } from './coverage.js';

const DIR = process.env.COCKATRICE_DIR;
const SAMPLE = 300;

describe.skipIf(!DIR)('the text compiler over real Cockatrice data (COCKATRICE_DIR)', () => {
  it('compiles every custom set without an error and reports coverage', (ctx) => {
    const folder = join(DIR ?? '', 'customsets');
    const files = existsSync(folder) ? readdirSync(folder).filter((f) => f.toLowerCase().endsWith('.xml')).sort() : [];
    if (files.length === 0) return ctx.skip();
    const cards = files.flatMap((file, k) => parseCardDatabase(readFileSync(join(folder, file), 'utf8')).map((card) => ({ set: 'set ' + (k + 1), card })));
    const report = coverage(cards, null, { top: 30 });
    console.log(formatCoverage(report));
    expect(report.errors).toBe(0);
  });

  it('compiles an evenly spread sample of cards.xml without an error', (ctx) => {
    const path = join(DIR ?? '', 'cards.xml');
    if (!existsSync(path)) return ctx.skip();
    const all: Card[] = parseCardDatabase(readFileSync(path, 'utf8')).filter((c) => !c.isToken);
    const step = Math.max(1, Math.floor(all.length / SAMPLE));
    const sample = all.filter((_c, i) => i % step === 0).slice(0, SAMPLE).map((card) => ({ set: 'cards.xml sample', card }));
    const report = coverage(sample, null, { top: 30 });
    console.log(formatCoverage(report));
    expect(report.errors).toBe(0);
  }, 120_000);
});
