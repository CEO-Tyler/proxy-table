// What a cosmetic is. Every effect is drawn on a 2D canvas in CSS pixels (the stage scales for the
// screen), uses no images or libraries, and knows nothing about the game: the table tells it where
// the card or the two ends of a line are.

export type CosmeticKind = 'ground' | 'aim' | 'frame' | 'aura';
import type { Rarity } from './rarity.js';
export type { Rarity };

export interface CosmeticInfo {
  /** Stable, kebab-case, prefixed by kind: `ground-…`, `aim-…`, `frame-…`. It will be saved as owned. */
  id: string;
  name: string;
  rarity: Rarity;
  /** One short line for the store. */
  blurb: string;
}

export interface Point {
  x: number;
  y: number;
}

/** A card's box. `x` and `y` are its top left corner. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A card has just been played onto the table at `card`. `under` is painted below the card (the
 * ground), `over` above it. `t` is milliseconds since the start and `dt` since the last frame.
 * Both canvases are cleared by the stage before the frame. Returns false once nothing is left to
 * draw, at the latest after `GROUND_MAX_MS`.
 */
export interface GroundEffect {
  draw(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, t: number, dt: number): boolean;
}

export const GROUND_MAX_MS = 3500;

export interface GroundCosmetic extends CosmeticInfo {
  kind: 'ground';
  create(card: Rect): GroundEffect;
}

/**
 * A player is aiming from a card at a target. The line lives while they aim; `release()` means the
 * attack or spell lands: play the strike and the impact at the target, then finish. `from` and `to`
 * move while aiming and may be asked every frame. `draw` returns false only after a release, at the
 * latest `AIM_STRIKE_MAX_MS` after it.
 */
export interface AimEffect {
  draw(ctx: CanvasRenderingContext2D, t: number, dt: number): boolean;
  release(): void;
}

export const AIM_STRIKE_MAX_MS = 1500;

export interface AimCosmetic extends CosmeticInfo {
  kind: 'aim';
  create(from: () => Point, to: () => Point): AimEffect;
}

/**
 * A lasting border and aura on a card. `under` is below the card face (auras that spill outward),
 * `over` above it (the border; keep the middle of the card readable). Runs until the card leaves.
 * Effects must stay within `FRAME_BLEED * card.width` of the card's edges, and look right from 60
 * to 300 pixels wide.
 */
export interface FrameEffect {
  draw(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, t: number, dt: number): void;
}

export const FRAME_BLEED = 0.3;

export interface FrameCosmetic extends CosmeticInfo {
  kind: 'frame';
  create(card: Rect): FrameEffect;
}

/** A frame-like effect that lives only under the card, so it can be worn with a border. */
export interface AuraCosmetic extends CosmeticInfo {
  kind: 'aura';
  create(card: Rect): FrameEffect;
}

export type Cosmetic = GroundCosmetic | AimCosmetic | FrameCosmetic | AuraCosmetic;
