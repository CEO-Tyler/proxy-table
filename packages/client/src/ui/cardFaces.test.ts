// A two-sided card in hand can be turned over to read, and creatures carry their power and toughness.
import { describe, expect, it, vi } from 'vitest';
import { FakeElement } from '../testing/fakeDom.js';
import { cardView, indexCard, lookup, useFakeDom } from '../testing/tableKit.js';
import { CardElements, cardInfo } from './cards.js';
import type { Ui } from './uiTypes.js';

useFakeDom(true);

const front = indexCard('Lantern Scholar', 'Creature — Human', '{1}{U}', '', { pt: '2/2', related: [{ name: 'Lantern Beast', attach: 'transform' }] });
const back = indexCard('Lantern Beast', 'Creature — Beast', '', '', { pt: '5/4', side: 'back' });
const plain = indexCard('Dawn Recruit', 'Creature — Soldier', '{W}', '', { pt: '2/2' });

function table() {
  const ui = {
    index: lookup([front, back, plain]),
    images: { peek: () => null, load: () => Promise.resolve(null), markBroken: () => {}, markLoaded: () => {} },
    view: { seat: 0 },
    casts: new Map(),
    rules: null,
    send: vi.fn(),
    showDetails: vi.fn(),
  };
  return { ui, cards: new CardElements(() => ui as unknown as Ui) };
}

function first(el: FakeElement, cls: string): FakeElement | null {
  if (el.classList.contains(cls)) return el;
  for (const child of el.childNodes) {
    const found = child instanceof FakeElement ? first(child, cls) : null;
    if (found) return found;
  }
  return null;
}
const flipButton = (el: HTMLElement): FakeElement | null => first(el as unknown as FakeElement, 'card-flip');
const name = (el: HTMLElement): string | undefined => cardInfo(el)?.card.ref?.name;

describe('a two-sided card in hand', () => {
  it('turns over and back with its button, without moving the card or telling the server', () => {
    const { ui, cards } = table();
    const card = cardView('Lantern Scholar');
    const el = cards.get('main', card, 'hand');
    expect(name(el)).toBe('Lantern Scholar');
    flipButton(el)!.click();
    expect(name(el)).toBe('Lantern Beast');
    expect(el.textContent).toContain('Lantern Beast');
    expect(cards.get('main', card, 'hand')).toBe(el); // still turned after the table redraws
    expect(name(el)).toBe('Lantern Beast');
    flipButton(el)!.click();
    expect(name(el)).toBe('Lantern Scholar');
    expect(ui.send).not.toHaveBeenCalled();
  });

  it('has no button when the card has one side, or is not in your hand', () => {
    const { cards } = table();
    expect(flipButton(cards.get('main', cardView('Dawn Recruit'), 'hand'))).toBeNull();
    expect(flipButton(cards.get('main', cardView('Lantern Scholar'), 'battlefield'))).toBeNull();
    expect(flipButton(cards.get('main', cardView('Lantern Scholar', { owner: 1, ref: null }), 'hand'))).toBeNull();
  });
});

describe('power and toughness on the free table', () => {
  const badge = (el: HTMLElement): string | undefined => first(el as unknown as FakeElement, 'r-pt')?.textContent;

  it('is written on every creature, with its counters added', () => {
    const { cards } = table();
    expect(badge(cards.get('main', cardView('Dawn Recruit'), 'battlefield'))).toBe('2/2');
    expect(badge(cards.get('main', cardView('Dawn Recruit', { counters: { '+1/+1': 3 } }), 'battlefield'))).toBe('5/5');
    expect(badge(cards.get('main', cardView('Dawn Recruit', { counters: { '-1/-1': 1 } }), 'battlefield'))).toBe('1/1');
  });

  it('is not written on a face-down card, or in hand', () => {
    const { cards } = table();
    expect(badge(cards.get('main', cardView('Dawn Recruit', { faceDown: true }), 'battlefield'))).toBeUndefined();
    expect(badge(cards.get('main', cardView('Dawn Recruit'), 'hand'))).toBeUndefined();
  });
});
