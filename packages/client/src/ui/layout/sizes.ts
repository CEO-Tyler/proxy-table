// The arithmetic of the resizable table: what the player asked for (stored) against what fits this
// window (applied). No DOM here. The stored sizes are never shrunk by a small window, so a layout
// made on a big screen comes back when the big screen does.
import { getPref, setPref } from '../../prefs.js';

export const LAYOUT_PREF = 'layout';

/** The four sizes with a handle of their own, in CSS pixels. */
export type SizeKey = 'side' | 'opp' | 'strip' | 'details';
const SIZE_KEYS: readonly SizeKey[] = ['side', 'opp', 'strip', 'details'];

/** What the player has set. A missing entry means "the default for this window". */
export type LayoutPrefs = Partial<Record<SizeKey, number>> & {
  /** Relative widths of the opponent columns, by how many opponents there are. */
  cols?: Record<string, number[]>;
};

export interface Room {
  /** Size of the whole table. */
  width: number;
  height: number;
  /** Height of the turn bar, which wraps when the play area is narrow. */
  turnBar: number;
  /** Height of the room title row at the top of the side panel. */
  brand: number;
}

export interface Range {
  min: number;
  max: number;
}

export interface Layout {
  side: number;
  opp: number;
  strip: number;
  details: number;
  /** Height of the large card picture in the side panel. */
  art: number;
  /** Card heights on the viewer's battlefield and on the opponents' battlefields. */
  ownCard: number;
  oppCard: number;
  ranges: Record<SizeKey, Range>;
}

export const MIN = { side: 240, main: 640, opp: 96, battlefield: 160, strip: 150, details: 190, column: 180 } as const;
const MAX_SIDE = 720;
/** Side panel space that is not card details: padding, gaps, a little of the mana sources, the log. */
const SIDE_REST = 16 + 24 + 60 + 130;

export const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

/** Keeps only the fields that make sense, whatever was found in storage. */
export function parsePrefs(raw: unknown): LayoutPrefs {
  const out: LayoutPrefs = {};
  if (typeof raw !== 'object' || raw === null) return out;
  const source = raw as Record<string, unknown>;
  const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
  for (const key of SIZE_KEYS) {
    const n = source[key];
    if (positive(n)) out[key] = n;
  }
  if (typeof source.cols === 'object' && source.cols !== null) {
    for (const [count, widths] of Object.entries(source.cols as Record<string, unknown>)) {
      if (Array.isArray(widths) && String(widths.length) === count && widths.every(positive)) (out.cols ??= {})[count] = [...widths];
    }
  }
  return out;
}

export function loadPrefs(): LayoutPrefs {
  return parsePrefs(getPref<object>(LAYOUT_PREF, {}));
}

export function savePrefs(prefs: LayoutPrefs): void {
  setPref(LAYOUT_PREF, Object.keys(prefs).length === 0 ? undefined : prefs);
}

/** Fits the stored sizes (or the defaults) into this window. */
export function computeLayout(prefs: LayoutPrefs, room: Room): Layout {
  const sideMin = Math.min(MIN.side, Math.round(room.width * 0.4));
  const sideRange = { min: sideMin, max: Math.max(sideMin, Math.min(MAX_SIDE, room.width - MIN.main)) };
  const side = clamp(prefs.side ?? 320, sideRange.min, sideRange.max);

  // Rows of the play area. In a window too short for all the minimums, they shrink together.
  const tall = Math.max(0, room.height - room.turnBar);
  const squeeze = Math.min(1, tall / (MIN.opp + MIN.battlefield + MIN.strip));
  const oppMin = Math.floor(MIN.opp * squeeze);
  const bfMin = Math.floor(MIN.battlefield * squeeze);
  const stripMin = Math.floor(MIN.strip * squeeze);
  const opp = clamp(Math.round(prefs.opp ?? tall / 3), oppMin, tall - stripMin - bfMin);
  const strip = clamp(prefs.strip ?? 212, stripMin, tall - opp - bfMin);

  const detailsMax = Math.max(0, room.height - room.brand - SIDE_REST);
  const detailsMin = Math.min(MIN.details, detailsMax);
  const details = clamp(Math.round(prefs.details ?? Math.min(300, room.height * 0.3) + 176), detailsMin, detailsMax);
  // The picture leaves room for the text under it and is never wider than the panel.
  const art = Math.round(Math.max(0, Math.min(details - Math.min(176, details * 0.45), ((side - 16) * 680) / 488)));

  const battlefield = tall - opp - strip;
  const mainWidth = room.width - side;
  const ownCard = Math.round(clamp(Math.min((battlefield - 30) / 2, mainWidth * 0.14), 64, 168));
  const oppCard = Math.round(clamp(opp * 0.26, 44, 112));

  return {
    side,
    opp,
    strip,
    details,
    art,
    ownCard,
    oppCard,
    ranges: {
      side: sideRange,
      // Dragging one row boundary takes from the battlefield only, never from the other row.
      opp: { min: oppMin, max: Math.max(oppMin, tall - strip - bfMin) },
      strip: { min: stripMin, max: Math.max(stripMin, tall - opp - bfMin) },
      details: { min: detailsMin, max: detailsMax },
    },
  };
}

/**
 * Pixel widths of the opponent columns sharing `space`, in proportion to `weights`, none narrower
 * than the minimum (or than an equal share, when even that does not fit).
 */
export function fitColumns(weights: readonly number[], space: number, minimum: number = MIN.column): number[] {
  const floor = Math.min(minimum, space / weights.length);
  const widths = weights.map(() => floor);
  const open = new Set(weights.map((_, i) => i));
  let left = space;
  // Fix every column that would fall under the minimum, then share the rest among the others.
  for (;;) {
    const total = [...open].reduce((sum, i) => sum + weights[i]!, 0);
    const short = [...open].filter((i) => (weights[i]! / total) * left < floor);
    if (short.length === 0) {
      for (const i of open) widths[i] = (weights[i]! / total) * left;
      return widths;
    }
    for (const i of short) {
      open.delete(i);
      left -= floor;
    }
  }
}

/** Moves the boundary between columns `at` and `at + 1` by `delta` pixels; the others stay. */
export function moveBoundary(widths: readonly number[], at: number, delta: number, minimum: number = MIN.column): number[] {
  const out = [...widths];
  const left = out[at];
  const right = out[at + 1];
  if (left === undefined || right === undefined) return out;
  const pair = left + right;
  const floor = Math.min(minimum, pair / 2);
  out[at] = clamp(left + delta, floor, pair - floor);
  out[at + 1] = pair - out[at]!;
  return out;
}
