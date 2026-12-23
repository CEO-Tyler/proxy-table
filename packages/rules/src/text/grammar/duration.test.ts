import { describe, expect, it } from 'vitest';
import type { Duration } from '../../ir.js';
import { parseWith } from '../testing.js';
import { DURATION_WORDS, duration } from './duration.js';

describe('duration (CR 611.2a)', () => {
  it.each<[string, Duration | null]>([
    ['until end of turn', 'untilEOT'], ['until the end of turn', 'untilEOT'], ['this turn', 'untilEOT'],
    ['until your next turn', 'untilYourNextTurn'], ['for as long as you control ~', 'whileYouControlSource'],
    ['for as long as ~ remains on the battlefield', 'whileSource'], ['until ~ leaves the battlefield', 'whileSource'], ['forever', null],
  ])('%s', (text, d) => expect(parseWith(duration, text)).toBe(d));

  it('the canonical words read back', () => {
    for (const [d, w] of Object.entries(DURATION_WORDS)) if (w !== '') expect(parseWith(duration, w)).toBe(d);
  });
});
