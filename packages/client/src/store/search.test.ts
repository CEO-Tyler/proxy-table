import { describe, expect, it } from 'vitest';
import { TIERS } from '../cosmetics/rarity.js';
import { CATEGORIES, ITEMS } from './catalog.js';
import { matches } from './search.js';

describe('store search', () => {
  it('finds by name, theme and rarity, needing every word', () => {
    const item = ITEMS.find((i) => i.name === 'Texas Flag')!;
    expect(matches(item, 'texas')).toBe(true);
    expect(matches(item, 'FLAG america')).toBe(true);
    expect(matches(item, 'texas skyrim')).toBe(false);
    expect(matches(item, '   ')).toBe(true);
  });

  it('has something of each new theme in every category', () => {
    for (const c of CATEGORIES) {
      for (const theme of ['Magic', 'Elder Scrolls', 'Basketball', 'America']) {
        expect(ITEMS.some((i) => i.category === c.id && matches(i, theme)), `${c.id} ${theme}`).toBe(true);
      }
    }
  });

  it('has items of all nine tiers, the drop rates adding to a hundred', () => {
    expect(TIERS).toHaveLength(9);
    expect(TIERS.reduce((sum, t) => sum + t.drop, 0)).toBe(100);
    for (const t of TIERS) expect(ITEMS.some((i) => i.rarity === t.id), t.id).toBe(true);
  });
});
