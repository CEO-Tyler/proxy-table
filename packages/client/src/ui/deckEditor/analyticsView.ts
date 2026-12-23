// The analytics tab: Cockatrice's panels (mana curve, mana base, mana devotion, production against
// devotion) over the deck, and above them what this app adds: the totals, the Commander deck check
// and how much of the deck the rules engine plays by itself.
//
// The panels, their options, their numbers and their colours follow Cockatrice
// (https://github.com/Cockatrice/Cockatrice, licensed GPL-2.0):
//   cockatrice/src/interface/widgets/deck_analytics/deck_analytics_widget.cpp
//   cockatrice/src/interface/widgets/deck_analytics/analytics_panel_widget_registrar.cpp and the panels beside it
//   (mana_curve, mana_base, mana_devotion, mana_distribution)
import { MANA_LETTERS, analyzeDeck, deckStats, type CardRef, type Color, type CurveGroup, type DeckAnalysis, type ManaLetter, CURVE_GROUPS } from '@proxytable/shared';
import type { IndexCard } from '../../data/cardIndex.js';
import { h, setChildren } from '../dom.js';
import { plural, select, type EditorCtx } from './kit.js';
import { commandersOf } from './model.js';
import { READ_WORDS, readGroup, type DeckReading, type ReadGroup } from './rulesRead.js';
import type { EditorPrefs } from './state.js';

export const PANEL_TYPES = ['Mana Base', 'Mana Curve', 'Mana Devotion', 'Mana Production + Devotion'] as const;
const DISPLAYS = ['pie', 'bar', 'combinedBar'] as const;
type Panel = EditorPrefs['panels'][number];

const rgb = (r: number, g: number, b: number): string => 'rgb(' + r + ' ' + g + ' ' + b + ')';
/** Cockatrice's colours for the curve's categories. */
const CATEGORY_COLORS: Record<string, string> = {
  W: rgb(245, 245, 220), U: rgb(80, 140, 255), B: rgb(60, 60, 60), R: rgb(220, 60, 50), G: rgb(70, 160, 70),
  Creature: rgb(70, 130, 180), Instant: rgb(138, 43, 226), Sorcery: rgb(199, 21, 133), Enchantment: rgb(218, 165, 32), Artifact: rgb(169, 169, 169), Planeswalker: rgb(210, 105, 30), Land: rgb(110, 80, 50),
};
/** Any other category gets a colour from its name, the same every time. */
function categoryColor(name: string): string {
  const known = CATEGORY_COLORS[name];
  if (known) return known;
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return 'hsl(' + (hash % 360) + ' 55% 55%)';
}
/** Cockatrice's colours for the mana symbols in the bar and pie charts. */
const MANA_COLORS: Record<ManaLetter, string> = { W: rgb(248, 231, 185), U: rgb(14, 104, 171), B: rgb(21, 11, 0), R: rgb(211, 32, 42), G: rgb(0, 115, 62), C: rgb(150, 150, 150) };
/** And for the combined bar. */
const COMBINED_COLORS: Record<ManaLetter, string> = { R: rgb(220, 30, 30), G: rgb(40, 170, 40), U: rgb(40, 90, 200), W: rgb(235, 235, 230), B: rgb(30, 30, 30), C: rgb(128, 128, 128) };

const round = (n: number, digits = 2): string => n.toFixed(digits);

export class AnalyticsView {
  readonly element: HTMLElement;
  private readonly ours = h('div.de-an-ours');
  private readonly panels = h('div.de-an-panels');
  private readonly offs: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private visible = false;

  constructor(private readonly ctx: EditorCtx) {
    const { state } = ctx;
    const include = h('input', { type: 'checkbox', checked: state.prefs.includeSideboard });
    include.addEventListener('change', () => {
      state.setPref('includeSideboard', include.checked);
      this.draw();
    });
    const add = h('select.de-select', { 'aria-label': 'Add Panel' }, h('option', { value: '' }, 'Add Panel…'), ...PANEL_TYPES.map((t) => h('option', { value: t }, t)));
    add.addEventListener('change', () => {
      if (add.value === '') return;
      this.setPanels([...state.prefs.panels, { type: add.value, option: add.value === 'Mana Curve' ? 'type' : 'combinedBar' }]);
      add.value = '';
    });
    const reset = h('button.btn.mini', { type: 'button', title: 'Back to the three panels Cockatrice starts with', onclick: () => this.setPanels([{ type: 'Mana Curve', option: 'type' }, { type: 'Mana Base', option: 'combinedBar' }, { type: 'Mana Devotion', option: 'combinedBar' }]) }, 'Load Layout: default');
    this.element = h(
      'section.de-analytics',
      { 'aria-label': 'Deck Analytics' },
      h('div.de-db-tools', null, add, reset, h('label.de-inline', { title: 'Count every zone of the deck, not only the main deck' }, include, 'Include Sideboard')),
      h('div.de-an-scroll', null, this.ours, this.panels),
    );
    this.offs.push(state.onDeck(() => this.schedule()));
  }

  /** The tab was shown or hidden: nothing is worked out while it is hidden. */
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (visible) this.draw();
  }

  private schedule(): void {
    if (!this.visible) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.draw();
    }, 120);
  }

  private setPanels(panels: Panel[]): void {
    this.ctx.state.setPref('panels', panels);
    this.draw();
  }

  /** The cards the numbers are about: the main deck (with the commanders), or every zone. */
  private counted(): { card: IndexCard; count: number }[] {
    const { state } = this.ctx;
    const all = state.prefs.includeSideboard;
    return state.deck.entries.flatMap((entry) => {
      if (!all && entry.zone !== 'main' && entry.zone !== 'commander') return [];
      const card = state.cardOf(entry);
      return card ? [{ card, count: entry.count }] : [];
    });
  }

  draw(): void {
    const { state } = this.ctx;
    const entries = this.counted();
    const analysis = analyzeDeck(entries);
    this.drawOurs(entries, analysis);
    const panels = state.prefs.panels;
    setChildren(
      this.panels,
      panels.length === 0 ? [h('p.de-dim', null, 'No panels. Choose one under “Add Panel”.')] : panels.map((panel, i) => this.panel(panel, i, analysis)),
    );
  }

  // ---- ours: totals, deck check, rules coverage ----

  private reading(): DeckReading {
    const { state } = this.ctx;
    const ref = (e: { name: string; set: string; num: string }): CardRef => ({ name: e.name, set: e.set, num: e.num });
    const commanders = commandersOf(state.deck).map(ref);
    const cards = state.deck.entries.filter((e) => e.zone === 'main').flatMap((e) => Array.from({ length: Math.min(e.count, 250) }, () => ref(e)));
    return this.ctx.reader.deck({ commanders, cards });
  }

  private drawOurs(entries: { card: IndexCard; count: number }[], analysis: DeckAnalysis): void {
    const { state } = this.ctx;
    const identity = [...new Set(commandersOf(state.deck).flatMap((c) => state.cardOf(c)?.colorIdentity ?? []))] as Color[];
    const stats = deckStats(entries, identity.length > 0 ? identity : undefined);
    const tile = (label: string, value: string, note = ''): HTMLElement => h('div.de-stat', null, h('span.de-stat-value', null, value), h('span.de-stat-label', null, label), note ? h('span.de-stat-note', null, note) : null);
    const tiles = h(
      'div.de-stats',
      null,
      tile('cards', String(stats.cards)),
      tile('lands', String(stats.lands), stats.cards > 0 ? Math.round((stats.lands / stats.cards) * 100) + '%' : ''),
      tile('average mana value', round(stats.avgManaValueNonland), 'without lands'),
      tile('average mana value', round(stats.avgManaValue), 'with lands'),
    );
    const letters = MANA_LETTERS.filter((c) => c !== 'C');
    const colourRows = letters.filter((c) => analysis.devotionPips[c] > 0 || stats.landSources[c] > 0).map((c) =>
      h(
        'tr',
        null,
        h('th', { scope: 'row' }, h('span.mana-cost', null, h('span.pip', { dataset: { c } }, c))),
        h('td', null, String(analysis.devotionPips[c])),
        h('td', null, String(analysis.devotionCards[c])),
        h('td', null, String(stats.landSources[c])),
        h('td', null, String(stats.otherSources[c])),
      ),
    );
    const colours =
      colourRows.length === 0
        ? null
        : h(
            'table.de-table',
            null,
            h('caption', null, 'Colours asked for against colours made'),
            h('thead', null, h('tr', null, h('th', null, ''), h('th', null, 'Symbols in costs'), h('th', null, 'Cards asking'), h('th', null, 'Lands making it'), h('th', null, 'Other sources'))),
            h('tbody', null, ...colourRows),
          );
    const types = [...analysis.curveBy.type].map(([name, cells]) => [name, [...cells.values()].reduce((sum, c) => sum + c.count, 0)] as const).sort((a, b) => b[1] - a[1]);
    const typeLine = types.length === 0 ? null : h('p.de-types', null, ...types.flatMap(([name, n], i) => [i > 0 ? ' · ' : '', h('span', null, h('strong', null, String(n)), ' ' + name)]));

    let check: HTMLElement;
    let coverage: HTMLElement;
    try {
      const reading = this.reading();
      check = this.deckCheck(reading);
      coverage = this.coverage(reading);
    } catch (error) {
      check = h('p.de-dim', null, 'The deck check could not run: ' + (error instanceof Error ? error.message : String(error)));
      coverage = h('span');
    }
    setChildren(this.ours, [tiles, ...(typeLine ? [typeLine] : []), ...(colours ? [colours] : []), check, coverage]);
  }

  /** The Commander deck check: advice in plain words, never in the way of saving or playing. */
  private deckCheck(reading: DeckReading): HTMLElement {
    const { state } = this.ctx;
    const lines = [...reading.warnings];
    if (reading.missing.length > 0) lines.push(plural(reading.missing.length, 'card is', 'cards are') + ' not in your card database: ' + reading.missing.join(', ') + '.');
    const title = h('h3', null, 'Commander deck check');
    if (state.deck.entries.length === 0) return h('section.de-check', null, title, h('p.de-dim', null, 'Add cards and the check appears here.'));
    if (lines.length === 0) return h('section.de-check.ok', null, title, h('p', null, 'No problems found for Commander.'));
    return h('section.de-check.warn', null, title, h('p.de-dim', null, plural(lines.length, 'thing') + ' to look at. This is only advice: the deck is saved and can be played as it is.'), h('ul', null, ...lines.map((line) => h('li', null, line))));
  }

  private coverage(reading: DeckReading): HTMLElement {
    const groups: ReadGroup[] = ['auto', 'part', 'hand'];
    const total = groups.reduce((sum, g) => sum + reading.counts[g], 0);
    const title = h('h3', null, 'In a rules game');
    if (total === 0) return h('section.de-coverage', null, title, h('p.de-dim', null, 'Add cards to see how many the game plays by itself.'));
    const line = groups.map((g) => reading.counts[g] + ' ' + READ_WORDS[g]).join(', ');
    const bar = h('div.de-meter', { role: 'img', 'aria-label': line }, ...groups.filter((g) => reading.counts[g] > 0).map((g) => h('span', { dataset: { group: g }, style: { flexGrow: String(reading.counts[g]) } })));
    const lists = groups.filter((g) => reading.counts[g] > 0).map((g) => {
      const cards = reading.cards.filter((c) => readGroup(c) === g);
      const details = h(
        'details.de-coverage-part',
        { open: g === 'hand' },
        h('summary', null, h('span.de-dot', { dataset: { group: g }, 'aria-hidden': 'true' }), plural(cards.length, 'card') + ' ' + READ_WORDS[g]),
        h('ul', null, ...cards.map((c) => h('li', null, h('button.de-link', { type: 'button', title: 'Show how the game reads ' + c.name, onclick: () => this.ctx.state.show({ name: c.name, set: '', num: '' }) }, c.name)))),
      );
      return details;
    });
    return h('section.de-coverage', null, title, h('p', null, line + '.'), bar, ...lists);
  }

  // ---- Cockatrice's panels ----

  private panel(panel: Panel, index: number, analysis: DeckAnalysis): HTMLElement {
    const { state } = this.ctx;
    const change = (next: Panel): void => this.setPanels(state.prefs.panels.map((p, i) => (i === index ? next : p)));
    const remove = h('button.btn.mini', { type: 'button', title: 'Remove Panel', 'aria-label': 'Remove the panel ' + panel.type, onclick: () => this.setPanels(state.prefs.panels.filter((_, i) => i !== index)) }, '×');
    const config: HTMLElement[] = [];
    let body: HTMLElement;
    if (panel.type === 'Mana Curve') {
      const group = (CURVE_GROUPS as readonly string[]).includes(panel.option) ? (panel.option as CurveGroup) : 'type';
      const tick = (label: string, on: boolean, set: (on: boolean) => void): HTMLElement => {
        const box = h('input', { type: 'checkbox', checked: on });
        box.addEventListener('change', () => set(box.checked));
        return h('label.de-inline', null, box, label);
      };
      config.push(
        h('label.de-inline', null, 'Group By:', select('Group By', CURVE_GROUPS, group, (value) => change({ ...panel, option: value }))),
        tick('Show main bar row', panel.hideMain !== true, (on) => change({ ...panel, hideMain: !on })),
        tick('Show per-category rows', panel.hideRows !== true, (on) => change({ ...panel, hideRows: !on })),
      );
      body = manaCurve(analysis, group, panel.hideMain !== true, panel.hideRows !== true);
    } else {
      const display = (DISPLAYS as readonly string[]).includes(panel.option) ? (panel.option as (typeof DISPLAYS)[number]) : 'combinedBar';
      if (panel.type !== 'Mana Production + Devotion') config.push(h('label.de-inline', null, 'Display type:', select('Display type', DISPLAYS, display, (value) => change({ ...panel, option: value }))));
      if (panel.type === 'Mana Base') body = manaChart(analysis.productionPips, analysis.productionCards, display);
      else if (panel.type === 'Mana Devotion') body = manaChart({ ...analysis.devotionPips, C: 0 }, { ...analysis.devotionCards, C: 0 }, display);
      else body = productionAndDevotion(analysis);
    }
    return h('section.de-an-panel', null, h('header', null, h('h3', null, panel.type), h('div.de-an-config', null, ...config), remove), body);
  }

  dispose(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    for (const off of this.offs) off();
  }
}

/** The mana curve: a stacked bar per mana value, then a row of bars per category. */
export function manaCurve(analysis: DeckAnalysis, group: CurveGroup, showMain: boolean, showRows: boolean): HTMLElement {
  if (analysis.totalCards === 0) return h('p.de-dim', null, 'No cards to chart yet.');
  const values = [...analysis.manaCurve.keys()];
  const max = Math.max(0, ...values);
  const tallest = Math.max(1, ...analysis.manaCurve.values());
  const categories = [...analysis.curveBy[group].keys()].sort();
  const columns = Array.from({ length: max + 1 }, (_, mv) => mv);
  const out: HTMLElement[] = [];
  if (showMain) {
    out.push(
      h(
        'div.de-curve',
        { role: 'img', 'aria-label': 'Mana curve: ' + columns.map((mv) => (analysis.manaCurve.get(mv) ?? 0) + ' at ' + mv).join(', ') },
        ...columns.map((mv) => {
          const total = analysis.manaCurve.get(mv) ?? 0;
          const segments = categories.flatMap((category) => {
            const cell = analysis.curveBy[group].get(category)?.get(mv);
            if (!cell || cell.count === 0) return [];
            const names = [...new Set(cell.cards)].join('\n');
            return [h('span.de-curve-seg', { title: category + ': ' + plural(cell.count, 'card') + '\n\n' + names, style: { height: (cell.count / tallest) * 100 + '%', background: categoryColor(category) } })];
          });
          return h('div.de-curve-col', null, h('span.de-curve-n', null, total > 0 ? String(total) : ''), h('div.de-curve-bar', null, ...segments), h('span.de-curve-mv', null, String(mv)));
        }),
      ),
    );
  }
  if (showRows) {
    out.push(
      h(
        'table.de-table.de-curve-rows',
        null,
        h('thead', null, h('tr', null, h('th', null, group), ...columns.map((mv) => h('th', null, String(mv))), h('th', null, 'All'))),
        h(
          'tbody',
          null,
          ...categories.map((category) => {
            const cells = analysis.curveBy[group].get(category);
            let sum = 0;
            const tds = columns.map((mv) => {
              const cell = cells?.get(mv);
              sum += cell?.count ?? 0;
              return h('td', cell ? { title: category + ': ' + plural(cell.count, 'card') + '\n\n' + [...new Set(cell.cards)].join('\n') } : null, cell ? String(cell.count) : '');
            });
            return h('tr', null, h('th', { scope: 'row' }, h('span.de-swatch', { style: { background: categoryColor(category) } }), category === '' ? '(none)' : category), ...tds, h('td', null, String(sum)));
          }),
        ),
      ),
    );
  }
  return h('div.de-curve-wrap', null, ...out);
}

/** Mana base or devotion as a pie, as bars, or as one combined bar. */
export function manaChart(pips: Record<ManaLetter, number>, cards: Record<ManaLetter, number>, display: 'pie' | 'bar' | 'combinedBar'): HTMLElement {
  const letters = MANA_LETTERS.filter((c) => pips[c] > 0);
  const total = letters.reduce((sum, c) => sum + pips[c], 0);
  if (total === 0) return h('p.de-dim', null, 'Nothing to chart yet.');
  const symbol = (c: ManaLetter): HTMLElement => h('span.mana-cost', null, h('span.pip', { dataset: { c } }, c));
  const percent = (c: ManaLetter): string => round((pips[c] / total) * 100, 1);
  const legend = h('ul.de-legend', null, ...letters.map((c) => h('li', null, symbol(c), ' ' + pips[c] + ' (' + cards[c] + ')')));
  if (display === 'bar') {
    const most = Math.max(...letters.map((c) => pips[c]));
    return h(
      'div.de-bars',
      null,
      ...letters.map((c) =>
        h('div.de-bar-row', { title: c + ': ' + plural(cards[c], 'card') + ' (' + percent(c) + '%)' }, symbol(c), h('div.de-bar-track', null, h('span.de-hbar', { style: { width: (pips[c] / most) * 100 + '%', background: MANA_COLORS[c] } })), h('span.de-bar-label', null, pips[c] + ' (' + cards[c] + ')')),
      ),
    );
  }
  if (display === 'pie') {
    let at = 0;
    const stops = letters.map((c) => {
      const from = at;
      at += (pips[c] / total) * 100;
      return MANA_COLORS[c] + ' ' + from + '% ' + at + '%';
    });
    return h('div.de-pie-wrap', null, h('div.de-pie', { role: 'img', 'aria-label': letters.map((c) => c + ' ' + percent(c) + '%').join(', '), style: { background: 'conic-gradient(' + stops.join(', ') + ')' } }), legend);
  }
  return h(
    'div.de-combined-wrap',
    null,
    h('div.de-combined', { role: 'img', 'aria-label': letters.map((c) => c + ' ' + percent(c) + '%').join(', ') }, ...letters.map((c) => h('span', { title: c + ': ' + plural(cards[c], 'card') + ' (' + percent(c) + '%)', style: { flexGrow: String(pips[c]), background: COMBINED_COLORS[c] } }))),
    legend,
  );
}

/** For each colour: what the costs ask for beside what the deck can make. */
export function productionAndDevotion(analysis: DeckAnalysis): HTMLElement {
  const letters = MANA_LETTERS.filter((c) => analysis.productionPips[c] > 0 || (c !== 'C' && analysis.devotionPips[c] > 0));
  if (letters.length === 0) return h('p.de-dim', null, 'Nothing to chart yet.');
  const most = Math.max(1, ...letters.flatMap((c) => [analysis.productionPips[c], c === 'C' ? 0 : analysis.devotionPips[c]]));
  return h(
    'div.de-bars',
    null,
    ...letters.map((c) => {
      const devotion = c === 'C' ? 0 : analysis.devotionPips[c];
      const devotionCards = c === 'C' ? 0 : analysis.devotionCards[c];
      return h(
        'div.de-bar-row.double',
        null,
        h('span.mana-cost', null, h('span.pip', { dataset: { c } }, c)),
        h(
          'div.de-bar-pair',
          null,
          h('div.de-bar-track', null, h('span.de-hbar', { style: { width: (devotion / most) * 100 + '%', background: MANA_COLORS[c] } }), h('span.de-bar-text', null, devotion + ' pips (' + devotionCards + ' cards)')),
          h('div.de-bar-track', null, h('span.de-hbar.made', { style: { width: (analysis.productionPips[c] / most) * 100 + '%', background: MANA_COLORS[c] } }), h('span.de-bar-text', null, analysis.productionPips[c] + ' mana (' + analysis.productionCards[c] + ' cards)')),
        ),
      );
    }),
  );
}
