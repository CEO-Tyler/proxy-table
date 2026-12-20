// A state update arrives between a player's clicks (their own earlier ones, or anyone's move). The
// controls must stay the same elements, in place, or a click that has started is lost. These draw
// the real table from the real game state, on the fake DOM.
import type { ClientMsg } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { demoIndex } from '../demo/demoCards.js';
import { createDemoGame, DEMO_SEAT } from '../demo/demoGame.js';
import { asElement, FakeElement, fakeGlobals } from '../testing/fakeDom.js';
import { Overrides } from './overrides.js';
import { disposeTable, renderTable } from './table.js';

beforeEach(() => {
  for (const [name, value] of Object.entries(fakeGlobals())) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.unstubAllGlobals();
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
  /** Someone does something and the new state is drawn. */
  const happen = (seat: number, msg: ClientMsg): void => {
    game.applyMessage(seat, msg);
    draw();
  };
  const hand = () => game.viewFor(DEMO_SEAT).hand;
  const me = () => game.viewFor(DEMO_SEAT).players[DEMO_SEAT]!;
  return { game, root, sent, draw, happen, hand, me, close: () => disposeTable(asElement(root)) };
}

/** Holds on to these controls and checks later that none of them ever left the page. */
function watch(root: FakeElement, controls: Record<string, FakeElement>) {
  const before = new Map(Object.entries(controls).map(([name, el]) => [name, el.disturbances]));
  return (): void => {
    for (const [name, el] of Object.entries(controls)) {
      expect(root.contains(el), `${name} is still on the page`).toBe(true);
      expect(el.disturbances, `${name} was never taken out`).toBe(before.get(name));
    }
  };
}

describe('table controls under state updates', () => {
  it('counts seven fast clicks on the life button, each with an update behind it', () => {
    const t = table();
    const lose = t.root.byTitle('Lose 1 life (Shift: 5)');
    const unmoved = watch(t.root, { lose, gain: t.root.byTitle('Gain 1 life (Shift: 5)') });
    const start = t.me().life;
    for (let i = 0; i < 7; i++) {
      unmoved();
      lose.click();
      t.happen(DEMO_SEAT, t.sent.at(-1)!);
    }
    expect(t.me().life).toBe(start - 7);
    expect(t.root.find('life total', (el) => el.className === 'life-val').textContent).toBe(String(start - 7));
    lose.click({ shiftKey: true });
    expect(t.sent.at(-1)).toEqual({ t: 'life', delta: -5 });
    t.close();
  });

  it('keeps the counter buttons, their numbers following the game', () => {
    const t = table();
    const add = t.root.byTitle('Add a energy counter');
    const unmoved = watch(t.root, {
      add,
      remove: t.root.byTitle('Remove a energy counter'),
      commander: t.root.byTitle('Add a cmdr Birch counter'),
      more: t.root.button('+ Counter'),
    });
    add.click();
    t.happen(DEMO_SEAT, t.sent.at(-1)!);
    add.click();
    t.happen(DEMO_SEAT, t.sent.at(-1)!);
    t.happen(DEMO_SEAT, { t: 'counter', iid: null, kind: 'poison', delta: 1 }); // a new row appears
    unmoved();
    const panel = t.root.find('counter list', (el) => el.className === 'p-counters');
    expect(panel.textContent).toContain('energy−4+');
    expect(panel.textContent).toContain('poison−1+');

    // A counter that returns to nothing goes away.
    t.happen(DEMO_SEAT, { t: 'counter', iid: null, kind: 'energy', delta: -4 });
    expect(panel.textContent).not.toContain('energy');
    t.close();
  });

  it('opens the counter menu with the numbers of the moment', () => {
    const t = table();
    t.happen(DEMO_SEAT, { t: 'counter', iid: null, kind: 'poison', delta: 3 });
    t.root.button('+ Counter').click({ clientX: 1, clientY: 1 });
    const menu = (document.body as unknown as FakeElement).find('menu', (el) => el.className === 'menu');
    expect(menu.textContent).toContain('poison−3+');
    t.close();
  });

  it('keeps the turn bar, which follows whose turn it is', () => {
    const t = table();
    const controls = {
      next: t.root.button('Next ▸'),
      pass: t.root.button('Pass turn'),
      combat: t.root.button('Combat'),
      d6: t.root.button('d6'),
      d20: t.root.button('d20'),
      coin: t.root.button('Coin'),
      token: t.root.button('Token…'),
      undo: t.root.button('Undo'),
    };
    const unmoved = watch(t.root, controls);

    controls.next.click();
    expect(t.sent.at(-1)).toEqual({ t: 'phase', phase: 'Combat' });
    t.happen(DEMO_SEAT, t.sent.at(-1)!);
    expect(controls.combat.className).toContain('current');
    controls.next.click();
    expect(t.sent.at(-1)).toEqual({ t: 'phase', phase: 'Main2' });

    controls.pass.click();
    expect(t.sent.at(-1)).toEqual({ t: 'passTurn' });
    t.happen(DEMO_SEAT, t.sent.at(-1)!);
    unmoved();
    expect([controls.next.disabled, controls.pass.disabled, controls.combat.disabled]).toEqual([true, true, true]);
    expect(t.root.find('turn label', (el) => el.className.startsWith('turn-who')).textContent).toBe("Birch's turn");
    t.close();
  });

  it('keeps Mulligan and Reveal hand, which act on the hand of the moment', () => {
    const t = table();
    const mulligan = t.root.button('Mulligan');
    const reveal = t.root.button('Reveal hand');
    const unmoved = watch(t.root, { mulligan, reveal });
    t.happen(DEMO_SEAT, { t: 'draw', n: 1 });
    t.happen(1, { t: 'life', delta: -1 });
    unmoved();
    reveal.click();
    expect(t.sent.at(-1)).toEqual({ t: 'reveal', iids: t.hand().map((c) => c.iid) });

    t.happen(DEMO_SEAT, { t: 'mulligan' });
    unmoved();
    expect(mulligan.textContent).toBe('Mulligan (1)');
    expect(t.root.find('owed note', (el) => el.className === 'owed').textContent).toContain('Put 1 card on the bottom');
    t.close();
  });

  it("keeps an opponent's pile buttons and revealed cards", () => {
    const t = table();
    const graveyard = t.root.byTitle("Look at Birch's graveyard");
    const revealed = t.root.find('revealed row', (el) => el.className === 'opp-revealed' && !el.hidden);
    const card = revealed.find('revealed card', (el) => el.className.includes('card'));
    const unmoved = watch(t.root, {
      graveyard,
      exile: t.root.byTitle("Look at Birch's exile"),
      command: t.root.byTitle("Look at Birch's command"),
      card,
    });
    t.happen(1, { t: 'mill', n: 2, to: 'graveyard' });
    t.happen(DEMO_SEAT, { t: 'life', delta: -1 });
    unmoved();
    expect(graveyard.textContent).toBe('Graveyard 4');
    graveyard.click();
    expect(t.root.textContent).toContain("Birch's graveyard · 4");
    t.close();
  });

  it('keeps the buttons of the library look, the reveal banner and the token picker', () => {
    const t = table();
    t.happen(DEMO_SEAT, { t: 'look', n: 3 });
    t.happen(DEMO_SEAT, { t: 'reveal', iids: [t.hand()[0]!.iid] });
    t.root.button('Token…').click();
    const search = t.root.find('token search', (el) => el.placeholder.startsWith('Search tokens'));
    search.value = 'go';
    search.dispatch('input');
    const goblin = t.root.find('goblin token', (el) => el.className === 'token-item' && el.textContent.startsWith('Goblin'));
    const controls = { done: t.root.button('Done'), revealAll: t.root.button('Reveal all'), hide: t.root.button('Hide'), goblin };
    const unmoved = watch(t.root, controls);

    goblin.click();
    t.happen(DEMO_SEAT, t.sent.at(-1)!);
    goblin.click();
    t.happen(DEMO_SEAT, t.sent.at(-1)!);
    t.happen(1, { t: 'life', delta: -1 });
    unmoved();
    expect(t.me().zones.battlefield.filter((c) => c.ref?.name === 'Goblin')).toHaveLength(2);
    controls.done.click();
    expect(t.sent.at(-1)).toEqual({ t: 'closeLook' });
    controls.revealAll.click();
    expect(t.sent.at(-1)).toEqual({ t: 'reveal', iids: t.game.viewFor(DEMO_SEAT).looking.map((c) => c.iid) });
    t.close();
  });
});
