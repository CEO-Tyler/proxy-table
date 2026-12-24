import { beforeEach, describe, expect, it } from 'vitest';
import { RARITIES, THEMES } from '../../set/spec.js';
import { CATEGORIES, ITEMS } from '../catalog.js';
import { grant, owns, resetWallet } from '../wallet.js';
import { DROPS, openChest, poolOf, roll } from './loot.js';
import { CHESTS } from './types.js';

beforeEach(() => resetWallet());

/** Repeatable numbers in [0, 1). */
const seeded = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe('drop rates', () => {
  it('cover the six rarities, fall strictly and add to 100', () => {
    expect(DROPS.map((d) => d.rarity)).toEqual([...RARITIES]);
    expect(DROPS.reduce((sum, d) => sum + d.chance, 0)).toBe(100);
    for (let i = 1; i < DROPS.length; i++) expect(DROPS[i]!.chance).toBeLessThan(DROPS[i - 1]!.chance);
  });
});

describe('chest contents', () => {
  it('is one chest a theme and one for everything', () => {
    expect(CHESTS.map((c) => c.theme).sort()).toEqual([...THEMES.map((t) => t.id), 'universal'].sort());
  });

  it('has something for every chest at every rarity', () => {
    for (const chest of CHESTS) for (const rarity of RARITIES) expect(poolOf(chest.theme, rarity).length, `${chest.id} ${rarity}`).toBeGreaterThan(0);
  });

  it('gives only its theme, from all the categories', () => {
    const random = seeded();
    const seen = new Set<string>();
    for (const chest of CHESTS) {
      for (let n = 0; n < 200; n++) {
        const item = roll(chest, random);
        seen.add(item.category);
        if (chest.theme !== 'universal') expect(item.flavour).toBe(chest.theme);
      }
    }
    expect(seen.size).toBe(CATEGORIES.length);
  });

  it('copes with the ends of the random range', () => {
    for (const chest of CHESTS) {
      expect(roll(chest, () => 0).rarity).toBe('common');
      expect(roll(chest, () => 0.9999999).rarity).toBe('super-epic-legendary');
    }
  });
});

describe('opening', () => {
  const chest = CHESTS.find((c) => c.theme === 'magic')!;

  it('grants what it rolls', () => {
    const pull = openChest(chest, seeded());
    expect(pull.duplicate).toBe(false);
    expect(owns(pull.item.id)).toBe(true);
  });

  it('gives an unowned item while the category has one, then a duplicate', () => {
    const top = () => 0.9999999;
    const first = roll(chest, top);
    const items = poolOf(chest.theme, first.rarity).filter((i) => i.category === first.category);
    for (const item of items.slice(0, -1)) grant(item.id);
    const last = openChest(chest, top);
    expect(last).toEqual({ item: items[items.length - 1], duplicate: false });
    expect(openChest(chest, top).duplicate).toBe(true);
  });

  it('keeps within the catalog', () => {
    expect(ITEMS).toContain(openChest(chest, seeded(7)).item);
  });
});
