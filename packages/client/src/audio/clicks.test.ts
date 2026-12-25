import { describe, expect, it } from 'vitest';
import { setPref } from '../prefs.js';
import { buttonGain, pressSound } from './clicks.js';

const target = (...matches: string[]) => ({ closest: (selector: string) => (matches.some((m) => selector.split(', ').includes(m)) ? {} : null) });
const sounds = (t: unknown): number => {
  let n = 0;
  pressSound(t, () => n++);
  return n;
};

describe('the button thud', () => {
  it('sounds for a press on a button or anything inside one, and nowhere else', () => {
    expect(sounds(target('button'))).toBe(1);
    expect(sounds(target('summary'))).toBe(1);
    expect(sounds(target('div'))).toBe(0);
    expect(sounds(null)).toBe(0);
  });

  it('stays out of the way of buttons that play a sound to be heard', () => {
    expect(sounds(target('button', '.audio-slot'))).toBe(0);
  });
});

describe('muting the thud', () => {
  it('is on to begin with, and silent once muted', () => {
    expect(buttonGain()).toBeGreaterThan(0);
    setPref('audio.buttons', { muted: true });
    expect(buttonGain()).toBe(0);
    setPref('audio.buttons', undefined);
  });
});
