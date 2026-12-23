// "Storm" as a keyword line (CR 702.40): no parameter. Cascade is a plain keyword already
// (vocab.ts). Kept apart from copies.ts, which reads effects and so cannot be loaded by keyword.ts.
import type { P } from './kit.js';
import { map, word } from './kit.js';
import type { KeywordRead } from './keyword.js';

export const copyKeywordReads: P<KeywordRead>[] = [
  map(word('storm'), () => ({ kw: 'storm' as const })),
];
