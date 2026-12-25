// The compendium: a tab of its own, the keywords of the shown card under it, and card art that can
// be made bigger than its text.
import { beforeEach, describe, expect, it } from 'vitest';
import { setPref } from '../prefs.js';
import { LAYOUT_PREF, loadPrefs } from './layout/sizes.js';
import type { FakeElement } from '../testing/fakeDom.js';
import { cardView, indexCard, lookup, useFakeDom } from '../testing/tableKit.js';
import { CompendiumPanel } from './compendium.js';
import { keywordsIn, searchKeywords } from './keywords.js';
import type { Ui } from './uiTypes.js';
import { ZoomPanel } from './zoom.js';

useFakeDom(true);
beforeEach(() => setPref('zoomArt', undefined));

function all(el: FakeElement, cls: string): FakeElement[] {
  const own = el.classList.contains(cls) ? [el] : [];
  return [...own, ...el.childNodes.flatMap((c) => ('classList' in c ? all(c as FakeElement, cls) : []))];
}

const drake = indexCard('Lantern Drake', 'Creature — Drake', '{2}{U}', 'Flying, ward {2}\nWhen Lantern Drake enters, scry 1. Exile it if you have no first-strike.', { pt: '2/2' });

function zoom() {
  const ui = { index: lookup([drake]), images: { peek: () => null, load: () => Promise.resolve(null), markBroken: () => {}, markLoaded: () => {} }, view: { seat: 0 }, casts: new Map(), send: () => {} };
  const panel = new ZoomPanel(() => ui as unknown as Ui);
  panel.show(cardView('Lantern Drake'), 'hand');
  return panel.element as unknown as FakeElement;
}

describe('the compendium', () => {
  it('finds the keywords a card speaks of, and not ordinary words', () => {
    expect(keywordsIn(drake.text).map((k) => k.name)).toEqual(['Flying', 'Scry', 'Ward']);
    expect(keywordsIn('Creatures with flying can be blocked as though they had reach.').map((k) => k.name)).toEqual(['Flying', 'Reach']);
    expect(keywordsIn('Breach the gate.')).toEqual([]);
  });

  it('is searched by name first', () => {
    expect(searchKeywords('menace')[0]!.name).toBe('Menace');
    expect(searchKeywords('blocked by two').map((k) => k.name)).toContain('Menace');
    expect(searchKeywords('').length).toBeGreaterThan(150);
  });

  it('opens a keyword\'s explanation in its tab when clicked', () => {
    const root = new CompendiumPanel().element as unknown as FakeElement;
    const reach = all(root, 'kw-name').find((b) => b.textContent === 'Reach')!;
    expect(root.textContent).not.toContain('Can block creatures with flying.');
    reach.click();
    expect(root.textContent).toContain('Can block creatures with flying.');
  });

  it('lists the shown card\'s keywords under it, each opening its explanation', () => {
    const root = zoom();
    const chips = all(root, 'kw-chip');
    expect(chips.map((c) => c.textContent)).toEqual(['Flying', 'Scry', 'Ward']);
    expect(all(root, 'kw-said')).toHaveLength(0);
    chips[0]!.click();
    expect(all(root, 'kw-said')[0]!.textContent).toContain('flying or reach');
  });
});

describe('the card art', () => {
  const drag = (handle: FakeElement, from: number, to: number): void => {
    handle.dispatch('pointerdown', { button: 0, pointerId: 1, clientY: from, preventDefault: () => {} });
    handle.dispatch('pointermove', { pointerId: 1, clientY: to });
    handle.dispatch('pointerup', { pointerId: 1 });
  };

  it('grows when the bar under it is dragged down, stays that size, and double-click resets it', () => {
    const root = zoom();
    const bar = all(root, 'zoom-split')[0]!;
    expect(root.dataset.art).toBe('232');
    drag(bar, 300, 440);
    expect(root.dataset.art).toBe('332');
    expect(zoom().dataset.art).toBe('332');
    bar.dispatch('dblclick', {});
    expect(root.dataset.art).toBe('232');
    drag(bar, 300, -900);
    expect(root.dataset.art).toBe('140');
  });
});

describe('art wider than the side panel', () => {
  it('widens the panel with it, so one drag is enough', () => {
    setPref(LAYOUT_PREF, undefined);
    const root = zoom();
    Object.defineProperty(root, 'clientWidth', { value: 300 });
    const bar = all(root, 'zoom-split')[0]!;
    bar.dispatch('pointerdown', { button: 0, pointerId: 1, clientY: 0, preventDefault: () => {} });
    bar.dispatch('pointermove', { pointerId: 1, clientY: 28 }); // 232 -> 252: still fits
    expect(loadPrefs().side).toBeUndefined();
    bar.dispatch('pointermove', { pointerId: 1, clientY: 235 }); // 232 -> 400
    bar.dispatch('pointerup', { pointerId: 1 });
    expect(loadPrefs().side).toBe(424);
  });
});

describe('syphon, the group\'s own keyword', () => {
  const rules = 'Whenever this creature deals combat damage, put a +1/+1 counter on it. For each creature dealt combat damage by this creature this way, put a -1/-1 counter on that creature.';

  it('is in the compendium with its rules in full, and is found on a card', () => {
    expect(searchKeywords('syphon')[0]).toMatchObject({ name: 'Syphon', text: rules });
    expect(keywordsIn('Flying, syphon').map((k) => k.name)).toEqual(['Flying', 'Syphon']);
  });
});
