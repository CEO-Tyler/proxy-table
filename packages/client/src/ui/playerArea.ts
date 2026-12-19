// Player areas: the viewer's own (battlefield rows, piles, life and counters) and the summarized
// areas of up to three opponents (battlefield visible, hand and library as counts).
import type { CardView, PlayerSummary, PublicZone } from '@proxytable/shared';
import { LIMITS } from '@proxytable/shared';
import { dropZone } from './cards.js';
import { h, setChildren, setText } from './dom.js';
import { counterRow, numberField, openMenu, type MenuEntry } from './menus.js';
import type { Ui } from './uiTypes.js';
import { commanderDamage, groupBattlefield, playerCounters, playerName, viewerOf } from './viewModel.js';

const PLAYER_COUNTERS = ['poison', 'energy', 'experience'];

/** One of the viewer's piles: a label, a count, and any cards shown on top of it. */
class Pile {
  readonly label: HTMLElement;
  private readonly count = h('span.pile-count');

  constructor(
    private readonly element: HTMLElement,
    name: string,
    private readonly back: HTMLElement[] = [],
  ) {
    this.label = h('span.pile-label', null, name);
  }

  show(size: number, cards: readonly HTMLElement[]): void {
    setText(this.count, String(size));
    setChildren(this.element, [...this.back, this.label, this.count, ...cards]);
  }
}

export class OwnArea {
  readonly element: HTMLElement;
  private readonly others = h('div.bf-row.others');
  private readonly lands = h('div.bf-row.lands');
  private readonly bf: HTMLElement;
  private readonly panel = h('div.me-panel');
  private readonly library = h('div.pile.library', { title: 'Library: click for draw, shuffle, scry, search, mill' });
  private readonly graveyard = h('div.pile', { title: 'Graveyard: click to look through it' });
  private readonly exile = h('div.pile', { title: 'Exile: click to look through it' });
  private readonly command = h('div.pile.command', { title: 'Command zone' });
  readonly handCards = h('div.hand-cards');
  readonly handBar = h('div.hand-bar');
  private readonly piles: Record<'library' | 'graveyard' | 'exile' | 'command', Pile>;

  constructor(private readonly ui: () => Ui) {
    this.bf = h('div.bf', null, this.others, this.lands);
    dropZone(this.bf, 'battlefield', ui);
    dropZone(this.handCards, 'hand', ui);
    dropZone(this.library, 'library', ui);
    dropZone(this.graveyard, 'graveyard', ui);
    dropZone(this.exile, 'exile', ui);
    dropZone(this.command, 'command', ui);
    this.library.addEventListener('click', (e) => openMenu(e.clientX, e.clientY, libraryMenu(this.ui())));
    this.library.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      openMenu(e.clientX, e.clientY, libraryMenu(this.ui()));
    });
    this.graveyard.addEventListener('click', () => this.ui().openPile(this.ui().view.seat, 'graveyard'));
    this.exile.addEventListener('click', () => this.ui().openPile(this.ui().view.seat, 'exile'));
    const piles = h('div.piles', null, this.library, this.graveyard, this.exile, this.command);
    this.piles = {
      library: new Pile(this.library, 'Library', [h('div.card-back.pile-back', null, h('span', null, 'PT'))]),
      graveyard: new Pile(this.graveyard, 'Graveyard'),
      exile: new Pile(this.exile, 'Exile'),
      command: new Pile(this.command, 'Command'),
    };
    // The command pile shows its cards on the table; its label opens the viewer.
    this.piles.command.label.classList.add('link');
    this.piles.command.label.addEventListener('click', () => this.ui().openPile(this.ui().view.seat, 'command'));
    this.element = h(
      'section.me',
      null,
      this.bf,
      h('div.me-bottom', null, this.panel, h('div.hand', null, this.handBar, this.handCards), piles),
    );
  }

  render(): void {
    const ui = this.ui();
    const me = viewerOf(ui.view);
    if (!me) {
      this.panel.replaceChildren(h('div.muted', null, 'You have no seat at this table.'));
      return;
    }
    const rows = groupBattlefield(me.zones.battlefield, ui.index);
    setChildren(this.others, rows.others.map((c) => ui.card('main', c, 'battlefield')));
    setChildren(this.lands, rows.lands.map((c) => ui.card('main', c, 'battlefield')));
    this.bf.classList.toggle('empty', me.zones.battlefield.length === 0);

    this.piles.library.show(me.libraryCount, []);
    for (const zone of ['graveyard', 'exile'] as const) {
      const cards = me.zones[zone];
      this.piles[zone].show(cards.length, cards.slice(-1).map((c) => ui.card('pile', c, zone, { small: true })));
    }
    this.piles.command.show(me.zones.command.length, me.zones.command.map((c) => ui.card('main', c, 'command', { small: true })));

    this.panel.replaceChildren(...lifePanel(ui, me));
  }
}

function lifePanel(ui: Ui, me: PlayerSummary): HTMLElement[] {
  const step = (sign: number) => (e: MouseEvent) => ui.send({ t: 'life', delta: sign * (e.shiftKey ? 5 : 1) });
  const out: HTMLElement[] = [
    h('div.me-name', null, me.name, h('span.seat-tag', null, `Seat ${me.seat + 1}`)),
    h(
      'div.life',
      { title: 'Life. Shift-click for 5.' },
      h('button.life-btn', { type: 'button', onclick: step(-1), title: 'Lose 1 life (Shift: 5)' }, '−'),
      h('span.life-val', null, String(me.life)),
      h('button.life-btn', { type: 'button', onclick: step(1), title: 'Gain 1 life (Shift: 5)' }, '+'),
    ),
  ];
  const counters = h('div.p-counters');
  for (const [kind, n] of playerCounters(me)) {
    counters.append(counterRow(kind, n, (delta) => ui.send({ t: 'counter', iid: null, kind, delta })));
  }
  const opponents = ui.view.players.filter((p) => p.seat !== me.seat);
  const taken = new Map(commanderDamage(me));
  for (const opp of opponents) {
    const n = taken.get(opp.seat) ?? 0;
    if (n !== 0) counters.append(counterRow(`cmdr ${opp.name}`, n, (delta) => ui.send({ t: 'counter', iid: null, kind: `cmdr:${opp.seat}`, delta })));
  }
  out.push(counters);
  out.push(
    h(
      'button.btn.small.ghost',
      {
        type: 'button',
        title: 'Poison, energy, experience, commander damage',
        onclick: (e: MouseEvent) => openMenu(e.clientX, e.clientY, playerCounterMenu(ui, me)),
      },
      '+ Counter',
    ),
  );
  return out;
}

function playerCounterMenu(ui: Ui, me: PlayerSummary): MenuEntry[] {
  const entries: MenuEntry[] = [{ header: 'Your counters' }];
  const change = (kind: string) => (delta: number) => ui.send({ t: 'counter', iid: null, kind, delta });
  for (const kind of PLAYER_COUNTERS) entries.push({ element: counterRow(kind, me.counters[kind] ?? 0, change(kind)) });
  const opponents = ui.view.players.filter((p) => p.seat !== me.seat);
  if (opponents.length > 0) entries.push({ header: 'Commander damage taken from' });
  for (const opp of opponents) entries.push({ element: counterRow(opp.name, me.counters[`cmdr:${opp.seat}`] ?? 0, change(`cmdr:${opp.seat}`)) });
  return entries;
}

function libraryMenu(ui: Ui): MenuEntry[] {
  const me = viewerOf(ui.view);
  const size = me?.libraryCount ?? 0;
  const n = numberField('N =', 1, 1, Math.max(1, Math.min(size, 99)));
  const empty = size === 0;
  return [
    { header: `Library · ${size}` },
    { label: 'Draw a card', disabled: empty, action: () => ui.send({ t: 'draw', n: 1 }) },
    { element: n.element },
    { label: 'Draw N', disabled: empty, action: () => ui.send({ t: 'draw', n: Math.min(n.value(), LIMITS.maxDraw) }) },
    { label: 'Look at the top N (scry)', disabled: empty, action: () => ui.send({ t: 'look', n: n.value() }) },
    { label: 'Mill N to graveyard', disabled: empty, action: () => ui.send({ t: 'mill', n: n.value(), to: 'graveyard' }) },
    { label: 'Mill N to exile', disabled: empty, action: () => ui.send({ t: 'mill', n: n.value(), to: 'exile' }) },
    { separator: true },
    { label: 'Search the library', disabled: empty, action: () => ui.send({ t: 'look', n: 'all' }) },
    { label: 'Shuffle', disabled: empty, action: () => ui.send({ t: 'shuffle' }) },
  ];
}

export class OpponentArea {
  readonly element: HTMLElement;
  private readonly head = h('div.opp-head');
  private readonly others = h('div.bf-row.others');
  private readonly lands = h('div.bf-row.lands');
  private readonly piles = h('div.opp-piles');
  private readonly revealed = h('div.opp-revealed');

  constructor(private readonly ui: () => Ui) {
    this.element = h('section.opp', null, this.head, h('div.opp-body', null, h('div.bf.small', null, this.others, this.lands), this.piles), this.revealed);
  }

  render(p: PlayerSummary): void {
    const ui = this.ui();
    const active = ui.view.turn?.activeSeat === p.seat;
    this.element.classList.toggle('active', active);
    this.element.classList.toggle('offline', !p.connected);

    const stats: (HTMLElement | null)[] = [
      h('span.opp-name', null, p.name),
      p.connected ? null : h('span.offline-tag', { title: 'This player lost their connection. Their seat and cards are kept.' }, 'disconnected'),
      active ? h('span.active-tag', null, 'active') : null,
      h('span.spacer'),
      h('span.stat.life-small', { title: 'Life' }, `♥ ${p.life}`),
      h('span.stat', { title: 'Cards in hand' }, `✋ ${p.handCount}`),
      h('span.stat', { title: 'Cards in library' }, `▤ ${p.libraryCount}`),
    ];
    for (const [kind, n] of playerCounters(p)) stats.push(h('span.stat', { title: kind }, `${kind} ${n}`));
    for (const [from, n] of commanderDamage(p)) stats.push(h('span.stat.cmdr', { title: `Commander damage taken from ${playerName(ui.view, from)}` }, `⚔ ${playerName(ui.view, from)} ${n}`));
    if (!ui.view.started) stats.push(h('span.stat', null, p.hasDeck ? 'deck ready' : 'no deck yet'));
    this.head.replaceChildren(...stats.filter((s): s is HTMLElement => s !== null));

    const rows = groupBattlefield(p.zones.battlefield, ui.index);
    setChildren(this.others, rows.others.map((c) => ui.card('opp', c, 'battlefield', { small: true })));
    setChildren(this.lands, rows.lands.map((c) => ui.card('opp', c, 'battlefield', { small: true })));

    const pileButton = (zone: PublicZone, label: string): HTMLElement =>
      h('button.opp-pile', { type: 'button', title: `Look at ${p.name}'s ${label.toLowerCase()}`, onclick: () => this.ui().openPile(p.seat, zone) }, `${label} ${p.zones[zone].length}`);
    setChildren(this.piles, [
      pileButton('graveyard', 'Graveyard'),
      pileButton('exile', 'Exile'),
      pileButton('command', 'Command'),
      ...p.zones.command.map((c) => ui.card('opp', c, 'command', { small: true })),
    ]);

    const shown = ui.view.revealed.filter((r) => r.owner === p.seat);
    this.revealed.hidden = shown.length === 0;
    setChildren(this.revealed, shown.length === 0 ? [] : [h('span.reveal-label', null, 'Revealed'), ...shown.map((r) => ui.card('reveal', r.card, 'hand', { small: true }))]);
  }
}
