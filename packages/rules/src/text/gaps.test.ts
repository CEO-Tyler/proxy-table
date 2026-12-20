import { describe, expect, it } from 'vitest';
import { compileText } from './compile.js';
import { IR_GAPS } from './gaps.js';

describe('IR_GAPS', () => {
  it('has unique ids', () => {
    const ids = IR_GAPS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  // Each example shows a real gap: the compiler never claims to understand it.
  it.each(IR_GAPS.map((g) => [g.id, g] as const))('%s degrades cleanly', (_id, g) => {
    const got = compileText(g.example, { isSpell: g.spell ?? false });
    expect(got.length).toBeGreaterThan(0);
    expect(got.some((a) => a.conf !== 'understood')).toBe(true);
  });
});
