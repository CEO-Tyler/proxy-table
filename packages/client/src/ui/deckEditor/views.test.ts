// The editor's panels on the fake DOM: the database table builds only the rows in view and is
// worked by keyboard; the deck panel shows groups and counts and takes typed counts, buttons, keys
// and drops; the analytics and the sample hand show the right numbers; the editor mounts and unmounts.
import type { DeckList } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import type { IndexCard } from '../../data/cardIndex.js';
import { createMemoryStore } from '../../data/kvStore.js';
import { createMyDecks } from '../../data/myDecks.js';
import { asFake, type FakeElement } from '../../testing/fakeDom.js';
import { indexCard, useFakeDom } from '../../testing/tableKit.js';
import { AnalyticsView } from './analyticsView.js';
import { CardInfo } from './cardInfo.js';
import { DbView } from './dbView.js';
import { DeckDock } from './deckDock.js';
import { DeckView } from './deckView.js';
import { adoptDeck } from './dialogs.js';
import { openDeckEditor } from './index.js';
import { setDragged } from './kit.js';
import { MAIN, SIDE, commandersOf, entryKey, zoneCount } from './model.js';
import { oddsRows } from './sampleHand.js';
import { AUTOSAVE_MS } from './state.js';
import { cardNamed, flush, makeCtx, manualTimers, testIndex } from './testKit.js';

useFakeDom();

const key = (k: string, extra: Record<string, unknown> = {}) => ({ key: k, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...extra });
const rowsOf = (root: FakeElement, cls: string): FakeElement[] => root.elements().filter((el) => el.classList.contains(cls));
const deckRows = (state: { deck: { entries: { zone: string; count: number; name: string }[] } }): string[] => state.deck.entries.map((e) => e.zone + ':' + e.count + ' ' + e.name);

/** Thousands of invented cards: "Card 0001"... */
function bigIndex(n: number) {
  const cards: IndexCard[] = Array.from({ length: n }, (_, i) =>
    indexCard('Card ' + String(i).padStart(5, '0'), i % 3 === 0 ? 'Creature — Golem' : 'Instant', '{' + (i % 7) + '}', 'Text ' + i, { cmc: i % 7, printings: [{ set: 'BIG', num: String(i) }] }),
  );
  return testIndex(cards);
}

function tableView(index = testIndex()) {
  const made = makeCtx(index);
  made.state.setPref('dbView', 'Table');
  const view = new DbView(made.ctx, { viewportHeight: () => 280 });
  const el = asFake(view.element);
  const list = el.find('list', (x) => x.classList.contains('de-db-list'));
  const search = asFake(view.search);
  const type = (text: string): void => {
    view.search.value = text;
    search.dispatch('input');
  };
  return { ...made, view, el, list, search, type, names: () => rowsOf(el, 'de-row').map((r) => r.dataset.name) };
}

describe('the database table', () => {
  it('builds only the rows in view of twenty thousand cards', () => {
    const { el, view, list } = tableView(bigIndex(20000));
    expect(view.results.length).toBe(20000);
    expect(rowsOf(el, 'de-row').length).toBeLessThan(20);
    expect(rowsOf(el, 'de-row')[0]?.dataset.name).toBe('Card 00000');
    list.scrollTop = 28 * 10000;
    list.dispatch('scroll');
    const shown = rowsOf(el, 'de-row');
    expect(shown.length).toBeLessThan(26);
    expect(shown.map((r) => r.dataset.name)).toContain('Card 10000');
    expect(shown.map((r) => r.dataset.name)).not.toContain('Card 00000');
  });

  it('shows Cockatrice\'s columns and sorts by a heading, flipping on a second press', () => {
    const { el, view } = tableView();
    const heads = rowsOf(el, 'de-th');
    expect(heads.map((h) => h.textContent.replace(/ [▲▼]$/, ''))).toEqual(['Name', 'Sets', 'Mana cost', 'P/T', 'Card type', 'Color(s)']);
    expect(view.results[0]?.name).toBe('Amber Idol');
    heads[2]!.click();
    expect(view.results.at(-1)?.name).toBe('Copper Warden 10');
    rowsOf(el, 'de-th')[2]!.click();
    expect(view.results[0]?.name).toBe('Copper Warden 10');
    expect(rowsOf(el, 'de-th')[2]!.getAttribute('aria-sort')).toBe('descending');
  });

  it('searches as you type, makes the first hit current and shows it in the card panel', () => {
    const { type, names, view, state, el } = tableView();
    type('t:soldier');
    expect(names()).toEqual(['Captain Ilsa Vane', 'Dawn Recruit']);
    expect(view.current).toBe(0);
    expect(state.shown?.name).toBe('Captain Ilsa Vane');
    expect(el.find('count', (x) => x.classList.contains('de-db-count')).textContent).toBe('2 of 20 cards');
    type('t:soldier (');
    expect(names()).toEqual([]);
    expect(el.find('error', (x) => x.classList.contains('de-search-error')).hidden).toBe(false);
  });

  it('keyboard: arrows move, Enter adds to the deck, Ctrl or Shift+Enter to the sideboard', () => {
    const { type, search, state } = tableView();
    type('warden');
    search.dispatch('keydown', key('Enter'));
    search.dispatch('keydown', key('ArrowDown'));
    search.dispatch('keydown', key('Enter'));
    search.dispatch('keydown', key('Enter'));
    search.dispatch('keydown', key('Enter', { ctrlKey: true }));
    search.dispatch('keydown', key('ArrowUp'));
    search.dispatch('keydown', key('Enter', { shiftKey: true }));
    expect(deckRows(state)).toEqual(['main:1 Copper Warden 2', 'main:2 Copper Warden 10', 'side:1 Copper Warden 10', 'side:1 Copper Warden 2']);
    expect(state.shown?.name).toBe('Copper Warden 2');
  });

  it('keyboard: Cockatrice\'s Ctrl+Alt keys, and plain + and - on the list', () => {
    const { type, search, list, state } = tableView();
    type('plains');
    search.dispatch('keydown', key('=', { ctrlKey: true, altKey: true }));
    search.dispatch('keydown', key('=', { ctrlKey: true, altKey: true }));
    search.dispatch('keydown', key(']', { ctrlKey: true, altKey: true }));
    search.dispatch('keydown', key('-', { ctrlKey: true, altKey: true }));
    expect(deckRows(state)).toEqual(['main:1 Plains', 'side:1 Plains']);
    search.dispatch('keydown', key('[', { ctrlKey: true, altKey: true }));
    list.dispatch('keydown', key('+'));
    list.dispatch('keydown', key('+'));
    list.dispatch('keydown', key('-'));
    expect(deckRows(state)).toEqual(['main:2 Plains']);
  });

  it('typing on the list goes to the search box; Home and End jump', () => {
    const { list, view, names } = tableView();
    list.dispatch('keydown', key('End'));
    expect(view.currentCard?.name).toBe('Twin Paths // Broken Vow');
    list.dispatch('keydown', key('Home'));
    expect(view.currentCard?.name).toBe('Amber Idol');
    for (const ch of 'gate') list.dispatch('keydown', key(ch));
    expect(view.search.value).toBe('gate');
    expect(names()).toEqual(['Harbor Gate']);
    list.dispatch('keydown', key('Backspace'));
    expect(view.search.value).toBe('gat');
  });

  it('a double click adds; the copies in the deck show on the row', () => {
    const { el, state, type } = tableView();
    type('amber');
    rowsOf(el, 'de-row')[0]!.dispatch('dblclick', { ctrlKey: false, metaKey: false });
    rowsOf(el, 'de-row')[0]!.dispatch('dblclick', { ctrlKey: true, metaKey: false });
    expect(deckRows(state)).toEqual(['main:1 Amber Idol', 'side:1 Amber Idol']);
    type('amber ');
    expect(rowsOf(el, 'de-row')[0]!.textContent).toContain('×2');
  });

  it('the colour buttons, the switches and "Clear all" change what is listed', () => {
    const { el, view, names } = tableView();
    el.find('red', (x) => x.classList.contains('de-color') && x.title === 'Red').click();
    expect(names()).toEqual(['Ember Volley', 'Stormcrown Titan']);
    el.button('Custom only').click();
    expect(names()).toEqual([]);
    el.button('Clear all').click();
    expect(view.results.length).toBe(20);
    el.button('No tokens').click();
    expect(view.results.some((c) => c.name === 'Spirit')).toBe(false);
    el.button('Custom only').click();
    expect(names()).toEqual(['Harbor Gate']);
  });

  it('"Fits commander" follows the deck\'s commander', () => {
    const { el, view, state } = tableView();
    el.button('Fits commander').click();
    expect(view.results.length).toBe(20);
    state.addAsCommander(cardNamed('Captain Ilsa Vane'));
    view.deckChanged();
    expect(view.results.map((c) => c.name)).not.toContain('Ember Volley');
    expect(view.results.map((c) => c.name)).toContain('Harbor Gate');
    expect(view.results.map((c) => c.name)).toContain('Amber Idol');
  });

  it('the picture view lays the cards in rows and a click adds', () => {
    const made = makeCtx();
    const view = new DbView(made.ctx, { viewportHeight: () => 500, viewportWidth: () => 700 });
    const el = asFake(view.element);
    const tiles = rowsOf(el, 'de-tile');
    expect(rowsOf(el, 'de-tile-row')[0]!.childNodes.length).toBe(4);
    expect(tiles.length).toBeLessThanOrEqual(20);
    tiles[0]!.dispatch('click', { ctrlKey: false, metaKey: false, shiftKey: false });
    tiles[0]!.dispatch('click', { ctrlKey: false, metaKey: false, shiftKey: true });
    expect(deckRows(made.state)).toEqual(['main:1 Amber Idol', 'maybe:1 Amber Idol']);
    rowsOf(el, 'de-tile')[0]!.dispatch('contextmenu', { ctrlKey: false, metaKey: false, shiftKey: false });
    expect(deckRows(made.state)).toEqual(['maybe:1 Amber Idol']);
  });
});

function dock() {
  const made = makeCtx();
  const { state } = made;
  state.add(cardNamed('Plains'), MAIN);
  state.add(cardNamed('Dawn Recruit'), MAIN);
  state.add(cardNamed('Tidecaller Adept'), MAIN);
  state.add(cardNamed('Captain Ilsa Vane'), MAIN);
  state.add(cardNamed('Amber Idol'), SIDE);
  const view = new DeckDock(made.ctx);
  const el = asFake(view.element);
  const tree = el.find('tree', (x) => x.classList.contains('de-tree'));
  const row = (name: string): FakeElement => tree.find('row ' + name, (x) => x.classList.contains('de-deck-row') && x.dataset.name === name);
  const heads = (): string[] => tree.elements().filter((x) => x.classList.contains('de-zone-head') || x.classList.contains('de-group-head')).map((x) => x.textContent);
  const total = (): string => el.find('total', (x) => x.classList.contains('de-total')).textContent;
  return { ...made, view, el, tree, row, heads, total };
}

describe('the deck panel', () => {
  it('lists the deck in zones and groups with a count on each, and the large total', () => {
    const { heads, total, tree } = dock();
    expect(heads()).toEqual(['Maindeck4', 'Creature3', 'Land1', 'Sideboard1', 'Artifact1', 'Maybeboard0']);
    expect(total()).toBe('4 / 1001 sideboard');
    expect(rowsOf(tree, 'de-deck-row').map((r) => r.dataset.name)).toEqual(['Captain Ilsa Vane', 'Dawn Recruit', 'Tidecaller Adept', 'Plains', 'Amber Idol']);
  });

  it('a typed count sets the copies; nonsense is put back', () => {
    const { row, state, total } = dock();
    const count = row('Plains').find('count', (x) => x.classList.contains('de-row-count'));
    count.value = '36';
    count.dispatch('change');
    expect(state.deck.entries.find((e) => e.name === 'Plains')?.count).toBe(36);
    expect(total()).toBe('39 / 1001 sideboard');
    const again = row('Plains').find('count', (x) => x.classList.contains('de-row-count'));
    again.value = 'many';
    again.dispatch('change');
    expect(again.value).toBe('36');
  });

  it('the + and - on a row, and the buttons for the selected row', () => {
    const { row, state, el } = dock();
    row('Dawn Recruit').find('plus', (x) => x.title === 'One more').click();
    row('Dawn Recruit').find('plus', (x) => x.title === 'One more').click();
    row('Dawn Recruit').find('minus', (x) => x.title === 'One fewer').click();
    expect(state.deck.entries.find((e) => e.name === 'Dawn Recruit')?.count).toBe(2);
    row('Tidecaller Adept').click();
    el.byTitle('Swap card to/from sideboard').click();
    expect(state.deck.entries.find((e) => e.name === 'Tidecaller Adept')?.zone).toBe('side');
    el.byTitle('Remove row').click();
    expect(state.deck.entries.some((e) => e.name === 'Tidecaller Adept')).toBe(false);
  });

  it('"Set as commander" fills the slot, and the cross sends the commander back', () => {
    const { row, state, el, total } = dock();
    row('Captain Ilsa Vane').click();
    el.byTitle('Set as commander').click();
    expect(commandersOf(state.deck).map((e) => e.name)).toEqual(['Captain Ilsa Vane']);
    const slot = el.find('slot', (x) => x.classList.contains('de-slot') && x.classList.contains('filled'));
    expect(slot.textContent).toContain('Captain Ilsa Vane');
    expect(total()).toBe('4 / 1001 sideboard');
    expect(rowsOf(el, 'de-slot').length).toBe(2);
    slot.byTitle('Back to the main deck').click();
    expect(commandersOf(state.deck)).toEqual([]);
  });

  it('a database card dragged onto the commander slot, a row dragged onto a zone heading', () => {
    const { el, state, tree } = dock();
    const empty = el.find('empty slot', (x) => x.classList.contains('de-slot'));
    setDragged({ kind: 'card', ref: { name: 'Old Rootmother', set: 'DM2', num: '9' } });
    empty.dispatch('dragover');
    empty.dispatch('drop');
    expect(commandersOf(state.deck).map((e) => [e.name, e.set])).toEqual([['Old Rootmother', 'DM2']]);
    const plains = state.deck.entries.find((e) => e.name === 'Plains')!;
    setDragged({ kind: 'row', key: entryKey(plains) });
    const maybe = tree.find('maybe head', (x) => x.classList.contains('de-zone-head') && x.textContent.startsWith('Maybeboard'));
    maybe.dispatch('dragover');
    maybe.dispatch('drop');
    expect(state.deck.entries.find((e) => e.name === 'Plains')?.zone).toBe('maybe');
    setDragged({ kind: 'card', ref: { name: 'Island', set: '', num: '' } });
    tree.dispatch('dragover');
    tree.dispatch('drop');
    expect(state.deck.entries.find((e) => e.name === 'Island')?.zone).toBe('main');
  });

  it('keys on the list: arrows move, + - Enter count, Shift+S swaps, Delete removes', () => {
    const { tree, state } = dock();
    for (let i = 0; i < 6; i++) tree.dispatch('keydown', key('ArrowUp'));
    expect(state.shown?.name).toBe('Captain Ilsa Vane');
    tree.dispatch('keydown', key('ArrowDown'));
    tree.dispatch('keydown', key('Enter'));
    tree.dispatch('keydown', key('+'));
    tree.dispatch('keydown', key('ArrowLeft', { shiftKey: true }));
    expect(state.deck.entries.find((e) => e.name === 'Dawn Recruit')?.count).toBe(2);
    tree.dispatch('keydown', key('S', { shiftKey: true }));
    // One copy goes to the sideboard and stays selected; Delete removes that row.
    expect(deckRows(state)).toContain('side:1 Dawn Recruit');
    expect(deckRows(state)).toContain('main:1 Dawn Recruit');
    tree.dispatch('keydown', key('Delete'));
    expect(deckRows(state)).not.toContain('side:1 Dawn Recruit');
    expect(deckRows(state)).toContain('main:1 Dawn Recruit');
    expect(state.shown?.name).toBe('Amber Idol');
  });

  it('name, comments and format are deck changes that can be undone', () => {
    const { el, state } = dock();
    const name = el.find('name', (x) => x.classList.contains('de-deck-name'));
    name.value = 'Harbor';
    name.dispatch('change');
    expect(state.deck.name).toBe('Harbor');
    el.button('Undo').click();
    expect(state.deck.name).toBe('');
    expect(name.value).toBe('');
    el.button('Redo').click();
    expect(name.value).toBe('Harbor');
  });

  it('the picture view shows every copy and a double click swaps one', () => {
    const made = makeCtx();
    made.state.add(cardNamed('Plains'), MAIN);
    made.state.add(cardNamed('Plains'), MAIN);
    made.state.add(cardNamed('Dawn Recruit'), MAIN);
    const view = new DeckView(made.ctx);
    const el = asFake(view.element);
    expect(rowsOf(el, 'de-stack-card').length).toBe(3);
    expect(rowsOf(el, 'de-zone-banner').map((b) => b.textContent)).toEqual(['Maindeck (3)']);
    expect(rowsOf(el, 'de-group-banner').map((b) => b.textContent)).toEqual(['Creature (1)', 'Land (2)']);
    rowsOf(el, 'de-stack-card')[1]!.dispatch('dblclick');
    expect(deckRows(made.state)).toEqual(['main:1 Plains', 'main:1 Dawn Recruit', 'side:1 Plains']);
    expect(rowsOf(el, 'de-zone-banner').map((b) => b.textContent)).toEqual(['Maindeck (2)', 'Sideboard (1)']);
  });
});

describe('the card panel', () => {
  it('shows the card, its other face, its printings with the copies in the deck, and how the game reads it', () => {
    const made = makeCtx();
    const view = new CardInfo(made.ctx);
    const el = asFake(view.element);
    expect(el.textContent).toContain('Select a card to view its available printings');
    made.state.add(cardNamed('Tidecaller Adept'), MAIN);
    made.state.show({ name: 'Tidecaller Adept', set: 'DMO', num: '16' });
    expect(el.textContent).toContain('Creature — Merfolk Wizard');
    expect(el.textContent).toContain('In a rules game');
    const printings = rowsOf(el, 'de-printing');
    expect(printings.map((p) => p.textContent.split('Mainboard')[0])).toEqual(['DMO · 16 · uncommon', 'DM2 · 4 · rare']);
    expect(rowsOf(printings[0]!, 'de-printing-count').map((c) => c.textContent)).toEqual(['1', '0']);
    printings[1]!.find('plus', (x) => x.getAttribute('aria-label') === 'One more in the sideboard').click();
    expect(deckRows(made.state)).toEqual(['main:1 Tidecaller Adept', 'side:1 Tidecaller Adept']);
    expect(made.state.deck.entries[1]).toMatchObject({ set: 'DM2', num: '4' });
    made.state.show({ name: 'Moon Hermit', set: '', num: '' });
    el.button('View transformation').click();
    expect(made.state.shown?.name).toBe('Night Howler');
    made.state.show({ name: 'Lost Relic of Aoten', set: '', num: '' });
    expect(el.textContent).toContain('Unknown card: Lost Relic of Aoten');
  });
});

describe('the analytics', () => {
  it('shows the totals, the deck check and the rules coverage for a known deck', () => {
    const made = makeCtx();
    const { state } = made;
    for (let i = 0; i < 3; i++) state.add(cardNamed('Plains'), MAIN);
    state.add(cardNamed('Harbor Gate'), MAIN);
    state.add(cardNamed('Dawn Recruit'), MAIN);
    state.add(cardNamed('Dawn Recruit'), MAIN);
    state.add(cardNamed('Tidecaller Adept'), MAIN);
    state.add(cardNamed('Stormcrown Titan'), SIDE);
    state.addAsCommander(cardNamed('Captain Ilsa Vane'));
    const view = new AnalyticsView(made.ctx);
    view.setVisible(true);
    const el = asFake(view.element);
    const stats = rowsOf(el, 'de-stat').map((s) => s.textContent);
    // 8 cards, 4 lands; mana values 1+1+3+3 over the 4 nonlands, and over all 8.
    expect(stats).toEqual(['8cards', '4lands50%', '2.00average mana valuewithout lands', '1.00average mana valuewith lands']);
    const check = el.find('check', (x) => x.classList.contains('de-check'));
    expect(check.textContent).toContain('100');
    expect(check.textContent).toContain('only advice');
    const coverage = el.find('coverage', (x) => x.classList.contains('de-coverage'));
    expect(coverage.textContent).toMatch(/\d+ done for you, \d+ partly by hand, \d+ by hand\./);
    const reading = made.ctx.reader.deck({ commanders: [{ name: 'Captain Ilsa Vane', set: '', num: '' }], cards: state.deck.entries.filter((e) => e.zone === 'main').map((e) => ({ name: e.name, set: e.set, num: e.num })) });
    expect(reading.counts.auto + reading.counts.part + reading.counts.hand).toBe(5);
    expect(reading.missing).toEqual([]);
    expect(rowsOf(el, 'de-an-panel').map((p) => p.find('h3', (x) => x.tagName === 'h3').textContent)).toEqual(['Mana Curve', 'Mana Base', 'Mana Devotion']);
    // Include Sideboard counts every zone.
    const before = el.find('curve', (x) => x.classList.contains('de-curve')).getAttribute('aria-label');
    expect(before).toBe('Mana curve: 4 at 0, 2 at 1, 0 at 2, 2 at 3');
    state.setPref('includeSideboard', true);
    view.draw();
    expect(rowsOf(el, 'de-stat')[0]!.textContent).toBe('9cards');
  });

  it('warns about colours outside the commander and about copies, in plain words', () => {
    const made = makeCtx();
    made.state.addAsCommander(cardNamed('Captain Ilsa Vane'));
    made.state.add(cardNamed('Ember Volley'), MAIN);
    made.state.add(cardNamed('Dawn Recruit'), MAIN);
    made.state.add(cardNamed('Dawn Recruit'), MAIN);
    const entries = made.state.deck.entries;
    const reading = made.ctx.reader.deck({
      commanders: commandersOf(made.state.deck).map((e) => ({ name: e.name, set: e.set, num: e.num })),
      cards: entries.filter((e) => e.zone === 'main').flatMap((e) => Array.from({ length: e.count }, () => ({ name: e.name, set: e.set, num: e.num }))),
    });
    const text = reading.warnings.join(' | ');
    expect(text).toContain('Ember Volley');
    expect(text).toContain('Dawn Recruit');
    expect(reading.warnings.length).toBeGreaterThanOrEqual(3);
  });

  it('reads one card for the card panel', () => {
    const { ctx } = makeCtx();
    expect(ctx.reader.card({ name: 'Plains', set: '', num: '' })?.name).toBe('Plains');
    expect(ctx.reader.card({ name: 'Dawn Recruit', set: '', num: '' })?.abilities.length).toBeGreaterThan(0);
    expect(ctx.reader.card({ name: 'Lost Relic of Aoten', set: '', num: '' })).toBeNull();
  });

  it('works out the draw odds per category', () => {
    const lib = [
      ...Array.from({ length: 4 }, () => ({ ref: { name: 'Dawn Recruit', set: '', num: '' }, card: cardNamed('Dawn Recruit') })),
      ...Array.from({ length: 56 }, () => ({ ref: { name: 'Plains', set: '', num: '' }, card: cardNamed('Plains') })),
    ];
    const byName = oddsRows(lib, 'Card Name', 1, 7, false);
    expect(byName.map((r) => [r.category, r.qty, r.odds.toFixed(2)])).toEqual([['Plains', 56, '100.00'], ['Dawn Recruit', 4, '39.95']]);
    expect(oddsRows(lib, 'Type', 1, 7, true).find((r) => r.category === 'Creature')?.odds.toFixed(2)).toBe('33.63');
    expect(oddsRows(lib, 'Subtype', 1, 7, false).map((r) => r.category).sort()).toEqual(['Human', 'Plains', 'Soldier']);
    expect(oddsRows(lib, 'Mana Value', 1, 7, false).map((r) => r.category)).toEqual(['0', '1']);
  });
});

describe('bringing a deck in', () => {
  it('a folder deck becomes an editable copy among My decks', async () => {
    const made = makeCtx();
    const list: DeckList = { name: 'Soldiers', format: '', entries: [{ name: 'plains', set: '', num: '', count: 3, zone: 'main' }, { name: 'Dawn Recrut', set: '', num: '', count: 1, zone: 'main' }] };
    await adoptDeck(made.ctx, list, 'Soldiers.cod');
    expect(made.state.deck.name).toBe('Soldiers');
    expect(made.state.deck.copiedFrom).toBe('Soldiers.cod');
    expect(deckRows(made.state)).toEqual(['main:3 Plains', 'main:1 Dawn Recrut']);
    expect((await made.state.decks.list()).length).toBe(1);
    // The misspelled name is reported with the card that was meant; picking it fixes the row.
    const dialog = made.layer.find('dialog', (x) => x.classList.contains('de-dialog'));
    expect(dialog.textContent).toContain('1 × Dawn Recrut');
    dialog.button('Dawn Recruit').click();
    expect(deckRows(made.state)).toEqual(['main:3 Plains', 'main:1 Dawn Recruit']);
    expect(made.layer.elements().some((x) => x.classList.contains('de-dialog'))).toBe(false);
    expect(list.entries[0]?.name).toBe('plains');
  });
});

describe('openDeckEditor', () => {
  it('mounts into the host, shows the database for a new deck, and unmounts', async () => {
    const host = document.createElement('div');
    const store = createMemoryStore();
    let closed = 0;
    const close = openDeckEditor(host, { index: testIndex(), store, onClose: () => (closed += 1), timers: manualTimers() });
    await flush();
    const root = asFake(host).find('editor', (x) => x.classList.contains('de'));
    expect(root.dataset.readyMs).toBeDefined();
    expect(root.elements().filter((x) => x.classList.contains('de-tab') && x.getAttribute('aria-selected') === 'true').map((x) => x.textContent)).toEqual(['Cards', 'Visual Database Display']);
    expect(root.textContent).toContain('Your decks are saved in this browser');
    root.button('← Back').click();
    expect(closed).toBe(1);
    expect(asFake(host).childNodes.length).toBe(0);
    close();
  });

  it('comes back to the deck that was open, saved by closing', async () => {
    const store = createMemoryStore();
    const timers = manualTimers();
    const host = document.createElement('div');
    const index = testIndex();
    const close = openDeckEditor(host, { index, store, onClose: () => {}, timers });
    await flush();
    const search = asFake(host).find('search', (x) => x.classList.contains('de-search'));
    search.value = 'plains';
    search.dispatch('input');
    search.dispatch('keydown', key('Enter'));
    search.dispatch('keydown', key('Enter'));
    expect(asFake(host).find('saved', (x) => x.classList.contains('de-saved')).textContent).toBe('Saving…');
    timers.advance(AUTOSAVE_MS);
    await flush();
    expect(asFake(host).find('saved', (x) => x.classList.contains('de-saved')).textContent).toBe('Saved in this browser');
    search.dispatch('keydown', key('Enter'));
    close();
    await flush();
    expect((await createMyDecks(store).list()).map((d) => d.cards)).toEqual([3]);

    const again = document.createElement('div');
    openDeckEditor(again, { index, store, onClose: () => {}, timers });
    await flush();
    const root = asFake(again);
    expect(root.find('total', (x) => x.classList.contains('de-total')).textContent).toBe('3 / 100');
    // A deck with cards opens on its pictures, as in Cockatrice.
    expect(root.elements().filter((x) => x.classList.contains('de-tab') && x.getAttribute('aria-selected') === 'true').map((x) => x.textContent)).toContain('Visual Deck View');
    expect(zoneCount((await createMyDecks(store).load((await createMyDecks(store).list())[0]!.id))!, 'main')).toBe(3);
  });
});

describe('the deck in pictures: selecting a card', () => {
  const opened = () => {
    const made = makeCtx();
    made.state.add(cardNamed('Plains'), MAIN);
    made.state.add(cardNamed('Dawn Recruit'), MAIN);
    // Adding a card selects it; start with nothing selected.
    made.state.setCurrentRow(null);
    const view = new DeckView(made.ctx);
    const dock = new DeckDock(made.ctx);
    const el = asFake(view.element);
    const tiles = () => rowsOf(el, 'de-stack-card');
    const marked = () => tiles().filter((t) => t.classList.contains('current')).length;
    const dockMarked = () => rowsOf(asFake(dock.element), 'de-deck-row').filter((r) => r.classList.contains('current')).length;
    return { ...made, tiles, marked, dockMarked, body: el.find('cards', (x) => x.classList.contains('de-stacks')) };
  };

  it('clicking the selected card again unselects it, here and in the deck list', () => {
    const { state, tiles, marked, dockMarked } = opened();
    tiles()[0]!.dispatch('click', { altKey: false });
    expect([marked(), dockMarked()]).toEqual([1, 1]);
    tiles()[0]!.dispatch('click', { altKey: false });
    expect(state.currentRow).toBeNull();
    expect([marked(), dockMarked()]).toEqual([0, 0]);
  });

  it('keeps the same tiles when the selection changes, so a double click and the keyboard focus survive', () => {
    const { tiles } = opened();
    const [first, second] = tiles();
    first!.dispatch('click', { altKey: false });
    second!.dispatch('click', { altKey: false });
    expect(tiles()[0]).toBe(first);
    expect(tiles()[1]).toBe(second);
    expect(first!.classList.contains('current')).toBe(false);
    expect(second!.classList.contains('current')).toBe(true);
  });

  it('a click on empty space unselects; a click that comes up from a card does not', () => {
    const { state, tiles, body } = opened();
    tiles()[0]!.dispatch('click', { altKey: false });
    body.dispatch('click', { target: tiles()[0] });
    expect(state.currentRow).not.toBeNull();
    body.dispatch('click');
    expect(state.currentRow).toBeNull();
  });
});

describe('the editor and Escape', () => {
  it('unselects the card', async () => {
    const host = document.createElement('div');
    openDeckEditor(host, { index: testIndex(), store: createMemoryStore(), onClose: () => {}, timers: manualTimers() });
    await flush();
    const root = asFake(host).find('editor', (x) => x.classList.contains('de'));
    const search = root.find('search', (x) => x.classList.contains('de-search'));
    search.value = 'plains';
    search.dispatch('input');
    search.dispatch('keydown', key('Enter'));
    root.button('Visual Deck View').click();
    const tile = rowsOf(root, 'de-stack-card')[0]!;
    // The card just added is the selected one.
    expect(tile.classList.contains('current')).toBe(true);
    root.dispatch('keydown', key('Escape'));
    expect(tile.classList.contains('current')).toBe(false);
  });
});
