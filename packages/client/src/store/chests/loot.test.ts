import { beforeEach, describe, expect, it } from 'vitest';
import { tierOf } from '../../cosmetics/rarity.js';
import { CATEGORIES, ITEMS } from '../catalog.js';
import { grant, owns, resetWallet } from '../wallet.js';
import { odds, openChest, poolOf, roll } from './loot.js';
import { CHESTS, CHEST_THEMES, CHEST_TIERS } from './types.js';

beforeEach(() => resetWallet());

/** Chests with nothing in them; there should be none. */
const EMPTY: string[] = [];
const stocked = CHESTS.filter((c) => !EMPTY.includes(`${c.theme} ${c.tier}`));

/** Repeatable numbers in [0, 1). */
const seeded = (seed = 1) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe('chest odds', () => {
  it('start at the chest tier, fall strictly going up and add to 100', () => {
    CHEST_TIERS.forEach((tier, floor) => {
      const table = odds(tier.id);
      expect(table.map((o) => o.rarity)).toEqual(CHEST_TIERS.slice(floor).map((t) => t.id));
      expect(table.reduce((sum, o) => sum + o.chance, 0)).toBeCloseTo(100);
      for (let i = 1; i < table.length; i++) expect(table[i]!.chance).toBeLessThan(table[i - 1]!.chance);
    });
    expect(odds('super-epic-legendary')).toEqual([{ rarity: 'super-epic-legendary', chance: 100 }]);
  });
});

describe('chest contents', () => {
  it('holds nothing at or below uncommon', () => {
    for (const theme of CHEST_THEMES) {
      for (const rarity of ['generic', 'common', 'uncommon'] as const) expect(poolOf(theme.id, rarity)).toEqual([]);
    }
  });

  it('has something for every theme at every chest tier, with no holes', () => {
    const empty = CHESTS.filter((c) => !poolOf(c.theme, c.tier).length).map((c) => `${c.theme} ${c.tier}`);
    expect(empty).toEqual(EMPTY);
  });

  it('gives only its theme, its tier or better, from all the categories', () => {
    const random = seeded();
    const seen = new Set<string>();
    for (const chest of stocked) {
      for (let n = 0; n < 100; n++) {
        const item = roll(chest, random);
        seen.add(item.category);
        expect(tierOf(item.rarity)).toBeGreaterThanOrEqual(tierOf(chest.tier));
        if (chest.theme !== 'universal') expect(item.flavour ?? 'original').toBe(chest.theme);
      }
    }
    expect(seen.size).toBe(CATEGORIES.length);
  });

  it('copes with the ends of the random range', () => {
    for (const chest of stocked) {
      expect(roll(chest, () => 0).rarity).toBe(chest.tier);
      const top = [...CHEST_TIERS].reverse().find((t) => poolOf(chest.theme, t.id).length)!;
      expect(roll(chest, () => 0.9999999).rarity).toBe(top.id);
    }
  });
});

describe('opening', () => {
  const chest = CHESTS.find((c) => c.theme === 'magic' && c.tier === 'super-epic-legendary')!;

  it('grants what it rolls', () => {
    const pull = openChest(chest, seeded());
    expect(pull.duplicate).toBe(false);
    expect(owns(pull.item.id)).toBe(true);
  });

  it('gives an unowned item while the category has one, then another copy of a card item', () => {
    const first = roll(chest, () => 0);
    const items = poolOf(chest.theme, chest.tier).filter((i) => i.category === first.category);
    for (const item of items.slice(0, -1)) grant(item.id);
    const last = openChest(chest, () => 0);
    expect(last).toEqual({ item: items[items.length - 1], duplicate: false });
    // At this draw the category is borders, where a repeat counts.
    expect(openChest(chest, () => 0).duplicate).toBe(false);
  });

  it('keeps within the catalog', () => {
    expect(ITEMS).toContain(openChest(chest, seeded(7)).item);
  });
});
