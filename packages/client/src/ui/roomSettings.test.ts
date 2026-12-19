// The waiting room's game settings: what they show, and what a player's change sends.
import { DEFAULT_SETTINGS, type GameSettings, type PlayerView } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { asFake, fakeGlobals, type FakeElement } from '../testing/fakeDom.js';
import { createRoomSettings } from './roomSettings.js';
import { createWaitingRoom } from './waitingRoom.js';

beforeEach(() => {
  for (const [name, value] of Object.entries(fakeGlobals())) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const lifeSelect = (root: FakeElement): FakeElement => root.find('starting life choice', (el) => el.tagName === 'select' && el.className.includes('start-life'));
const box = (root: FakeElement, label: string): FakeElement =>
  root.find(`checkbox "${label}"`, (el) => el.tagName === 'label' && el.textContent === label).find('checkbox', (el) => el.type === 'checkbox');
const offered = (root: FakeElement): string[] => lifeSelect(root).elements().map((o) => o.value);

const UNTAP = 'Untap automatically at the start of a turn';
const DRAW = 'Draw automatically in the draw step';
const SKIP = 'The first player skips the first draw';

describe('game settings controls', () => {
  it('show the values in force', () => {
    const panel = createRoomSettings(() => {});
    const root = asFake(panel.element);
    panel.update({ startingLife: 30, autoUntap: true, autoDraw: false, skipFirstDraw: false }, true);
    expect(lifeSelect(root).value).toBe('30');
    expect(offered(root)).toEqual(['20', '30', '40']);
    expect([box(root, UNTAP).checked, box(root, DRAW).checked, box(root, SKIP).checked]).toEqual([true, false, false]);
  });

  it('also show a starting life that is not one of the usual three', () => {
    const panel = createRoomSettings(() => {});
    panel.update({ ...DEFAULT_SETTINGS, startingLife: 25 }, true);
    expect(offered(asFake(panel.element))).toEqual(['20', '25', '30', '40']);
    expect(lifeSelect(asFake(panel.element)).value).toBe('25');
  });

  it('send just what the player changed', () => {
    const sent: Partial<GameSettings>[] = [];
    const panel = createRoomSettings((change) => sent.push(change));
    const root = asFake(panel.element);
    panel.update(DEFAULT_SETTINGS, true);

    lifeSelect(root).value = '20';
    lifeSelect(root).dispatch('change');
    for (const label of [UNTAP, DRAW, SKIP]) {
      box(root, label).checked = false;
      box(root, label).dispatch('change');
    }
    expect(sent).toEqual([{ startingLife: 20 }, { autoUntap: false }, { autoDraw: false }, { skipFirstDraw: false }]);
  });

  it('are greyed out while there is no connection', () => {
    const panel = createRoomSettings(() => {});
    const root = asFake(panel.element);
    panel.update(DEFAULT_SETTINGS, false);
    expect([lifeSelect(root), box(root, UNTAP), box(root, DRAW), box(root, SKIP)].map((c) => c.disabled)).toEqual([true, true, true, true]);
    panel.update(DEFAULT_SETTINGS, true);
    expect(lifeSelect(root).disabled).toBe(false);
  });
});

describe('the waiting room', () => {
  const view = (settings: GameSettings): PlayerView => ({
    seat: 0,
    started: false,
    turn: null,
    players: [{ seat: 0, name: 'Ann', connected: true, life: 40, counters: {}, handCount: 0, libraryCount: 0, zones: { battlefield: [], graveyard: [], exile: [], command: [] }, hasDeck: true, mulligans: 0, owedBottom: 0 }],
    hand: [],
    looking: [],
    revealed: [],
    log: [],
    settings,
  });

  it('shows everyone the current settings and passes changes on', () => {
    const sent: Partial<GameSettings>[] = [];
    const room = createWaitingRoom({
      index: { listDecks: async () => [] } as never,
      room: 'ABCD',
      page: { origin: 'http://host:8787', hostname: 'host' },
      deck: null,
      onStart: () => {},
      onDeck: () => {},
      onSettings: (change) => sent.push(change),
      onLeave: () => {},
    });
    const root = asFake(room.element);
    room.update(view(DEFAULT_SETTINGS), true);
    expect(lifeSelect(root).value).toBe('40');
    room.update(view({ ...DEFAULT_SETTINGS, startingLife: 20 }), true);
    expect(lifeSelect(root).value).toBe('20');

    box(root, DRAW).checked = false;
    box(root, DRAW).dispatch('change');
    expect(sent).toEqual([{ autoDraw: false }]);
  });
});
