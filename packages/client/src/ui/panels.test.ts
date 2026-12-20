// The floating panels (pile viewer, look panel, reveal banner), the Mana panel and the card detail
// panel, on the fake DOM: Escape closes the top panel, the reveal banner can be dismissed for the
// viewer alone, and updates that change nothing about a button leave it where it is.
import type { ClientMsg } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoIndex } from '../demo/demoCards.js';
import { createDemoGame, DEMO_SEAT } from '../demo/demoGame.js';
import { asElement, FakeElement, fakeGlobals } from '../testing/fakeDom.js';
import { Overrides } from './overrides.js';
import { registerTableFeature } from './tableFeatures.js';
import { disposeTable, renderTable } from './table.js';

type Handler = (e: Record<string, unknown>) => void;
let keyHandlers: Set<Handler>;
let pointerHandlers: Map<string, Set<Handler>>;
/** Fires an event at the document-level listeners, as the browser does for events outside the table. */
const fireOnDocument = (type: string, event: Record<string, unknown>): void => {
  for (const h of [...(pointerHandlers.get(type) ?? [])]) h({ preventDefault: () => {}, ...event });
};

beforeEach(() => {
  keyHandlers = new Set();
  pointerHandlers = new Map();
  const globals = fakeGlobals();
  for (const [name, value] of Object.entries(globals)) vi.stubGlobal(name, value);
  vi.stubGlobal('document', {
    ...globals.document,
    addEventListener: (type: string, h: Handler) => {
      if (type === 'keydown') keyHandlers.add(h);
      else pointerHandlers.set(type, (pointerHandlers.get(type) ?? new Set()).add(h));
    },
    removeEventListener: (type: string, h: Handler) => {
      if (type === 'keydown') keyHandlers.delete(h);
      else pointerHandlers.get(type)?.delete(h);
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const index = demoIndex();

function table() {
  const game = createDemoGame();
  const root = new FakeElement('div');
  const sent: ClientMsg[] = [];
  const draw = (): void =>
    renderTable(game.viewFor(DEMO_SEAT), {
      index,
      overrides: new Overrides(null),
      root: asElement(root),
      images: async () => null,
      send: (m) => sent.push(m),
    });
  draw();
  const happen = (seat: number, msg: ClientMsg): void => {
    game.applyMessage(seat, msg);
    draw();
  };
  const panel = (cls: string) => root.find(cls, (el) => el.className === cls);
  const escape = (): void => {
    for (const h of [...keyHandlers]) h({ key: 'Escape', defaultPrevented: false, target: root });
  };
  return {
    game,
    root,
    sent,
    draw,
    happen,
    panel,
    escape,
    close: () => disposeTable(asElement(root)),
  };
}

describe('Escape closes floating panels, the top-most first', () => {
  it('closes a pile viewer, and another pile button still opens its own', () => {
    const t = table();
    t.root.byTitle("Look at Birch's graveyard").click();
    expect(t.panel('pile-viewer').hidden).toBe(false);
    t.root.byTitle("Look at Birch's exile").click();
    expect(t.panel('pile-viewer').textContent).toContain("Birch's exile");
    t.escape();
    expect(t.panel('pile-viewer').hidden).toBe(true);
    t.close();
  });

  it('closes the pile viewer before the look panel, then the look panel', () => {
    const t = table();
    t.happen(DEMO_SEAT, { t: 'look', n: 3 });
    t.root.byTitle("Look at Birch's graveyard").click();
    expect(t.panel('look-panel').hidden).toBe(false);
    t.escape();
    expect(t.panel('pile-viewer').hidden).toBe(true);
    expect(t.panel('look-panel').hidden).toBe(false);
    expect(t.sent.some((m) => m.t === 'closeLook')).toBe(false);
    t.escape();
    expect(t.sent.at(-1)).toEqual({ t: 'closeLook' });
    t.close();
  });

  it('does nothing when no panel is open, and leaves an open menu to close itself', () => {
    const t = table();
    t.escape();
    expect(t.sent).toEqual([]);
    t.root.byTitle("Look at Birch's graveyard").click();
    t.panel('pile-viewer'); // open
    t.close();
    // After the table is gone its key handler is gone too.
    expect(keyHandlers.size).toBe(0);
  });
});

describe('the reveal banner', () => {
  const reveal = (t: ReturnType<typeof table>): void =>
    t.happen(DEMO_SEAT, {
      t: 'reveal',
      iids: [t.game.viewFor(DEMO_SEAT).hand[0]!.iid],
    });

  it('can be dismissed for the viewer without ending the reveal', () => {
    const t = table();
    reveal(t);
    const banner = t.panel('reveal-banner');
    expect(banner.hidden).toBe(false);
    t.root.byTitle('Close this note. Your cards stay revealed to the others.').click();
    expect(banner.hidden).toBe(true);
    expect(t.sent.some((m) => m.t === 'hideRevealed')).toBe(false);
    t.happen(1, { t: 'life', delta: -1 });
    expect(banner.hidden).toBe(true);
    // A different set of cards is news again.
    t.happen(DEMO_SEAT, {
      t: 'reveal',
      iids: [t.game.viewFor(DEMO_SEAT).hand[1]!.iid],
    });
    expect(banner.hidden).toBe(false);
    // Pressing Reveal hand again brings the note back, even for the same cards.
    t.root.byTitle('Close this note. Your cards stay revealed to the others.').click();
    expect(banner.hidden).toBe(true);
    t.root.button('Reveal hand').click();
    t.happen(DEMO_SEAT, t.sent.at(-1)!);
    expect(banner.hidden).toBe(false);
    t.close();
  });

  it("keeps the owner's Hide ending the reveal for everyone", () => {
    const t = table();
    reveal(t);
    t.root.button('Hide').click();
    expect(t.sent.at(-1)).toEqual({ t: 'hideRevealed' });
    t.close();
  });
});

describe('revealed cards of an opponent', () => {
  it('stand beside the battlefield, not below it, so they take no height from it', () => {
    const t = table();
    const row = t.root.find('revealed row', (el) => el.className === 'opp-revealed');
    expect(row.parentNode?.className).toBe('opp-body');
    t.close();
  });
});

describe('the card detail panel', () => {
  it('keeps its Transform button in place while the shown card changes, and the button still works', () => {
    vi.useFakeTimers();
    const t = table();
    const stalker = t.game.viewFor(DEMO_SEAT).players[DEMO_SEAT]!.zones.battlefield.find((c) => c.ref?.name === 'Hollow Moon Stalker')!;
    const face = t.root.find('stalker', (el) => el.dataset.iid === stalker.iid);
    face.dispatch('mouseenter');
    vi.advanceTimersByTime(500);
    const transform = t.root.find('transform button', (el) => el.className.includes('transform'));
    const before = transform.disturbances;
    t.happen(DEMO_SEAT, { t: 'tap', iid: stalker.iid, tapped: true });
    t.happen(DEMO_SEAT, { t: 'counter', iid: stalker.iid, kind: '+1/+1', delta: 1 });
    expect(t.root.contains(transform)).toBe(true);
    expect(transform.disturbances).toBe(before);
    transform.click();
    expect(t.sent.at(-1)).toMatchObject({ t: 'transform', iid: stalker.iid });
    t.close();
  });
});

describe('dragging a card onto the library', () => {
  const setup = () => {
    const t = table();
    const card = t.game.viewFor(DEMO_SEAT).hand[0]!;
    const face = t.root.find('hand card', (el) => el.dataset.iid === card.iid && el.draggable);
    const library = t.root.find('library', (el) => el.dataset.drop === 'library');
    return { t, card, face, library };
  };

  it('puts the card on the bottom when Shift was already down as the drag began', () => {
    const { t, card, face, library } = setup();
    face.dispatch('mousedown', { button: 0, shiftKey: true, clientX: 10, clientY: 10, target: face });
    fireOnDocument('mousemove', { clientX: 40, clientY: 40, target: face });
    fireOnDocument('mouseup', { clientX: 90, clientY: 90, shiftKey: true, target: library });
    expect(t.sent.at(-1)).toEqual({ t: 'move', iid: card.iid, to: 'library', index: -1 });
    t.close();
  });

  it('does nothing for a Shift-click that never moved, and leaves a plain drag to the browser', () => {
    const { t, face, library } = setup();
    face.dispatch('mousedown', { button: 0, shiftKey: true, clientX: 10, clientY: 10, target: face });
    fireOnDocument('mouseup', { clientX: 11, clientY: 10, shiftKey: true, target: library });
    face.dispatch('mousedown', { button: 0, shiftKey: false, clientX: 10, clientY: 10, target: face });
    fireOnDocument('mousemove', { clientX: 40, clientY: 40, target: face });
    fireOnDocument('mouseup', { clientX: 90, clientY: 90, shiftKey: false, target: library });
    expect(t.sent).toEqual([]);
    t.close();
  });
});

describe('table features', () => {
  it('are told what the viewer sends', () => {
    const told: ClientMsg[] = [];
    registerTableFeature(() => ({ sent: (m) => void told.push(m) }));
    const t = table();
    t.root.button('Reveal hand').click();
    expect(told.at(-1)?.t).toBe('reveal');
    expect(told).toEqual(t.sent);
    t.close();
  });
});

describe('the Mana panel', () => {
  async function failImport(t: ReturnType<typeof table>): Promise<void> {
    const input = t.root.find('import input', (el) => el.type === 'file');
    (input as unknown as { files: unknown }).files = [{ text: async () => 'not json' }];
    input.dispatch('change');
    await vi.advanceTimersByTimeAsync(0);
  }

  it('forgets an import note after a few seconds', async () => {
    vi.useFakeTimers();
    const t = table();
    await failImport(t);
    expect(t.root.textContent).toContain('Import failed');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(t.root.textContent).not.toContain('Import failed');
    t.close();
  });

  it('forgets an import note at the next successful action', async () => {
    vi.useFakeTimers();
    const t = table();
    await failImport(t);
    expect(t.root.textContent).toContain('Import failed');
    t.root.button('Export').click();
    expect(t.root.textContent).not.toContain('Import failed');
    t.close();
  });

  it('keeps Export and Import in place while the sources change', () => {
    const t = table();
    const exp = t.root.button('Export');
    const imp = t.root.button('Import');
    const before = [exp.disturbances, imp.disturbances];
    const idol = t.game.viewFor(DEMO_SEAT).players[DEMO_SEAT]!.zones.battlefield.find((c) => c.ref?.name === 'Plains')!;
    t.happen(DEMO_SEAT, { t: 'tap', iid: idol.iid, tapped: true });
    t.happen(DEMO_SEAT, { t: 'tap', iid: idol.iid, tapped: false });
    expect(t.root.contains(exp) && t.root.contains(imp)).toBe(true);
    expect([exp.disturbances, imp.disturbances]).toEqual(before);
    t.close();
  });
});
