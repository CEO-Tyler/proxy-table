// A rules room before the start: the choice on the join form, the mode line and the timers in the
// waiting room, the report on the player's own deck, the table summary and the host's file.
import { DEFAULT_SETTINGS, type RulesCardReport } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import type { RulesRoomState } from '../../net/roomClient.js';
import { asFake, type FakeElement } from '../../testing/fakeDom.js';
import { deckIndex, lobbyView, settle, useFakeDom } from '../../testing/tableKit.js';
import { createJoinForm, type JoinRequest } from '../joinForm.js';
import { createRoomSettings } from '../roomSettings.js';
import { createWaitingRoom } from '../waitingRoom.js';
import { createRulesLobby, parseOverrideFile, reportList } from './lobbyPanel.js';

useFakeDom();

const RULES = { ...DEFAULT_SETTINGS, mode: 'rules' as const, absentSeconds: 60, turnTimerSeconds: 0 };

const card = (name: string, reading: RulesCardReport['reading'], extra: Partial<RulesCardReport> = {}): RulesCardReport => ({
  name,
  reading,
  token: false,
  abilities: [],
  notes: [],
  warnings: [],
  ...extra,
});

const REPORT = {
  t: 'rulesReport' as const,
  cards: [
    card('Dawn Recruit', 'full', { abilities: [{ text: 'Vigilance', conf: 'understood', reads: 'Vigilance.' }] }),
    card('Tidecaller Adept', 'partly', { abilities: [{ text: 'When Tidecaller Adept enters, scry 2.', conf: 'partial', reads: 'When this enters: you resolve "scry 2" by hand.' }] }),
    card('Lost Relic of Aoten', 'none', { warnings: ['No card data: the game knows only its name.'] }),
  ],
  full: 1,
  partly: 1,
  none: 1,
};

const STATE: RulesRoomState = {
  summary: {
    t: 'rulesSummary',
    protocol: 1,
    seats: [
      { seat: 0, name: 'Ann', hasDeck: true, cards: 100, full: 80, partly: 15, none: 5 },
      { seat: 1, name: 'Bob', hasDeck: false, cards: 0, full: 0, partly: 0, none: 0 },
    ],
    overrides: null,
  },
  report: REPORT,
  view: null,
  overridesResult: null,
};

const text = (el: FakeElement): string => el.textContent;

describe('choosing rules on the join form', () => {
  it('sends mode rules when ticked, and the manual table when not', async () => {
    const joined: JoinRequest[] = [];
    const form = asFake(createJoinForm({ index: deckIndex(), onJoin: (r) => joined.push(r), initial: { name: 'Ann', room: 'ABCD', deckFile: null } }));
    await settle();
    expect(text(form)).toContain('Play with rules (the game enforces turns, mana and combat)');
    form.dispatch('submit');
    const box = form.find('rules box', (el) => el.className === 'rules-mode');
    box.checked = true;
    form.dispatch('submit');
    expect(joined).toEqual([
      { room: 'ABCD', name: 'Ann', deck: null },
      { room: 'ABCD', name: 'Ann', deck: null, mode: 'rules' },
    ]);
  });

  it('has a Watch button that joins as a spectator', async () => {
    const joined: JoinRequest[] = [];
    const form = asFake(createJoinForm({ index: deckIndex(), onJoin: (r) => joined.push(r), initial: { name: '', room: 'ABCD', deckFile: null } }));
    await settle();
    form.button('Watch').click();
    expect(joined).toEqual([{ room: 'ABCD', name: '', deck: null, spectate: true }]);
  });
});

describe('the waiting room of a rules room', () => {
  function room(seat = 0, state: RulesRoomState = STATE) {
    const sent: unknown[] = [];
    const overrides: unknown[] = [];
    const w = createWaitingRoom({
      index: deckIndex(),
      room: 'ABCD',
      page: { origin: 'http://table', pathname: '/' } as Location,
      deck: null,
      onDeck: () => {},
      onStart: () => {},
      onSettings: (c) => sent.push(c),
      onLeave: () => {},
      onOverrides: (f) => overrides.push(f),
    });
    w.update({ ...lobbyView(RULES, true), seat }, true, state);
    return { w, root: asFake(w.element), sent, overrides };
  }

  it('tells everyone the room plays with rules, and shows each deck in numbers', () => {
    const { root } = room(1);
    expect(text(root)).toContain('This room plays with the rules engine');
    expect(text(root)).toContain('Ann');
    expect(text(root)).toContain('100 different cards: 80 read fully, 15 partly, 5 by hand');
    expect(text(root)).toContain('no deck yet');
  });

  it('shows the owner their own deck card by card, in three parts with the explanations', () => {
    const list = asFake(reportList(REPORT));
    const parts = list.elements().filter((el) => el.className === 'r-report-part');
    expect(parts.map((p) => p.dataset.reading)).toEqual(['full', 'partly', 'none']);
    expect(text(parts[0]!)).toContain('Reads fully (1)');
    expect(text(parts[1]!)).toContain('Reads partly (1)');
    expect(text(parts[1]!)).toContain('The game reads: When this enters: you resolve "scry 2" by hand.');
    expect(text(parts[2]!)).toContain('You resolve it by hand (1)');
    expect(text(parts[2]!)).toContain('No card data: the game knows only its name.');
  });

  it('offers the card-reading file to the host only, and reports what the server said', () => {
    const host = room(0);
    const other = room(1);
    const hostBox = (r: FakeElement) => r.find('host part', (el) => el.className === 'r-host');
    expect(hostBox(host.root).hidden).toBe(false);
    expect(hostBox(other.root).hidden).toBe(true);
    host.w.update({ ...lobbyView(RULES, true), seat: 0 }, true, { ...STATE, overridesResult: { t: 'rulesOverridesResult', ok: false, messages: ['Line 3: unknown keyword "flyng".'] } });
    expect(text(host.root)).toContain('The file was not accepted.');
    expect(text(host.root)).toContain('unknown keyword "flyng"');
  });

  it('reads the picked file as JSON, and says so when it is not', () => {
    expect(parseOverrideFile('{"cards":{}}')).toEqual({ ok: true, file: { cards: {} } });
    expect(parseOverrideFile('nope')).toEqual({ ok: false, error: 'That file is not a card-reading file (it is not JSON).' });
    const sent: unknown[] = [];
    const lobby = createRulesLobby((f) => sent.push(f));
    lobby.update({ ...lobbyView(RULES, true), seat: 0 }, STATE, true);
    asFake(lobby.element).button('Remove the file').click();
    expect(sent).toEqual([]);
  });
});

describe('a rules room\'s settings', () => {
  it('replace automatic untap and draw by the away and turn timers', () => {
    const sent: unknown[] = [];
    const panel = createRoomSettings((c) => sent.push(c));
    panel.update(RULES, true);
    const root = asFake(panel.element);
    const row = (cls: string) => root.find(cls, (el) => el.className.includes(cls));
    expect(row('absent-row').hidden).toBe(false);
    expect(row('timer-row').hidden).toBe(false);
    const labels = root.elements().filter((el) => el.tagName === 'label' && !el.hidden).map((el) => el.textContent);
    expect(labels.some((l) => l.includes('Untap automatically'))).toBe(false);
    const absent = row('absent-row').find('select', (el) => el.tagName === 'select');
    expect(absent.value).toBe('60');
    absent.value = '120';
    absent.dispatch('change');
    const timer = row('timer-row').find('select', (el) => el.tagName === 'select');
    timer.value = '300';
    timer.dispatch('change');
    expect(sent).toEqual([{ absentSeconds: 120 }, { turnTimerSeconds: 300 }]);
  });

  it('are hidden at a manual table', () => {
    const panel = createRoomSettings(() => {});
    panel.update(DEFAULT_SETTINGS, true);
    const root = asFake(panel.element);
    expect(root.find('absent', (el) => el.className.includes('absent-row')).hidden).toBe(true);
  });
});
