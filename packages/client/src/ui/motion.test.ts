// The Animations setting: Full, Minimal or Off, as a class on <body>, remembered per browser, and
// Off by default on a device that asks for less motion.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPref } from '../prefs.js';
import { applyMotion, MOTION_PREF, motionLevel, setMotionLevel, watchMotion } from './motion.js';

function fakeBody() {
  const classes = new Set<string>();
  return {
    classes,
    classList: {
      toggle: (name: string, force?: boolean): boolean => {
        const on = force ?? !classes.has(name);
        if (on) classes.add(name);
        else classes.delete(name);
        return on;
      },
    },
  };
}
const reduced = (matches: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({ matches: matches && query === '(prefers-reduced-motion: reduce)' }));

afterEach(() => {
  setMotionLevel(null);
  vi.unstubAllGlobals();
});

describe('animation level', () => {
  it('is Full by default, and Off when the device asks for reduced motion', () => {
    expect(motionLevel()).toBe('full');
    reduced(false);
    expect(motionLevel()).toBe('full');
    reduced(true);
    expect(motionLevel()).toBe('off');
  });

  it('puts one class on <body> for each level: none of the others', () => {
    const body = fakeBody();
    applyMotion(body);
    expect([...body.classes]).toEqual(['pt-motion-full']);
    setMotionLevel('minimal');
    applyMotion(body);
    expect([...body.classes]).toEqual(['pt-motion-minimal']);
    setMotionLevel('off');
    applyMotion(body);
    expect([...body.classes]).toEqual(['pt-motion-off']);
  });

  it('is remembered per browser, and an explicit choice outranks the device', () => {
    reduced(true);
    setMotionLevel('full');
    expect(getPref(MOTION_PREF, '')).toBe('full');
    expect(motionLevel()).toBe('full');
    setMotionLevel(null);
    expect(getPref(MOTION_PREF, '')).toBe('');
    expect(motionLevel()).toBe('off');
  });

  it('ignores a stored value that is not a level', () => {
    setMotionLevel('sideways' as never);
    expect(motionLevel()).toBe('full');
  });

  it('follows the setting while watched, and stops when told', () => {
    const body = fakeBody();
    const stop = watchMotion(body);
    expect(body.classes.has('pt-motion-full')).toBe(true);
    setMotionLevel('off');
    expect(body.classes.has('pt-motion-off')).toBe(true);
    stop();
    setMotionLevel('minimal');
    expect(body.classes.has('pt-motion-off')).toBe(true);
  });
});
