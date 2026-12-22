import { describe, expect, it } from 'vitest';
import { compileText } from '../compile.js';
import { withoutSpans } from '../testing.js';
import { COMPILED_TEMPLATES, TEMPLATES } from './table.js';

describe('the template table (fixed idioms)', () => {
  const examples = TEMPLATES.flatMap((t) => t.examples.map(([text, ir]) => [t.id + ': ' + text, text, ir] as const));
  it.each(examples)('%s', (_n, text, ir) => {
    const got = compileText(text, { isSpell: false });
    expect(withoutSpans(got)).toStrictEqual([{ ...ir, conf: 'understood' }]);
  });

  it('has unique ids, at least one example each, and every pattern compiles', () => {
    const ids = TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const t of TEMPLATES) expect(t.examples.length).toBeGreaterThan(0);
    expect(COMPILED_TEMPLATES.length).toBe(TEMPLATES.length);
  });
});
