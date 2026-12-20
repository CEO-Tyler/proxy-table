// Add-ons to the game table. A feature registers once; the table creates it when the table is built,
// calls `update` after every render and `destroy` when the table goes away.
import type { ClientMsg, PlayerView } from '@proxytable/shared';
import type { Ui } from './uiTypes.js';

/** The table's long-lived elements. */
export interface TableParts {
  /** `div.pt-root`: grid of the play area and the side panel. */
  root: HTMLElement;
  /** `main.table`: opponents row, turn bar, own area. */
  main: HTMLElement;
  /** `aside.side`: card details, mana sources, log and chat. */
  side: HTMLElement;
  opponents: HTMLElement;
  turnBar: HTMLElement;
  /** `section.me`: the viewer's battlefield and bottom strip. */
  own: HTMLElement;
  /** An opponent's `section.opp`, once that seat has been drawn. */
  opponentArea(seat: number): HTMLElement | undefined;
}

export interface TableFeature {
  /** `previous` is null on the first render of this table. */
  update?(view: PlayerView, previous: PlayerView | null): void;
  /** The viewer sent this message to the server (before the next state arrives). */
  sent?(msg: ClientMsg): void;
  destroy?(): void;
}

export type TableFeatureFactory = (parts: TableParts, ui: Ui) => TableFeature;

const factories: TableFeatureFactory[] = [];

export function registerTableFeature(factory: TableFeatureFactory): void {
  factories.push(factory);
}

export function createFeatures(parts: TableParts, ui: Ui): TableFeature[] {
  return factories.map((factory) => factory(parts, ui));
}
