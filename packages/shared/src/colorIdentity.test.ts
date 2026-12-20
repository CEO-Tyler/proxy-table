import { describe, expect, it } from 'vitest';
import { colorIdentityOf } from './colorIdentity.js';
import { parseManaSource } from './manaSources.js';
import type { Card } from './types.js';

const card = (over: Partial<Card>): Card => ({
  name: 'X', text: '', typeLine: 'Artifact', mainType: 'Artifact', manaCost: '', cmc: 0, colors: [], colorIdentity: [],
  layout: 'normal', side: 'front', isToken: false, related: [], printings: [], ...over,
});
const tower = card({ name: 'Command Tower', typeLine: 'Land', text: "{T}: Add one mana of any color in your commander's color identity." });

describe('commander color identity', () => {
  it('reads identity from the field, cost, colors and text, but not reminder text', () => {
    expect(colorIdentityOf(card({ manaCost: '2G', text: '{R}: Haste. ({U} is reminder.)' }))).toEqual(['R', 'G']);
    expect(colorIdentityOf(card({ colorIdentity: ['U', 'W'] }))).toEqual(['W', 'U']);
  });
  it('makes a commander source produce exactly those colors', () => {
    expect(parseManaSource(tower, ['U', 'R'])).toEqual({ kind: 'known', choices: [['U'], ['R']] });
  });
  it('stays unknown without a commander and makes nothing for a colorless one', () => {
    expect(parseManaSource(tower)).toEqual({ kind: 'unknown' });
    expect(parseManaSource(tower, [])).toEqual({ kind: 'none' });
  });
  it('keeps the base mana when a condition only upgrades it, and reads a curly apostrophe', () => {
    const upgraded = card({ typeLine: 'Land', text: '{T}: Add one mana of any color in your commander’s color identity. If you control a Command Mine, add two mana of any color in your commander’s color identity instead.' });
    expect(parseManaSource(upgraded, ['B'])).toEqual({ kind: 'known', choices: [['B']] });
  });
});
