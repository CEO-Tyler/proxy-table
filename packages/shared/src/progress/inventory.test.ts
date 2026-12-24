import { describe, expect, it } from 'vitest';
import { ITEM_ENTRIES } from './catalog.js';
import { buyItem, copiesOf, freshProfile, grantItem, lookOf, normalizeProfile, setSlot, toggleItem, usersOf, wear } from './profile.js';

const of = (category: string, rarity?: string) => ITEM_ENTRIES.filter((i) => i.category === category && (!rarity || i.rarity === rarity)).map((i) => i.id);
const [border, border2] = of('border', 'common') as [string, string];
const emotes = of('emote');

describe('copies', () => {
  it('counts one for an owned card item and adds one for a repeat', () => {
    const p = freshProfile();
    expect(copiesOf(p, border)).toBe(0);
    expect(grantItem(p, border)).toBe(true);
    expect(grantItem(p, border)).toBe(true);
    expect(copiesOf(p, border)).toBe(2);
  });

  it('sells another copy of a card item, but not of an emote', () => {
    const p = freshProfile();
    p.rolls = 100_000;
    expect(buyItem(p, border)).toBe('bought');
    expect(buyItem(p, border)).toBe('bought');
    expect(copiesOf(p, border)).toBe(2);
    expect(grantItem(p, emotes[0]!)).toBe(true);
    expect(buyItem(p, emotes[0]!)).toBe('owned');
  });

  it('gives nothing for a repeat of anything else', () => {
    const p = freshProfile();
    grantItem(p, emotes[0]!);
    expect(grantItem(p, emotes[0]!)).toBe(false);
  });
});

describe('wearing', () => {
  it('puts one copy on one card, and moves it only when told from where', () => {
    const p = freshProfile();
    grantItem(p, border);
    expect(wear(p, 'Aaa', 'border', border)).toEqual({ ok: true });
    expect(wear(p, 'Bbb', 'border', border)).toEqual({ ok: false, on: ['Aaa'] });
    expect(wear(p, 'Bbb', 'border', border, 'Aaa')).toEqual({ ok: true });
    expect(usersOf(p, border)).toEqual(['Bbb']);
    expect(lookOf(p, 'Aaa')).toBeUndefined();
  });

  it('uses a second copy without asking, and takes off', () => {
    const p = freshProfile();
    grantItem(p, border);
    grantItem(p, border);
    wear(p, 'Aaa', 'border', border);
    expect(wear(p, 'Bbb', 'border', border)).toEqual({ ok: true });
    wear(p, 'Aaa', 'border', null);
    expect(usersOf(p, border)).toEqual(['Bbb']);
  });

  it('refuses what is not owned or is the wrong kind', () => {
    const p = freshProfile();
    grantItem(p, border);
    expect(wear(p, 'Aaa', 'border', border2).ok).toBe(false);
    expect(wear(p, 'Aaa', 'aura', border).ok).toBe(false);
    expect(toggleItem(p, border)).toBe(false);
  });

  it('treats a card called constructor like any other', () => {
    const p = freshProfile();
    expect(lookOf(p, 'constructor')).toBeUndefined();
    grantItem(p, border);
    wear(p, 'constructor', 'border', border);
    expect(lookOf(normalizeProfile(JSON.parse(JSON.stringify(p))), 'constructor')).toEqual({ border });
  });
});

describe('the wheels', () => {
  it('places, moves and empties slots, keeping the positions', () => {
    const p = freshProfile();
    emotes.slice(0, 2).forEach((id) => grantItem(p, id));
    expect(setSlot(p, 'emote', 5, emotes[0]!)).toBe(true);
    expect(p.equipped.emote![5]).toBe(emotes[0]);
    setSlot(p, 'emote', 1, emotes[0]!);
    expect(p.equipped.emote![5]).toBe('');
    expect(p.equipped.emote![1]).toBe(emotes[0]);
    setSlot(p, 'emote', 1, null);
    expect(p.equipped.emote![1]).toBe('');
    expect(setSlot(p, 'emote', 6, emotes[0]!)).toBe(false);
    expect(setSlot(p, 'emote', 0, emotes[5]!)).toBe(false);
  });

  it('fills the first empty slot on equip, and holds six', () => {
    const p = freshProfile();
    emotes.slice(0, 8).forEach((id) => grantItem(p, id));
    emotes.slice(0, 2).forEach((id) => toggleItem(p, id));
    toggleItem(p, p.equipped.emote![0]!);
    toggleItem(p, emotes[2]!);
    expect(p.equipped.emote![0]).toBe(emotes[2]);
    emotes.slice(3, 8).forEach((id) => toggleItem(p, id));
    expect(p.equipped.emote).toHaveLength(6);
  });
});

describe('loading', () => {
  it('reads an old profile: one copy of each, nothing worn, the newest six emotes', () => {
    const eight = emotes.slice(0, 8);
    const p = normalizeProfile({ level: 3, rolls: 5, owned: [border, ...eight], equipped: { emote: eight, border: [border] } });
    expect(copiesOf(p, border)).toBe(1);
    expect(p.worn).toEqual({});
    expect(p.equipped.emote).toEqual(eight.slice(2));
    expect(p.equipped.border).toBeUndefined();
  });

  it('drops wearing beyond the copies owned, and junk', () => {
    const p = normalizeProfile({
      owned: [border],
      copies: { [border]: 1, [border2]: 4, nothing: 2 },
      worn: { A: { border }, B: { border }, C: { border }, D: { aura: border }, E: 7 },
      keys: { emote: { open: 'xx', slots: ['q', 5] } },
    });
    expect(p.copies).toEqual({ [border]: 1 });
    expect(Object.keys(p.worn)).toEqual(['A', 'B']);
    expect(p.keys.emote).toEqual({ open: 'v', slots: ['q', '', '', '', '', ''] });
    expect(p.keys.sound.open).toBe('c');
  });
});
