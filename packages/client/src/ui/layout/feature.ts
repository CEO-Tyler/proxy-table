// Resizable panels: drag handles on the borders, sizes as CSS variables on the table, stored in
// prefs. The handles lie over the borders, outside the elements the table redraws.
import './layout.css';
import { onPref } from '../../prefs.js';
import { h } from '../dom.js';
import { registerSettingsSection } from '../settingsDialog.js';
import { registerTableFeature, type TableFeature, type TableParts } from '../tableFeatures.js';
import { computeLayout, fitColumns, LAYOUT_PREF, loadPrefs, moveBoundary, savePrefs, type Layout, type LayoutPrefs, type SizeKey } from './sizes.js';

/** The gap between opponent columns and the padding around them, as in styles.css. */
const OPP_GAP = 6;

interface HandleSpec {
  name: string;
  /** 'x' is a vertical line dragged sideways. */
  axis: 'x' | 'y';
  /** Which way the size grows as the pointer moves right or down. */
  sign: 1 | -1;
  value: () => number;
  range: () => { min: number; max: number };
  /** Set the size, not yet stored. */
  set: (value: number) => void;
  reset: () => void;
}

function createHandle(spec: HandleSpec, commit: () => void): { el: HTMLElement; sync: () => void } {
  const el = h(`div.resize-handle.resize-${spec.axis}`, { title: `${spec.name}: drag to resize, double-click to reset` });
  el.setAttribute('role', 'separator');
  el.setAttribute('aria-orientation', spec.axis === 'x' ? 'vertical' : 'horizontal');
  el.setAttribute('aria-label', spec.name);
  el.tabIndex = 0;

  const sync = (): void => {
    const { min, max } = spec.range();
    el.setAttribute('aria-valuemin', String(Math.round(min)));
    el.setAttribute('aria-valuemax', String(Math.round(max)));
    el.setAttribute('aria-valuenow', String(Math.round(spec.value())));
  };
  const set = (value: number): void => {
    const { min, max } = spec.range();
    spec.set(Math.round(Math.min(Math.max(value, min), max)));
  };

  let drag: { id: number; at: number; from: number; moved: boolean } | null = null;
  const position = (e: PointerEvent): number => (spec.axis === 'x' ? e.clientX : e.clientY);
  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, at: position(e), from: spec.value(), moved: false };
    el.classList.add('active');
  });
  el.addEventListener('pointermove', (e) => {
    if (drag?.id !== e.pointerId) return;
    const delta = position(e) - drag.at;
    if (delta === 0 && !drag.moved) return;
    drag.moved = true;
    set(drag.from + spec.sign * delta);
  });
  const end = (e: PointerEvent): void => {
    if (drag?.id !== e.pointerId) return;
    const { moved } = drag;
    drag = null;
    el.classList.remove('active');
    if (moved) commit();
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('dblclick', () => spec.reset());
  el.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 50 : 10;
    const [back, forward] = spec.axis === 'x' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowUp', 'ArrowDown'];
    const { min, max } = spec.range();
    if (e.key === back) set(spec.value() - spec.sign * step);
    else if (e.key === forward) set(spec.value() + spec.sign * step);
    else if (e.key === 'Home') set(min);
    else if (e.key === 'End') set(max);
    else if (e.key === 'Enter') return spec.reset();
    else return;
    e.preventDefault();
    commit();
  });
  return { el, sync };
}

function createLayout(parts: TableParts): TableFeature {
  const { root, main, side, opponents, turnBar, own } = parts;
  // The tests' stand-in DOM has no CSS to drive.
  if (typeof root.style.setProperty !== 'function') return {};

  let prefs: LayoutPrefs = loadPrefs();
  let layout: Layout;
  /** Pixel widths of the opponent columns. */
  let columns: number[] = [];
  const handles: { sync: () => void }[] = [];
  const columnHandles: { el: HTMLElement; sync: () => void }[] = [];
  const commit = (): void => savePrefs(prefs);

  const areas = (): HTMLElement[] => Array.from(opponents.children).filter((el): el is HTMLElement => el.classList.contains('opp'));

  const applyColumns = (): void => {
    const list = areas();
    const n = list.length;
    const space = Math.max(0, opponents.clientWidth - OPP_GAP * 2 - OPP_GAP * Math.max(0, n - 1));
    const stored = prefs.cols?.[String(n)] ?? list.map(() => 1);
    columns = n > 0 ? fitColumns(stored, space) : [];
    list.forEach((el, i) => (el.style.flexGrow = prefs.cols?.[String(n)] ? String(columns[i]) : ''));

    while (columnHandles.length < n - 1) columnHandles.push(columnHandle(columnHandles.length));
    while (columnHandles.length > Math.max(0, n - 1)) columnHandles.pop()!.el.remove();
    let x = OPP_GAP;
    columnHandles.forEach((handle, i) => {
      x += columns[i]!;
      handle.el.style.left = `${x + OPP_GAP / 2}px`;
      x += OPP_GAP;
      handle.sync();
    });
  };

  const apply = (): void => {
    const room = () => ({
      width: root.clientWidth || window.innerWidth,
      height: root.clientHeight || window.innerHeight,
      turnBar: turnBar.offsetHeight || 40,
      brand: (side.firstElementChild as HTMLElement | null)?.offsetHeight || 28,
    });
    // Width first: it decides how the turn bar wraps, and so how much height the rows get.
    root.style.setProperty('--side-w', `${computeLayout(prefs, room()).side}px`);
    layout = computeLayout(prefs, room());
    const vars: Record<string, number> = {
      '--opp-h': layout.opp,
      '--strip-h': layout.strip,
      '--details-h': layout.details,
      '--art-h': layout.art,
      '--own-card-h': layout.ownCard,
      '--opp-card-h': layout.oppCard,
    };
    for (const [name, px] of Object.entries(vars)) root.style.setProperty(name, `${px}px`);
    for (const handle of handles) handle.sync();
    applyColumns();
  };

  const sizeHandle = (key: SizeKey, name: string, axis: 'x' | 'y', sign: 1 | -1): HTMLElement => {
    const handle = createHandle(
      {
        name,
        axis,
        sign,
        value: () => layout[key],
        range: () => layout.ranges[key],
        set: (value) => {
          prefs = { ...prefs, [key]: value };
          apply();
        },
        reset: () => {
          delete prefs[key];
          commit();
          apply();
        },
      },
      commit,
    );
    handle.el.classList.add(`resize-${key}`);
    handles.push(handle);
    return handle.el;
  };

  function columnHandle(at: number): { el: HTMLElement; sync: () => void } {
    const widthLeft = (): number => columns.slice(0, at + 1).reduce((sum, w) => sum + w, 0);
    const handle = createHandle(
      {
        name: `Opponent column ${at + 1} width`,
        axis: 'x',
        sign: 1,
        // The position of the boundary, measured from the first column's left edge.
        value: widthLeft,
        range: () => {
          const before = widthLeft() - (columns[at] ?? 0);
          const low = moveBoundary(columns, at, -Infinity)[at] ?? 0;
          const high = moveBoundary(columns, at, Infinity)[at] ?? 0;
          return { min: before + low, max: before + high };
        },
        set: (value) => {
          const next = moveBoundary(columns, at, value - widthLeft());
          prefs = { ...prefs, cols: { ...prefs.cols, [String(next.length)]: next } };
          applyColumns();
        },
        reset: () => {
          delete prefs.cols?.[String(columns.length)];
          if (prefs.cols && Object.keys(prefs.cols).length === 0) delete prefs.cols;
          commit();
          apply();
        },
      },
      commit,
    );
    handle.el.classList.add('resize-column');
    main.append(handle.el);
    return handle;
  }

  root.classList.add('pt-layout');
  root.append(sizeHandle('side', 'Side panel width', 'x', -1));
  main.append(sizeHandle('opp', 'Opponents height', 'y', 1));
  own.append(sizeHandle('strip', 'Hand strip height', 'y', -1));
  const details = Array.from(side.children).find((el) => el.classList.contains('zoom'));
  if (details) details.after(sizeHandle('details', 'Card details height', 'y', 1));

  const unsubscribe = onPref(LAYOUT_PREF, () => {
    prefs = loadPrefs();
    apply();
  });
  // Fires for window resizes and for the turn bar wrapping onto another line.
  const observer = new ResizeObserver(() => apply());
  observer.observe(root);
  observer.observe(turnBar);
  apply();

  return {
    update: () => apply(),
    destroy: () => {
      observer.disconnect();
      unsubscribe();
    },
  };
}

registerTableFeature(createLayout);

registerSettingsSection({
  id: 'layout',
  title: 'Layout',
  order: 30,
  render(body) {
    body.append(
      h('p.muted', null, 'Drag the borders between panels to resize them, or focus a border and use the arrow keys. Double-click a border to reset it.'),
      h('div', null, h('button.btn.small', { type: 'button', onclick: () => savePrefs({}) }, 'Reset layout')),
    );
  },
});
