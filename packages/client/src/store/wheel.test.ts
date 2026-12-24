import { describe, expect, it } from 'vitest';
import { freshProfile } from '@proxytable/shared';
import { usableKey, wheelAction } from './wheel.js';

describe('wheel keys', () => {
  it('opens a wheel with its key and fires a slot with that slot’s key', () => {
    const p = freshProfile();
    p.keys.emote.slots[1] = 'q';
    p.equipped.emote = ['', 'emote-magic-2-0'];
    expect(wheelAction(p, { key: 'v' })).toEqual({ open: 'emote' });
    expect(wheelAction(p, { key: 'C' })).toEqual({ open: 'sound' });
    expect(wheelAction(p, { key: 'q' })).toEqual({ use: p.equipped.emote![1] });
    expect(wheelAction(p, { key: 'x' })).toBeNull();
  });

  it('does nothing while typing, with a modifier, or on an empty slot', () => {
    const p = freshProfile();
    p.keys.emote.slots[5] = 'q';
    expect(wheelAction(p, { key: 'q' })).toBeNull();
    expect(wheelAction(p, { key: 'v', target: { tagName: 'INPUT' } })).toBeNull();
    expect(wheelAction(p, { key: 'v', ctrlKey: true })).toBeNull();
    expect(wheelAction(p, { key: 'v', repeat: true })).toBeNull();
  });

  it('refuses a key the game or another slot has', () => {
    const { keys } = freshProfile();
    keys.sound.slots[0] = 'q';
    for (const key of ['e', '1', ' ', '?', 'v', 'q', 'Enter']) expect(usableKey(keys, 'emote', 0, key)).toBeTruthy();
    expect(usableKey(keys, 'emote', 0, 'g')).toBeNull();
    expect(usableKey(keys, 'sound', 0, 'q')).toBeNull();
    expect(usableKey(keys, 'emote', 'open', 'v')).toBeNull();
  });
});
