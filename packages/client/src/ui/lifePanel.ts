// The viewer's name, life total and player counters. Built once and updated in place, so fast clicks
// on − and + are all counted.
import type { PlayerSummary } from '@proxytable/shared';
import { h, setChildren, setText } from './dom.js';
import { counterControl, counterRow, openMenu, type MenuEntry } from './menus.js';
import type { Ui } from './uiTypes.js';
import { commanderDamage, playerCounters, viewerOf } from './viewModel.js';

const PLAYER_COUNTERS = ['poison', 'energy', 'experience'];

type Row = ReturnType<typeof counterControl>;

export class LifePanel {
  readonly element = h('div.me-panel');
  private readonly name = h('span');
  private readonly seat = h('span.seat-tag');
  private readonly value = h('span.life-val');
  private readonly counters = h('div.p-counters');
  private readonly parts: HTMLElement[];
  private readonly none = h('div.muted', null, 'You have no seat at this table.');
  /** By label and counter kind: a row is kept while its counter is. */
  private readonly rows = new Map<string, Row>();

  constructor(private readonly ui: () => Ui) {
    const step = (sign: number) => (e: MouseEvent) => this.ui().send({ t: 'life', delta: sign * (e.shiftKey ? 5 : 1) });
    const more = h(
      'button.btn.small.ghost',
      {
        type: 'button',
        title: 'Poison, energy, experience, commander damage',
        onclick: (e: MouseEvent) => openMenu(e.clientX, e.clientY, counterMenu(this.ui())),
      },
      '+ Counter',
    );
    this.parts = [
      h('div.me-name', null, this.name, this.seat),
      h(
        'div.life',
        { title: 'Life. Shift-click for 5.' },
        h('button.life-btn', { type: 'button', onclick: step(-1), title: 'Lose 1 life (Shift: 5)' }, '−'),
        this.value,
        h('button.life-btn', { type: 'button', onclick: step(1), title: 'Gain 1 life (Shift: 5)' }, '+'),
      ),
      this.counters,
      more,
    ];
  }

  render(me: PlayerSummary | undefined): void {
    if (!me) return setChildren(this.element, [this.none]);
    setText(this.name, me.name);
    setText(this.seat, `Seat ${me.seat + 1}`);
    setText(this.value, String(me.life));
    this.renderCounters(me);
    setChildren(this.element, this.parts);
  }

  private renderCounters(me: PlayerSummary): void {
    const taken = new Map(commanderDamage(me));
    const opponents = this.ui().view.players.filter((p) => p.seat !== me.seat);
    const wanted: { kind: string; label: string; value: number }[] = [
      ...playerCounters(me).map(([kind, value]) => ({ kind, label: kind, value })),
      ...opponents.map((p) => ({ kind: `cmdr:${p.seat}`, label: `cmdr ${p.name}`, value: taken.get(p.seat) ?? 0 })).filter((c) => c.value !== 0),
    ];
    const kept = new Set<string>();
    const elements = wanted.map(({ kind, label, value }) => {
      const key = `${kind} ${label}`;
      kept.add(key);
      let row = this.rows.get(key);
      if (!row) {
        row = counterControl(label, (delta) => this.ui().send({ t: 'counter', iid: null, kind, delta }));
        this.rows.set(key, row);
      }
      row.set(value);
      return row.element;
    });
    for (const key of this.rows.keys()) if (!kept.has(key)) this.rows.delete(key);
    setChildren(this.counters, elements);
  }
}

/** The "+ Counter" menu, with the numbers as they are when it is opened. */
function counterMenu(ui: Ui): MenuEntry[] {
  const me = viewerOf(ui.view);
  if (!me) return [];
  const entries: MenuEntry[] = [{ header: 'Your counters' }];
  const change = (kind: string) => (delta: number) => ui.send({ t: 'counter', iid: null, kind, delta });
  for (const kind of PLAYER_COUNTERS) entries.push({ element: counterRow(kind, me.counters[kind] ?? 0, change(kind)) });
  const opponents = ui.view.players.filter((p) => p.seat !== me.seat);
  if (opponents.length > 0) entries.push({ header: 'Commander damage taken from' });
  for (const opp of opponents) entries.push({ element: counterRow(opp.name, me.counters[`cmdr:${opp.seat}`] ?? 0, change(`cmdr:${opp.seat}`)) });
  return entries;
}
