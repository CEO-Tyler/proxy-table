// Getting the player's attention: the turn sound, the softer chime when a rules game waits on them on
// another player's turn, and the flashing tab title while the page is in the background.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diffEvents } from '../audio/events.js';
import { FakeElement, asElement } from '../testing/fakeDom.js';
import { lookup, makeView } from '../testing/tableKit.js';
import { createAttention, TitleFlash, type PageLike } from './attention.js';
import type { Ui } from './uiTypes.js';

function page(hidden: boolean) {
  const listeners = new Map<string, Set<() => void>>();
  const p: PageLike & { fire(type: string): void } = {
    title: 'Proxy Table',
    hidden,
    hasFocus: () => !p.hidden,
    addEventListener: (type, fn) => void listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)),
    removeEventListener: (type, fn) => void listeners.get(type)?.delete(fn),
    fire: (type) => listeners.get(type)?.forEach((fn) => fn()),
  };
  return p;
}

function setup({ hidden = true, rules = false, spectator = false } = {}) {
  const own = new FakeElement('section');
  const side = new FakeElement('aside');
  const title = new FakeElement('span');
  title.className = 'room-title';
  title.textContent = 'Room QWER';
  side.append(title);
  const played: string[][] = [];
  const doc = page(hidden);
  const ui = { rules: rules ? { spectator } : undefined } as unknown as Ui;
  const feature = createAttention({ own: asElement(own), side: asElement(side) }, ui, { page: doc, play: (slots) => played.push(slots) });
  return { own, doc, played, feature };
}

const turn = (activeSeat: number, number: number) => makeView({ turn: { activeSeat, phase: 'Main1', number } });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the flashing title', () => {
  it('alternates the message with the title, and puts the title back when stopped', () => {
    const doc = { title: 'Proxy Table' };
    const flash = new TitleFlash(doc, 1000);
    flash.start('Your move — Room QWER');
    expect(doc.title).toBe('Your move — Room QWER');
    vi.advanceTimersByTime(1000);
    expect(doc.title).toBe('Proxy Table');
    vi.advanceTimersByTime(1000);
    expect(doc.title).toBe('Your move — Room QWER');
    flash.stop();
    expect(doc.title).toBe('Proxy Table');
    vi.advanceTimersByTime(5000);
    expect(doc.title).toBe('Proxy Table');
  });
});

describe('the manual table needs you when it becomes your turn', () => {
  it('flashes the title of a background tab until focus comes back, with no extra chime', () => {
    const { doc, played, feature } = setup();
    feature.update!(turn(1, 1), null);
    expect(doc.title).toBe('Proxy Table');
    feature.update!(turn(0, 2), turn(1, 1));
    expect(doc.title).toBe('Your move — Room QWER');
    vi.advanceTimersByTime(1000);
    expect(doc.title).toBe('Proxy Table');
    vi.advanceTimersByTime(1000);
    doc.hidden = false;
    doc.fire('visibilitychange');
    expect(doc.title).toBe('Proxy Table');
    vi.advanceTimersByTime(3000);
    expect(doc.title).toBe('Proxy Table');
    // Your own turn already has its sound (below); the chime is for other players' turns.
    expect(played).toEqual([]);
  });

  it('leaves a tab that is being looked at alone, and does not flash for a reload on your turn', () => {
    const visible = setup({ hidden: false });
    visible.feature.update!(turn(1, 1), null);
    visible.feature.update!(turn(0, 2), turn(1, 1));
    expect(visible.doc.title).toBe('Proxy Table');
    const reloaded = setup();
    reloaded.feature.update!(turn(0, 2), null);
    expect(reloaded.doc.title).toBe('Proxy Table');
  });

  it('stops flashing when the turn moves on before anyone looked', () => {
    const { doc, feature } = setup();
    feature.update!(turn(1, 1), null);
    feature.update!(turn(0, 2), turn(1, 1));
    expect(doc.title).toBe('Your move — Room QWER');
    feature.update!(turn(1, 3), turn(0, 2));
    expect(doc.title).toBe('Proxy Table');
  });

  it('plays the turn sound when the turn passes to you, and not when it passes to someone else', () => {
    const index = lookup([]);
    expect(diffEvents(turn(1, 1), turn(0, 2), { index })).toContain('yourTurn');
    expect(diffEvents(turn(0, 2), turn(1, 3), { index })).not.toContain('yourTurn');
  });
});

describe('a rules game needs you when it waits on you', () => {
  it('never calls someone who is only watching, though the seat they watch from is waited on', () => {
    const { own, doc, played, feature } = setup({ rules: true, spectator: true });
    feature.update!(turn(1, 1), null);
    own.classList.add('r-waiting');
    feature.update!(turn(1, 1), turn(1, 1));
    expect(played).toEqual([]);
    expect(doc.title).toBe('Proxy Table');
  });

  it('chimes softly and flashes when it waits on you during another player\'s turn', () => {
    const { own, doc, played, feature } = setup({ rules: true });
    feature.update!(turn(1, 1), null);
    own.classList.add('r-waiting');
    feature.update!(turn(1, 1), turn(1, 1));
    expect(played).toEqual([['needsYou']]);
    expect(doc.title).toBe('Your move — Room QWER');
    // It no longer waits on you: the title comes back and nothing more sounds.
    own.classList.remove('r-waiting');
    feature.update!(turn(1, 1), turn(1, 1));
    expect(doc.title).toBe('Proxy Table');
    expect(played).toHaveLength(1);
  });

  it('does not chime for waiting on you on your own turn (its start already rang)', () => {
    const { own, played, feature, doc } = setup({ rules: true });
    feature.update!(turn(1, 1), null);
    own.classList.add('r-waiting');
    feature.update!(turn(0, 2), turn(1, 1));
    expect(played).toEqual([]);
    expect(doc.title).toBe('Your move — Room QWER');
    feature.destroy!();
    expect(doc.title).toBe('Proxy Table');
  });
});
