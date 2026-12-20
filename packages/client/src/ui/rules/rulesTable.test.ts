// The rules game drawn by the shared table: the bar, clicks and menus on cards from myActions, the
// fix window, refusals with "Do it anyway", undo, answering for an away player, the Space key.
import type { SeatView } from '@proxytable/rules';
import { afterEach, describe, expect, it } from 'vitest';
import { demoIndex } from '../../demo/demoCards.js';
import { asElement, FakeElement } from '../../testing/fakeDom.js';
import { fakeRules, obj, objRules, prompt, roomOf, rulesPlayer, seatView } from '../../testing/rulesKit.js';
import { fireOnDocument, playerSummary, useFakeDom } from '../../testing/tableKit.js';
import { closeMenu } from '../menus.js';
import { Overrides } from '../overrides.js';
import { disposeTable, renderTable } from '../table.js';
import { adaptView } from './adapter.js';
import { closeFixPanel } from './fixPanel.js';

useFakeDom();

const STOPS = { own: [], opponents: [], onOpponentStack: true, whenAttacked: true, skipWhenNothingToDo: false, autoCommanderToCommand: false, passUntil: null };
const body = (): FakeElement => document.body as unknown as FakeElement;
const cardEl = (root: FakeElement, id: string): FakeElement => root.find('card ' + id, (el) => el.dataset.iid === id);
const menuButton = (label: string): FakeElement => body().find('menu item ' + label, (el) => (el.tagName === 'button' || el.className.includes('menu-item')) && el.textContent === label);

function mount(view: SeatView, options: { spectator?: boolean; room?: ReturnType<typeof roomOf> } = {}) {
  const f = fakeRules(view, options);
  const room = options.room ?? roomOf('Ann', 'Bob');
  (f.link as { view: unknown }).view = room;
  const root = new FakeElement('div');
  const draw = (): void => {
    renderTable(adaptView(room, f.controller.view!), { index: demoIndex(), overrides: new Overrides(null), root: asElement(root), images: async () => null, send: () => {}, rules: f.controller });
  };
  draw();
  return { ...f, root, draw };
}

afterEach(() => {
  closeMenu();
  closeFixPanel();
  disposeTable(asElement(new FakeElement('div')));
});

const LAND = { action: { t: 'playLand' as const, obj: 'h1', face: 'front' as const }, obj: 'h1', label: 'Play' };
const playable = seatView({
  hand: [obj('h1', 'Forest', { zone: 'hand' }), obj('h2', 'Dawn Recruit', { zone: 'hand' })],
  battlefield: [obj('a1', 'Amber Idol', { rules: objRules('Amber Idol', { types: ['artifact'], pt: null, basePt: null }) }), obj('b1', 'Grave Whisperer', { owner: 1 })],
  players: [rulesPlayer(0, { stops: STOPS }), rulesPlayer(1)],
  myActions: [
    { action: { t: 'pass' }, obj: null, label: 'Pass' },
    LAND,
    { action: { t: 'activate', obj: 'a1', ability: 1 }, obj: 'a1', label: '{2}, {T}: Draw a card.' },
    { action: { t: 'manaAbility', obj: 'a1', ability: 0, choice: null }, obj: 'a1', label: 'Add {C}{C}' },
  ],
});

describe('the rules table', () => {
  it('shows the turn, the priority and a big Pass button that Space also presses', () => {
    const t = mount(playable);
    const bar = t.root.find('rules bar', (el) => el.className.includes('rules-bar'));
    expect(bar.textContent).toContain('Your turn');
    expect(bar.textContent).toContain('You have priority');
    expect(bar.textContent).toContain('Main');
    t.root.button('Pass').click();
    expect(t.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'pass' }, v: 5 });
    fireOnDocument('keydown', { key: ' ', target: asElement(new FakeElement('div')), preventDefault() {} });
    expect(t.sent).toHaveLength(2);
  });

  it('highlights playable cards; one action is a click, several open a menu', () => {
    const t = mount(playable);
    expect(cardEl(t.root, 'h1').className).toContain('r-playable');
    expect(cardEl(t.root, 'h2').className).not.toContain('r-playable');
    cardEl(t.root, 'h1').click({ clientX: 1, clientY: 1 });
    expect(t.sent.at(-1)).toEqual({ t: 'rules', action: LAND.action, v: 5 });
    cardEl(t.root, 'a1').click({ clientX: 1, clientY: 1 });
    menuButton('Mana: Add {C}{C}').click();
    expect(t.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'manaAbility', obj: 'a1', ability: 0, choice: null }, v: 5 });
  });

  it('offers the actions and every quick fix on right-click, for any card', () => {
    const t = mount(playable);
    cardEl(t.root, 'b1').dispatch('contextmenu', { clientX: 1, clientY: 1, preventDefault() {}, stopPropagation() {} });
    const text = body().textContent;
    for (const label of ['Tap', 'Move to the graveyard', 'Move to exile', 'Damage…', 'Change control…', 'More fixes…']) expect(text).toContain(label);
    menuButton('Move to exile').click();
    expect(t.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'fix', op: { op: 'move', obj: 'b1', to: 'exile', pos: 'top', controller: null, tapped: false } }, v: 5 });
  });

  it('the fix window sends the fix chosen and typed', () => {
    const t = mount(playable);
    t.root.button('Fix…').click();
    const panel = body().find('fix panel', (el) => el.className.includes('fix-panel'));
    const kind = panel.find('kind', (el) => el.className === 'fix-kind');
    kind.value = 'life';
    kind.dispatch('change');
    const field = (key: string) => panel.find(key, (el) => el.dataset.field === key);
    const seat = field('seat').find('select', (el) => el.tagName === 'select');
    seat.value = '1';
    seat.dispatch('change');
    const life = field('set').find('input', (el) => el.tagName === 'input');
    life.value = '17';
    life.dispatch('input');
    panel.button('Apply fix').click();
    expect(t.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'fix', op: { op: 'life', seat: 1, set: 17 } }, v: 5 });
  });

  it('shows a refusal near the card with "Do it anyway", which sends its fix', () => {
    const t = mount(playable);
    cardEl(t.root, 'h1').click({ clientX: 1, clientY: 1 });
    const fix = { t: 'fix' as const, op: { op: 'move' as const, obj: 'h1', to: 'battlefield' as const, pos: 'top' as const, controller: 0, tapped: false } };
    t.receive({ t: 'rulesRefused', reason: 'You have already played a land this turn.', v: 5, fix });
    t.draw();
    const toast = body().find('refusal', (el) => el.className.includes('r-refusal'));
    expect(toast.hidden).toBe(false);
    expect(toast.textContent).toContain('You have already played a land this turn.');
    toast.button('Do it anyway').click();
    expect(t.sent.at(-1)).toEqual({ t: 'rules', action: fix, v: 5 });
  });

  it('shows library cards the game lets you see, and Done only hides them until they change', () => {
    const search = seatView({ ...playable, revealed: [obj('l1', 'Forest', { zone: 'library' }), obj('l2', 'Dawn Recruit', { zone: 'library' })] });
    const t = mount(search);
    const look = (): FakeElement => t.root.find('look panel', (el) => el.className.includes('look-panel'));
    expect(look().hidden).toBe(false);
    expect(look().className).toContain('rules-look');
    expect(look().textContent).not.toContain('Done and shuffle');
    t.root.button('Done').click();
    expect(look().hidden).toBe(true);
    expect(t.sent).toEqual([]);
    t.receive({ t: 'rulesView', view: { ...search, revealed: [obj('l3', 'Forest', { zone: 'library' })], v: 6 }, v: 6 });
    t.draw();
    expect(look().hidden).toBe(false);
  });

  it('offers Concede only to a player still in a game still going', () => {
    expect(mount(playable).root.button('Concede').disabled).toBe(false);
    const gone = seatView({ ...playable, players: [rulesPlayer(0, { stops: STOPS, status: 'left' }), rulesPlayer(1)] });
    expect(mount(gone).root.button('Concede').disabled).toBe(true);
  });

  it('shows Undo only while the server would take it', () => {
    const t = mount(playable);
    expect(t.root.button('Undo').hidden).toBe(true);
    t.controller.act({ t: 'fix', op: { op: 'life', seat: 0, set: 39 } });
    t.receive({ t: 'rulesView', view: { ...playable, v: 6 }, v: 6 });
    t.draw();
    expect(t.root.button('Undo').hidden).toBe(false);
    t.root.button('Undo').click();
    expect(t.sent.at(-1)).toEqual({ t: 'undo' });
  });

  it('offers to answer for a disconnected player the game waits on', () => {
    const room = roomOf('Ann', 'Bob');
    room.players[1] = playerSummary(1, {}, { name: 'Bob', connected: false });
    const t = mount(seatView({ turn: { number: 2, active: 1, step: 'main1', priority: 1 }, waiting: [{ seat: 1, what: 'has priority' }], myActions: [] }), { room });
    t.root.button('Answer for Bob').click();
    expect(t.sent.at(-1)).toEqual({ t: 'rulesActFor', seat: 1 });
  });

  it('shows the stack top first with controller, source and targets', () => {
    const t = mount(
      seatView({
        stack: [
          { id: 's2', kind: 'triggered', controller: 1, source: { key: '1/grave whisperer', name: 'Grave Whisperer' }, text: 'Target player loses 1 life.', targets: [[{ player: 0 }]], x: null, modes: [], confidence: 'understood', inProgress: false },
          { id: 's1', kind: 'spell', controller: 0, source: { key: '0/ember volley', name: 'Ember Volley' }, text: 'Deals X damage.', targets: [[{ obj: 'b1' }]], x: 2, modes: [], confidence: 'understood', inProgress: false },
        ] as never,
        battlefield: [obj('b1', 'Grave Whisperer', { owner: 1 })],
      }),
    );
    const items = t.root.elements().filter((el) => el.className.includes('r-stack-item'));
    expect(items.map((el) => el.textContent)).toEqual([expect.stringContaining('Bob'), expect.stringContaining('X=2')]);
    expect(items[0]!.textContent).toContain('→ Ann');
    expect(items[1]!.textContent).toContain('→ Grave Whisperer');
  });

  it('draws the question being asked in the dock, also one of a kind it does not know', () => {
    const t = mount(seatView({ myPrompt: { ...prompt({ k: 'yesNo', text: 'x' }, { k: 'yesNo', yes: false }), title: 'voting', body: { k: 'vote' } as never, default: { k: 'vote', choice: 1 } as never } }));
    const dock = t.root.find('dock', (el) => el.className.includes('r-prompt'));
    expect(dock.textContent).toContain('voting');
    t.root.button('OK').click();
    expect(t.sent.at(-1)).toEqual({ t: 'rules', action: { t: 'answer', prompt: 'p1', answer: { k: 'vote', choice: 1 } }, v: 5 });
  });

  it('lets a spectator watch: no hand, no Pass, no fixes', () => {
    const t = mount(seatView({ viewer: null, myActions: [], hand: [] }), { spectator: true });
    expect(t.root.textContent).toContain('You are watching');
    expect(t.root.button('Pass').disabled).toBe(true);
    expect(t.root.button('Fix…').disabled).toBe(true);
    expect(t.root.button('Concede').disabled).toBe(true);
  });
});
