import { parseCardDatabase } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { cardsXml } from '../testing/fakeFs.js';
import { createInlineParser } from './workerParser.js';

describe('createInlineParser', () => {
  it('parses a file on the calling thread, reporting progress', async () => {
    const xml = cardsXml([{ name: 'A', sets: [['S', '1']] }, { name: 'B  ' }]);
    const file = new File([xml], 'x.xml');
    const seen: number[] = [];
    const parser = createInlineParser();
    const cards = await parser.parse(file, 'x.xml', (fraction) => seen.push(fraction));
    expect(cards).toEqual(parseCardDatabase(xml));
    expect(seen.at(-1)).toBe(1);
    parser.close();
  });
});
