import { describe, expect, it } from 'vitest';
import { asElement, FakeElement } from '../testing/fakeDom.js';
import { setPref } from '../prefs.js';
import { canMagnify, hoverZoomPref, placePreview } from './hoverZoom.js';

function card(classes: string, art = 'card-art'): HTMLElement {
  const el = new FakeElement('div');
  el.className = `card ${classes}`;
  const child = new FakeElement('div');
  child.className = art;
  el.append(child);
  return asElement(el);
}

describe('canMagnify', () => {
  it('allows face-up cards and the viewer own cards, never another player hidden card', () => {
    expect(canMagnify(card(''))).toBe(true);
    expect(canMagnify(card('facedown mine', 'card-back'))).toBe(true);
    expect(canMagnify(card('facedown', 'card-back'))).toBe(false);
    expect(canMagnify(card('', 'card-back'))).toBe(false);
  });
});

describe('placePreview', () => {
  const window = { width: 1000, height: 600 };
  const upright = { width: 100, height: 140, tapped: false };

  it('stays centred on a card away from the edges', () => {
    expect(placePreview({ x: 500, y: 300 }, upright, 1.2, window)).toEqual({ left: 450, top: 230 });
  });

  it('keeps the enlarged card inside the window, turned when tapped', () => {
    const at = placePreview({ x: 10, y: 595 }, upright, 1.2, window);
    expect(at.left + 50 - 60).toBeGreaterThanOrEqual(0);
    expect(at.top + 70 + 84).toBeLessThanOrEqual(600);
    const tapped = placePreview({ x: 995, y: 300 }, { ...upright, tapped: true }, 1.2, window);
    expect(tapped.left + 50 + 84).toBeLessThanOrEqual(1000);
  });
});

describe('the setting', () => {
  it('is on at 1.2 by default and keeps the size in range', () => {
    setPref('hoverZoom', undefined);
    expect(hoverZoomPref()).toEqual({ on: true, scale: 1.2 });
    setPref('hoverZoom', { on: false, scale: 9 });
    expect(hoverZoomPref()).toEqual({ on: false, scale: 1.35 });
    setPref('hoverZoom', undefined);
  });
});
