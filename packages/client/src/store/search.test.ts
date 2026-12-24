import { describe, expect, it } from 'vitest';
import { CATEGORIES, ITEMS } from './catalog.js';
import { DROPS } from './chests/loot.js';
import { STORE_TIERS } from './rarities.js';
import { matches } from './search.js';

describe('store search', () => {
  it('finds by name, theme and rarity, needing every word', () => {
    const item = ITEMS.find((i) => i.name === 'Studio Texas')!;
    expect(matches(item, 'texas')).toBe(true);
    expect(matches(item, 'STUDIO america')).toBe(true);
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

  it('has items of exactly the six rarities, the drop rates adding to a hundred', () => {
    expect(STORE_TIERS).toHaveLength(6);
    expect(DROPS.reduce((sum, d) => sum + d.chance, 0)).toBe(100);
    for (const t of STORE_TIERS) expect(ITEMS.some((i) => i.rarity === t.id), t.id).toBe(true);
    const known = new Set<string>(STORE_TIERS.map((t) => t.id));
    expect(ITEMS.filter((i) => !known.has(i.rarity))).toEqual([]);
  });
});
