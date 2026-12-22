// The rules game's parts of the table, as a table feature (nothing at a manual table): the dock with
// the stack and the question being asked, refusals with "Do it anyway", who has priority and whom
// the game waits for on each player's area, clicks and right-clicks on players, the Space key.
import './rules.css';
import type { StackItemView } from '@proxytable/rules';
import { h, setChildren } from '../dom.js';
import { isMenuOpen, openMenu } from '../menus.js';
import { isSettingsOpen } from '../settingsDialog.js';
import { registerTableFeature, type TableParts } from '../tableFeatures.js';
import type { Ui } from '../uiTypes.js';
import { audio } from '../../audio/engine.js';
import type { SlotId } from '../../audio/slots.js';
import { playerMenu } from './cardRules.js';
import type { RulesController } from './controller.js';
import { closeFixPanel, isFixPanelOpen, openFixPanel } from './fixPanel.js';
import { renderPrompt } from './promptPanel.js';
import { setStopsTarget } from './stops.js';
import { manaText, objName, seatName, targetName } from './words.js';

const NOTICE_MS = 6000;

function stackItem(ui: Ui, rules: RulesController, item: StackItemView, top: boolean): HTMLElement {
  const names = rules.names;
  const what = item.kind === 'spell' ? 'Spell' : item.kind === 'triggered' ? 'Trigger' : item.kind === 'manual' ? 'By hand' : 'Ability';
  const targets = item.targets.flat();
  const el = h(
    'li.r-stack-item',
    { dataset: { kind: item.kind, id: item.id }, class: top ? 'top' : '' },
    h(
      'div.r-stack-line',
      null,
      h('span.r-stack-kind', null, what),
      h('span.r-stack-name', null, objName(names, item.id)),
      h('span.r-stack-who', null, seatName(names, item.controller)),
    ),
    item.text ? h('div.r-stack-text', null, item.text) : null,
    targets.length > 0 ? h('div.r-stack-targets', null, '→ ' + targets.map((t) => targetName(names, t)).join(', ')) : null,
    h(
      'div.r-stack-tags',
      null,
      item.x !== null ? h('span.r-tag', null, 'X=' + item.x) : null,
      item.inProgress ? h('span.r-tag.warn', null, 'being cast') : null,
      item.confidence !== 'understood' ? h('span.r-tag', { title: 'The game cannot do all of this by itself: its controller does it with fixes' }, 'by hand') : null,
    ),
  );
  el.addEventListener('mouseenter', () => {
    if (item.source && item.kind === 'spell') ui.showDetails({ iid: item.id, ref: { name: item.source.name, set: '', num: '' }, owner: item.controller, tapped: false, faceDown: false, counters: {}, token: false, commander: false }, 'hand');
  });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (rules.spectator) return;
    openMenu(e.clientX, e.clientY, [
      { header: objName(names, item.id) },
      { label: 'Take it off the stack', action: () => void rules.fix({ op: 'removeStackItem', obj: item.id, to: 'graveyard' }) },
      { label: 'More fixes…', action: () => void openFixPanel(rules, { kind: 'removeStackItem', values: { obj: item.id } }) },
    ]);
  });
  return el;
}

/** Where to show a refusal: above the element the player used, else above the bar. */
function place(el: HTMLElement, anchor: Element | { x: number; y: number } | null, fallback: HTMLElement): void {
  const rect = anchor && 'getBoundingClientRect' in anchor ? anchor.getBoundingClientRect() : null;
  const point = rect && (rect.width > 0 || rect.height > 0) ? { x: rect.left + rect.width / 2, y: rect.top } : anchor && 'x' in anchor ? anchor : null;
  const base = point ?? (() => {
    const r = fallback.getBoundingClientRect();
    return { x: (r.left ?? 0) + (r.width ?? 0) / 2, y: (r.top ?? 0) + 8 };
  })();
  const width = 340;
  el.style.left = Math.max(8, Math.min(base.x - width / 2, (window.innerWidth || 1280) - width - 8)) + 'px';
  el.style.top = Math.max(8, base.y - 12) + 'px';
}

export function createRulesFeature(parts: TableParts, ui: Ui) {
  const rules = ui.rules;
  if (!rules) return {};
  setStopsTarget(rules);
  const stackList = h('ol.r-stack-list');
  const stack = h('section.r-stack', null, h('div.panel-head', null, h('span.panel-title', null, 'The stack'), h('span.muted', null, 'top first')), stackList);
  const promptBox = h('div.r-prompt-box');
  const notice = h('div.r-notice', { role: 'status' });
  const dock = h('section.r-dock', null, stack, promptBox, notice);
  parts.own.insertBefore(dock, parts.own.childNodes[0] ?? null);
  const toast = h('div.r-refusal', { role: 'alert' });
  toast.hidden = true;
  document.body.append(toast);

  let stackKey = '';
  let promptKey = '';
  let shownRefusal: unknown = null;
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  const wired = new WeakSet<object>();

  // Where the player last pressed: a refusal of a drag, a menu or a key shows there.
  let lastPoint: { x: number; y: number } | null = null;
  const onPointer = (e: PointerEvent): void => {
    lastPoint = { x: e.clientX, y: e.clientY };
  };
  document.addEventListener('pointerdown', onPointer, true);
  const offChange = rules.onChange(() => ui.rerender());
  rules.onSound = (slots) => audio().play(slots as SlotId[]);

  const onKey = (e: KeyboardEvent): void => {
    if (e.key !== ' ' && e.key !== 'Enter') return;
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    const target = e.target as { tagName?: string } | null;
    const tag = (target?.tagName ?? '').toLowerCase();
    if (['input', 'textarea', 'select', 'button', 'a'].includes(tag)) return;
    if (isMenuOpen() || isFixPanelOpen() || isSettingsOpen()) return;
    if (!rules.primaryAction()) return;
    e.preventDefault();
    rules.primary(null);
  };
  document.addEventListener('keydown', onKey);

  const renderRefusal = (): void => {
    const r = rules.refusal;
    if (r === shownRefusal) return;
    shownRefusal = r;
    if (!r) {
      toast.hidden = true;
      return;
    }
    const fixOp = r.fix && r.fix.t === 'fix' ? r.fix.op : null;
    toast.replaceChildren(
      h('div.r-refusal-text', null, r.stale ? 'The table changed before that arrived. This is how it is now.' : r.reason),
      h(
        'div.r-prompt-actions',
        null,
        r.fix ? h('button.btn.accent', { type: 'button', onclick: () => void rules.doItAnyway() }, 'Do it anyway') : null,
        !r.stale && !rules.spectator
          ? h(
              'button.btn',
              {
                type: 'button',
                onclick: () => {
                  rules.dismissRefusal();
                  openFixPanel(rules, fixOp ? { kind: fixOp.op, values: { ...fixOp } } : undefined);
                },
              },
              'Fix by hand…',
            )
          : null,
        h('button.btn.small', { type: 'button', onclick: () => rules.dismissRefusal() }, r.stale ? 'OK' : 'Close'),
      ),
    );
    toast.hidden = false;
    const a = r.anchor;
    place(toast, a && 'el' in a ? a.el : (a ?? lastPoint), parts.turnBar);
  };

  const decoratePlayers = (): void => {
    const view = rules.view;
    if (!view) return;
    const draft = rules.draft;
    const cand = draft?.candidates().players ?? new Set<number>();
    const sel = draft?.selected().players ?? new Set<number>();
    for (const p of ui.view.players) {
      const el = p.seat === ui.view.seat ? parts.own : parts.opponentArea(p.seat);
      if (!el) continue;
      const rp = view.players[p.seat];
      el.classList.toggle('r-priority', view.turn.priority === p.seat);
      el.classList.toggle('r-waiting', view.waiting.some((w) => w.seat === p.seat));
      el.classList.toggle('r-flash', rules.seatFlashing(p.seat));
      el.classList.toggle('r-candidate', cand.has(p.seat));
      el.classList.toggle('r-selected', sel.has(p.seat));
      el.classList.toggle('r-out', rp !== undefined && rp.status !== 'playing');
      if (!wired.has(el)) {
        wired.add(el);
        const seat = p.seat;
        el.addEventListener('click', (e: MouseEvent) => {
          const t = e.target as Element | null;
          if (t && typeof t.closest === 'function' && t.closest('.card, button, input, select')) return;
          if (rules.pickPlayer(seat)) ui.rerender();
        });
        el.addEventListener('contextmenu', (e: MouseEvent) => {
          if (e.defaultPrevented) return;
          e.preventDefault();
          openMenu(e.clientX, e.clientY, playerMenu(ui, seat));
        });
      }
      // Pool, poison and how the player stands, beside their name.
      const bits: string[] = [];
      if (rp && rp.pool.length > 0) bits.push('mana ' + manaText(rp.pool.map((u) => u.type)));
      if (rp && rp.status !== 'playing') bits.push(rp.status === 'left' ? 'left the game' : 'lost');
      if (view.turn.priority === p.seat) bits.push('priority');
      const head = p.seat === ui.view.seat ? el.querySelector('.me-panel') : el.querySelector('.opp-head');
      if (head) {
        for (let old = head.querySelector('.r-pstat'); old; old = head.querySelector('.r-pstat')) old.remove();
        if (bits.length > 0) head.append(h('span.r-pstat', { class: rp && rp.status !== 'playing' ? 'out' : '' }, bits.join(' · ')));
      }
    }
  };

  return {
    update(): void {
      const view = rules.view;
      if (!view) return;
      const names = rules.names;
      const sk = JSON.stringify(view.stack) + '|' + names.players.join(',');
      if (sk !== stackKey) {
        stackKey = sk;
        setChildren(stackList, view.stack.map((item, i) => stackItem(ui, rules, item, i === 0)));
      }
      stack.hidden = view.stack.length === 0;
      const draft = rules.draft;
      const pk = view.myPrompt ? view.myPrompt.id + ':' + (draft?.version ?? 0) + ':' + view.v : '';
      if (pk !== promptKey) {
        promptKey = pk;
        const panel = renderPrompt(ui, () => (promptKey = ''));
        setChildren(promptBox, panel ? [panel] : []);
      }
      promptBox.hidden = !view.myPrompt;
      if (rules.notice) {
        notice.textContent = rules.notice;
        notice.hidden = false;
        clearTimeout(noticeTimer);
        const text = rules.notice;
        noticeTimer = setTimeout(() => {
          if (rules.notice === text) rules.notice = null;
          notice.hidden = true;
        }, NOTICE_MS);
      } else notice.hidden = true;
      dock.hidden = stack.hidden && promptBox.hidden && notice.hidden;
      renderRefusal();
      decoratePlayers();
    },
    destroy(): void {
      offChange();
      rules.onSound = null;
      setStopsTarget(null);
      clearTimeout(noticeTimer);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer, true);
      toast.remove();
      closeFixPanel();
    },
  };
}

registerTableFeature(createRulesFeature);
