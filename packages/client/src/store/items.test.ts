import { describe, expect, it } from 'vitest';
import { ITEM_ENTRIES } from '@proxytable/shared';
import { ITEMS } from './catalog.js';

describe('the server’s list of items', () => {
  // If this fails, run `node scripts/build-items.mjs`.
  it('matches the store’s catalogue', () => {
    const facts = (list: readonly { id: string; category: string; rarity: string; flavour?: string }[]) =>
      list.map((i) => `${i.id}|${i.category}|${i.rarity}|${i.flavour ?? ''}`).sort();
    expect(facts(ITEM_ENTRIES)).toEqual(facts(ITEMS));
  });
});
