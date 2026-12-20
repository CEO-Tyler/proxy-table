import { afterEach, describe, expect, it, vi } from 'vitest';
import { onPref, setPref } from '../../prefs.js';
import { computeLayout, fitColumns, LAYOUT_PREF, loadPrefs, MIN, moveBoundary, parsePrefs, savePrefs, type Room } from './sizes.js';

const big: Room = { width: 2560, height: 1440, turnBar: 40, brand: 28 };
const small: Room = { width: 1024, height: 640, turnBar: 70, brand: 28 };

afterEach(() => {
  setPref(LAYOUT_PREF, undefined);
  vi.unstubAllGlobals();
});

describe('computeLayout', () => {
  it('matches the unresized table by default', () => {
    const l = computeLayout({}, { width: 1920, height: 1080, turnBar: 40, brand: 28 });
    expect(l.side).toBe(320);
    expect(l.opp).toBe(Math.round(1040 / 3));
    expect(l.strip).toBe(212);
    expect(l.details).toBe(476);
  });

  it('brings sizes stored on a big screen into a small one, and keeps every part on it', () => {
    const stored = { side: 700, opp: 700, strip: 500, details: 1000 };
    const l = computeLayout(stored, small);
    expect(l.side).toBe(1024 - MIN.main);
    const battlefield = small.height - small.turnBar - l.opp - l.strip;
    expect(l.opp).toBeGreaterThanOrEqual(MIN.opp);
    expect(l.strip).toBeGreaterThanOrEqual(MIN.strip);
    expect(battlefield).toBeGreaterThanOrEqual(MIN.battlefield);
    expect(l.details).toBeLessThanOrEqual(small.height - small.brand - 130);
    expect(l.art).toBeLessThan(l.details);
    // The stored sizes are untouched, so the big screen gets them back.
    expect(computeLayout(stored, big)).toMatchObject({ side: 700, opp: 700, strip: 500 });
  });

  it('shrinks the rows together when the window is shorter than all the minimums', () => {
    const l = computeLayout({ opp: 900, strip: 900 }, { width: 500, height: 300, turnBar: 60, brand: 28 });
    expect(l.opp + l.strip).toBeLessThanOrEqual(240);
    expect(Math.min(l.opp, l.strip)).toBeGreaterThan(0);
    expect(l.side).toBeLessThanOrEqual(200);
  });

  it('lets one row boundary take from the battlefield only', () => {
    const l = computeLayout({}, small);
    const bf = small.height - small.turnBar - l.strip - l.ranges.opp.max;
    expect(bf).toBe(MIN.battlefield);
    expect(computeLayout({ opp: l.ranges.opp.max }, small).strip).toBe(l.strip);
  });

  it('scales cards with the space, within limits', () => {
    const roomy = computeLayout({ opp: 200, strip: 180 }, big);
    const tight = computeLayout({ opp: 600, strip: 500 }, big);
    expect(roomy.ownCard).toBeGreaterThan(tight.ownCard);
    expect(tight.oppCard).toBeGreaterThan(roomy.oppCard);
    for (const l of [roomy, tight, computeLayout({}, small)]) {
      expect(l.ownCard).toBeGreaterThanOrEqual(64);
      expect(l.oppCard).toBeGreaterThanOrEqual(44);
    }
  });
});

describe('opponent columns', () => {
  it('shares the space by weight and protects the minimum', () => {
    expect(fitColumns([1, 1], 1000)).toEqual([500, 500]);
    expect(fitColumns([9, 1], 1000)).toEqual([1000 - MIN.column, MIN.column]);
    expect(fitColumns([9, 1, 1], 300)).toEqual([100, 100, 100]);
  });

  it('moves one boundary and leaves the other columns', () => {
    expect(moveBoundary([300, 300, 300], 0, 50)).toEqual([350, 250, 300]);
    expect(moveBoundary([300, 300, 300], 1, 900)).toEqual([300, 600 - MIN.column, MIN.column]);
    expect(moveBoundary([300, 300], 0, -Infinity)).toEqual([MIN.column, 600 - MIN.column]);
  });
});

describe('stored layout', () => {
  it('drops anything that is not a size', () => {
    expect(parsePrefs({ side: 400, opp: -1, strip: 'tall', details: Infinity, cols: { 2: [1, 2], 3: [1, 2], x: 'no' } })).toEqual({ side: 400, cols: { 2: [1, 2] } });
    expect(parsePrefs(null)).toEqual({});
  });

  it('saves and loads, and an empty layout removes the preference', () => {
    const items = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => items.set(k, v),
      removeItem: (k: string) => items.delete(k),
    });
    const heard = vi.fn();
    const stop = onPref(LAYOUT_PREF, heard);
    savePrefs({ side: 444, cols: { 2: [300, 500] } });
    expect(loadPrefs()).toEqual({ side: 444, cols: { 2: [300, 500] } });
    savePrefs({});
    expect(items.size).toBe(0);
    expect(loadPrefs()).toEqual({});
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
  });
});
