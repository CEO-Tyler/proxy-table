import { afterEach, describe, expect, it, vi } from 'vitest';
import { onPref, setPref } from '../../prefs.js';
import { computeLayout, fitCardWidth, fitColumns, HAND_SCALE, LAYOUT_PREF, loadPrefs, MIN, moveBoundary, parsePrefs, savePrefs, type Room } from './sizes.js';

const big: Room = { width: 2560, height: 1440, cardW: 132, rows: 1 };
const small: Room = { width: 1024, height: 640, cardW: 76, rows: 1 };

afterEach(() => {
  setPref(LAYOUT_PREF, undefined);
  vi.unstubAllGlobals();
});

describe('computeLayout', () => {
  it('gives the rail, the opponents and the hand strip their default sizes', () => {
    const l = computeLayout({}, { width: 1920, height: 1080, cardW: 124, rows: 1 });
    expect(l.side).toBe(340);
    expect(l.opp).toBe(Math.round(1080 * 0.33));
    // A hand card (1.12 of a battlefield card, 5:7) plus the hand's bar and padding.
    expect(l.strip).toBe(Math.round(124 * HAND_SCALE * 1.4) + 46);
    expect(computeLayout({}, { width: 1366, height: 768, cardW: 88, rows: 1 }).side).toBe(300);
  });

  it('gives two rows of opponents more of the height than one', () => {
    const one = computeLayout({}, { width: 1920, height: 1080, cardW: 124, rows: 1 });
    const two = computeLayout({}, { width: 1920, height: 1080, cardW: 124, rows: 2 });
    expect(two.opp).toBeGreaterThan(one.opp);
    expect(1080 - two.opp - two.strip).toBeGreaterThanOrEqual(MIN.battlefield);
  });

  it('brings sizes stored on a big screen into a small one, and keeps every part on it', () => {
    const stored = { side: 700, opp: 700 };
    const l = computeLayout(stored, small);
    expect(l.side).toBe(1024 - MIN.main);
    const battlefield = small.height - l.opp - l.strip;
    expect(l.opp).toBeGreaterThanOrEqual(MIN.opp);
    expect(l.strip).toBeGreaterThanOrEqual(MIN.strip);
    expect(battlefield).toBeGreaterThanOrEqual(MIN.battlefield);
    // The stored sizes are untouched, so the big screen gets them back (the rail up to its widest).
    expect(computeLayout(stored, big)).toMatchObject({ side: 560, opp: 700 });
  });

  it('shrinks the rows together when the window is shorter than all the minimums', () => {
    const l = computeLayout({ opp: 900 }, { width: 500, height: 240, cardW: 160, rows: 1 });
    expect(l.opp + l.strip).toBeLessThanOrEqual(240);
    expect(Math.min(l.opp, l.strip)).toBeGreaterThan(0);
    expect(l.side).toBeLessThanOrEqual(200);
  });

  it('lets the row boundary take from the battlefield only, never from the hand strip', () => {
    const l = computeLayout({}, small);
    const bf = small.height - l.strip - l.ranges.opp.max;
    expect(bf).toBe(MIN.battlefield);
    expect(computeLayout({ opp: l.ranges.opp.max }, small).strip).toBe(l.strip);
  });

  it('sizes cards and the hand strip from the card size setting, opponents smaller than the viewer', () => {
    const large = computeLayout({}, { ...big, cardW: 132 });
    const little = computeLayout({}, { ...big, cardW: 60 });
    expect(large.ownCard).toBe(132);
    expect(little.ownCard).toBe(60);
    expect(large.strip).toBeGreaterThan(little.strip);
    for (const l of [large, little, computeLayout({}, small)]) {
      expect(l.oppCard).toBeLessThan(l.ownCard);
      expect(l.oppCard).toBeGreaterThanOrEqual(40);
    }
    // A tall card in a short window: the strip never takes more than about a third of it.
    expect(computeLayout({}, { ...small, cardW: 160 }).strip).toBeLessThanOrEqual(Math.ceil(640 * 0.34));
  });
});

describe('fitCardWidth', () => {
  const box = { width: 600, height: 300 };

  it('keeps the chosen size while the lanes fit', () => {
    expect(fitCardWidth([{ span: 4, units: 4 }], box, 90, 46)).toBe(90);
    expect(fitCardWidth([], box, 90, 46)).toBe(90);
    expect(fitCardWidth([{ span: 0, units: 0 }], box, 90, 46)).toBe(90);
  });

  it('shrinks the cards until three lanes fit the height', () => {
    const lanes = [{ span: 3, units: 3 }, { span: 2, units: 2 }, { span: 5, units: 5 }];
    const width = fitCardWidth(lanes, box, 90, 46);
    expect(width).toBeLessThan(90);
    expect(3 * (width * 1.4 + 6) - 6).toBeLessThanOrEqual(300);
    // Two pixels wider would not have fitted.
    expect(3 * ((width + 2) * 1.4 + 6) - 6).toBeGreaterThan(300);
  });

  it('counts the rows a crowded lane wraps onto', () => {
    const crowded = fitCardWidth([{ span: 30, units: 30 }], box, 90, 30);
    const sparse = fitCardWidth([{ span: 6, units: 6 }], box, 90, 30);
    expect(crowded).toBeLessThan(sparse);
    const rows = Math.ceil((30 * crowded * 1.08 + 30 * 6) / 600);
    expect(rows * (crowded * 1.4 + 6) - 6).toBeLessThanOrEqual(300);
  });

  it('stops at the smallest size when nothing fits (the battlefield then scrolls)', () => {
    expect(fitCardWidth([{ span: 300, units: 300 }], box, 90, 46)).toBe(46);
    expect(fitCardWidth([{ span: 300, units: 300 }], box, 40, 46)).toBe(40);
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
    // Sizes an older version stored for panels that no longer have a border to drag are left behind.
    expect(parsePrefs({ opp: 250, strip: 212, details: 476 })).toEqual({ opp: 250 });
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
