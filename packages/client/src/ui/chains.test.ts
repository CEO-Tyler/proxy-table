// An enchantment is chained to the card it is on, and the free table can put a card on any permanent.
import { describe, expect, it, vi } from 'vitest';
import { FakeElement } from '../testing/fakeDom.js';
import { cardView, indexCard, lookup, useFakeDom } from '../testing/tableKit.js';
import { cancelAttach, cardMenu, CardElements } from './cards.js';
import { chainPairs } from './chains.js';
import type { MenuEntry } from './menus.js';
import type { Ui } from './uiTypes.js';

useFakeDom(true);

const aura = indexCard('Binding Vow', 'Enchantment — Aura');
const bear = indexCard('Dawn Recruit', 'Creature — Soldier', '', '', { pt: '2/2' });

function table() {
  const ui = {
    index: lookup([aura, bear]),
    images: { peek: () => null, load: () => Promise.resolve(null), markBroken: () => {}, markLoaded: () => {} },
    view: { seat: 0, turn: null, players: [] },
    casts: new Map(),
    rules: null,
    overrides: { get: () => undefined },
    send: vi.fn(),
    showDetails: vi.fn(),
  };
  return { ui, cards: new CardElements(() => ui as unknown as Ui) };
}

const entry = (menu: MenuEntry[], label: string) => menu.find((e): e is Extract<MenuEntry, { label: string }> => 'label' in e && e.label === label);
const click = (el: HTMLElement): void => (el as unknown as FakeElement).click();

describe('a card put on another', () => {
  it('is chosen from its menu and then by clicking any card on the table, also an opponent\'s', () => {
    const { ui, cards } = table();
    const mine = cardView('Binding Vow');
    const theirs = cardView('Dawn Recruit', { owner: 1 });
    cards.get('main', mine, 'battlefield');
    const host = cards.get('opp', theirs, 'battlefield');
    entry(cardMenu(ui as unknown as Ui, mine, 'battlefield'), 'Attach to…')!.action();
    click(host);
    expect(ui.send).toHaveBeenCalledWith({ t: 'attach', iid: mine.iid, to: theirs.iid });
    // The next click is an ordinary one again.
    ui.send.mockClear();
    click(host);
    expect(ui.send).not.toHaveBeenCalled();
    cancelAttach();
  });

  it('is taken off from the same menu', () => {
    const { ui } = table();
    const mine = cardView('Binding Vow', { attachedTo: 'x9' });
    entry(cardMenu(ui as unknown as Ui, mine, 'battlefield'), 'Take it off')!.action();
    expect(ui.send).toHaveBeenCalledWith({ t: 'attach', iid: mine.iid, to: null });
  });

  it('is found on the table so the chain can be drawn to it', () => {
    const { cards } = table();
    const host = cardView('Dawn Recruit', { owner: 1 });
    const mine = cardView('Binding Vow', { attachedTo: host.iid });
    const root = new FakeElement('div');
    const a = cards.get('main', mine, 'battlefield') as unknown as FakeElement;
    const b = cards.get('opp', host, 'battlefield') as unknown as FakeElement;
    root.append(a, b);
    expect(chainPairs(root as unknown as HTMLElement)).toEqual([{ from: a, to: b }]);
    b.remove();
    expect(chainPairs(root as unknown as HTMLElement)).toEqual([]);
  });
});

describe('attacking on the free table', () => {
  const players = [{ seat: 0, name: 'Ann' }, { seat: 1, name: 'Luke' }, { seat: 2, name: 'Zoe' }].map((p) => ({ ...p, zones: { battlefield: [] } }));

  it('offers each opponent for any card of yours on your turn, and says whom it attacks', () => {
    const { ui, cards } = table();
    Object.assign(ui.view, { turn: { activeSeat: 0 }, players });
    const idle = cardView('Dawn Recruit');
    entry(cardMenu(ui as unknown as Ui, idle, 'battlefield'), 'Attack Zoe with this')!.action();
    expect(ui.send).toHaveBeenCalledWith({ t: 'attack', seat: 2, iid: idle.iid });
    const charging = cardView('Dawn Recruit', { attacking: 1 });
    entry(cardMenu(ui as unknown as Ui, charging, 'battlefield'), 'Stop attacking')!.action();
    expect(ui.send).toHaveBeenCalledWith({ t: 'attack', seat: null, iid: charging.iid });
    expect(cards.get('main', charging, 'battlefield').textContent).toContain('⚔ Luke');
  });
});
