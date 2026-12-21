// The card size setting: one number for battlefield, hand and zoom, kept per browser.
import { afterEach, describe, expect, it } from 'vitest';
import { getPref, setPref } from '../prefs.js';
import { CARD_SIZE_PREF, MAX_CARD_SIZE, MIN_CARD_SIZE, applyCardSize, cardSize, clampCardSize, defaultCardSize, setCardSize, storedCardSize, watchCardSize } from './cardSize.js';

afterEach(() => setPref(CARD_SIZE_PREF, undefined));

/** Something with a style, as the page's root element has. */
function target() {
  const props = new Map<string, string>();
  return { props, style: { setProperty: (name: string, value: string) => void props.set(name, value), removeProperty: (name: string) => void props.delete(name) } };
}

describe('card size', () => {
  it('follows the height of the window until the player chooses', () => {
    expect(storedCardSize()).toBeNull();
    expect(defaultCardSize(768)).toBe(88);
    expect(defaultCardSize(1080)).toBe(124);
    expect(defaultCardSize(400)).toBe(76);
    expect(defaultCardSize(2160)).toBe(132);
    expect(cardSize(768)).toBe(88);
  });

  it('remembers what the player chose, within limits', () => {
    setCardSize(100);
    expect(getPref<number>(CARD_SIZE_PREF, 0)).toBe(100);
    expect(storedCardSize()).toBe(100);
    expect(cardSize(768)).toBe(100);
    setCardSize(5);
    expect(storedCardSize()).toBe(MIN_CARD_SIZE);
    setCardSize(9000);
    expect(storedCardSize()).toBe(MAX_CARD_SIZE);
    expect(clampCardSize(99.6)).toBe(100);
    setCardSize(null);
    expect(storedCardSize()).toBeNull();
  });

  it('ignores a stored value that is not a number', () => {
    setPref(CARD_SIZE_PREF, 'huge');
    expect(storedCardSize()).toBeNull();
    expect(cardSize(768)).toBe(88);
  });

  it('writes the one variable the battlefield, the hand and the zoom are all sized from', () => {
    const page = target();
    setCardSize(112);
    applyCardSize(page);
    expect([...page.props]).toEqual([['--pt-card-w', '112px']]);
    setCardSize(null);
    applyCardSize(page);
    expect(page.props.size).toBe(0);
  });

  it('keeps the page in step while it is watched, and stops when told', () => {
    const page = target();
    const stop = watchCardSize(page);
    expect(page.props.has('--pt-card-w')).toBe(false);
    setCardSize(70);
    expect(page.props.get('--pt-card-w')).toBe('70px');
    setCardSize(null);
    expect(page.props.has('--pt-card-w')).toBe(false);
    stop();
    setCardSize(90);
    expect(page.props.has('--pt-card-w')).toBe(false);
  });

  it('does nothing where there is no page', () => {
    expect(() => applyCardSize(null)).not.toThrow();
    expect(() => applyCardSize({ style: {} })).not.toThrow();
  });
});
