// Arrows over the table: each attacker to what it attacks, each blocker to what it blocks, and a
// spell or ability on the stack to its targets. arrowsFor is the pure model (which arrows a view
// calls for); ArrowLayer draws them as one SVG over the table that never takes a click.
import type { SeatView, Target } from '@proxytable/rules';
import type { PromptDraft } from './draft.js';

/** One end of an arrow: a card on the table, a player's seat plate, or an item of the stack. */
export type ArrowEnd = { obj: string } | { player: number } | { stack: string };

export interface Arrow {
  kind: 'attack' | 'block' | 'target';
  from: ArrowEnd;
  to: ArrowEnd;
  /** Not declared yet: what the player has picked in the question being answered. */
  planned: boolean;
  /** Drawn heavier: the stack item under the pointer. */
  strong: boolean;
}

const endKey = (e: ArrowEnd): string => ('obj' in e ? 'o:' + e.obj : 'player' in e ? 'p:' + e.player : 's:' + e.stack);
export const arrowKey = (a: Arrow): string => a.kind + '|' + endKey(a.from) + '>' + endKey(a.to);
const endOf = (t: Target): ArrowEnd => ('player' in t ? { player: t.player } : { obj: t.obj });

/**
 * The arrows a view calls for. Combat as declared, then what the viewer is declaring; the targets
 * of the top of the stack, of the item under the pointer (hover) and of the spell being aimed.
 */
export function arrowsFor(view: SeatView, draft: PromptDraft | null = null, hover: string | null = null): Arrow[] {
  const out = new Map<string, Arrow>();
  const add = (a: Arrow): void => {
    const key = arrowKey(a);
    const old = out.get(key);
    // A declared arrow wins over the same one planned; a strong one over a plain one.
    if (!old) out.set(key, a);
    else out.set(key, { ...old, planned: old.planned && a.planned, strong: old.strong || a.strong });
  };
  for (const a of view.combat?.attackers ?? []) if (a.target) add({ kind: 'attack', from: { obj: a.id }, to: endOf(a.target), planned: false, strong: false });
  for (const b of view.combat?.blockers ?? []) for (const id of b.blocking) add({ kind: 'block', from: { obj: b.id }, to: { obj: id }, planned: false, strong: false });
  // What each permanent says of itself, should the combat summary be missing.
  for (const o of view.battlefield) {
    if (o.rules?.attacking) add({ kind: 'attack', from: { obj: o.id }, to: endOf(o.rules.attacking), planned: false, strong: false });
    for (const id of o.rules?.blocking ?? []) add({ kind: 'block', from: { obj: o.id }, to: { obj: id }, planned: false, strong: false });
  }
  const body = draft?.prompt.body;
  if (draft && body?.k === 'attackers') for (const [id, t] of draft.attacks) add({ kind: 'attack', from: { obj: id }, to: endOf(t), planned: true, strong: false });
  if (draft && body?.k === 'blockers') for (const [id, list] of draft.blocks) for (const a of list) add({ kind: 'block', from: { obj: id }, to: { obj: a }, planned: true, strong: false });

  view.stack.forEach((item, i) => {
    const strong = item.id === hover;
    if (i !== 0 && !strong) return;
    for (const t of item.targets.flat()) add({ kind: 'target', from: { stack: item.id }, to: endOf(t), planned: false, strong });
  });
  if (draft && body?.k === 'targets') {
    const from = draft.prompt.for;
    if (from !== null && view.stack.some((s) => s.id === from)) for (const t of draft.chosen.flat()) add({ kind: 'target', from: { stack: from }, to: endOf(t), planned: true, strong: false });
  }
  return [...out.values()];
}

export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

const centre = (b: Box): { x: number; y: number } => ({ x: b.left + b.width / 2, y: b.top + b.height / 2 });

/** Where the line from the middle of a box towards a point leaves the box, a little outside it. */
export function edgePoint(box: Box, towards: { x: number; y: number }, gap = 3): { x: number; y: number } {
  const c = centre(box);
  const dx = towards.x - c.x;
  const dy = towards.y - c.y;
  if (dx === 0 && dy === 0) return c;
  const hw = box.width / 2 + gap;
  const hh = box.height / 2 + gap;
  const scale = Math.min(dx === 0 ? Infinity : hw / Math.abs(dx), dy === 0 ? Infinity : hh / Math.abs(dy));
  return { x: c.x + dx * Math.min(1, scale), y: c.y + dy * Math.min(1, scale) };
}

/** The curve of one arrow between two boxes, as an SVG path: it leaves and arrives at their edges and bows a little. */
export function arrowPath(from: Box, to: Box): string {
  const a = centre(from);
  const b = centre(to);
  const start = edgePoint(from, b, -Math.min(from.width, from.height) * 0.25);
  const end = edgePoint(to, a, 4);
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(46, len * 0.14);
  const mx = (start.x + end.x) / 2 - (dy / len) * bow;
  const my = (start.y + end.y) / 2 + (dx / len) * bow;
  const r = (n: number): string => n.toFixed(1);
  return 'M' + r(start.x) + ' ' + r(start.y) + ' Q' + r(mx) + ' ' + r(my) + ' ' + r(end.x) + ' ' + r(end.y);
}

const SVG = 'http://www.w3.org/2000/svg';
const KINDS = ['attack', 'block', 'target'] as const;

/** The SVG that carries the arrows. It lies over the whole table and takes no pointer events. */
export class ArrowLayer {
  readonly element: SVGSVGElement | null = null;
  private readonly group: SVGGElement | null = null;
  private readonly paths = new Map<string, SVGPathElement>();
  private key = '';

  constructor() {
    if (typeof document.createElementNS !== 'function') return;
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('class', 'r-arrows');
    svg.setAttribute('aria-hidden', 'true');
    const defs = document.createElementNS(SVG, 'defs');
    for (const kind of KINDS) {
      const marker = document.createElementNS(SVG, 'marker');
      marker.setAttribute('id', 'r-arrowhead-' + kind);
      marker.setAttribute('class', 'r-arrowhead ' + kind);
      marker.setAttribute('viewBox', '0 0 10 10');
      marker.setAttribute('refX', '8');
      marker.setAttribute('refY', '5');
      marker.setAttribute('markerWidth', '5');
      marker.setAttribute('markerHeight', '5');
      marker.setAttribute('orient', 'auto-start-reverse');
      const tip = document.createElementNS(SVG, 'path');
      tip.setAttribute('d', 'M0 0 L10 5 L0 10 Z');
      marker.append(tip);
      defs.append(marker);
    }
    const group = document.createElementNS(SVG, 'g');
    svg.append(defs, group);
    this.element = svg;
    this.group = group;
  }

  /** Draws these arrows; box gives where an end is on screen now (null: not shown, the arrow is left out). */
  draw(arrows: readonly Arrow[], box: (end: ArrowEnd) => Box | null, origin: { left: number; top: number }): void {
    const group = this.group;
    if (!group) return;
    const live = new Set<string>();
    let key = '';
    for (const arrow of arrows) {
      const from = box(arrow.from);
      const to = box(arrow.to);
      if (!from || !to) continue;
      const shift = (b: Box): Box => ({ left: b.left - origin.left, top: b.top - origin.top, width: b.width, height: b.height });
      const id = arrowKey(arrow);
      const d = arrowPath(shift(from), shift(to));
      const cls = 'r-arrow ' + arrow.kind + (arrow.planned ? ' planned' : '') + (arrow.strong ? ' strong' : '');
      live.add(id);
      key += id + cls + d + ';';
      let path = this.paths.get(id);
      if (!path) {
        path = document.createElementNS(SVG, 'path');
        path.setAttribute('marker-end', 'url(#r-arrowhead-' + arrow.kind + ')');
        this.paths.set(id, path);
        group.append(path);
      }
      if (path.getAttribute('d') !== d) path.setAttribute('d', d);
      if (path.getAttribute('class') !== cls) path.setAttribute('class', cls);
    }
    if (key === this.key) return;
    this.key = key;
    for (const [id, path] of this.paths) {
      if (live.has(id)) continue;
      path.remove();
      this.paths.delete(id);
    }
  }

  destroy(): void {
    this.element?.remove();
  }
}
