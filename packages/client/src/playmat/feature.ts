// Draws every player's mat behind their own battlefield on the table.
import type { PlayerView } from '@proxytable/shared';
import type { TableFeature, TableParts } from '../ui/tableFeatures.js';
import { paintMat } from './paint.js';
import type { PlaymatStore } from './store.js';
import type { PlaymatSync } from './sync.js';

export function createPlaymatFeature(parts: TableParts, store: PlaymatStore, sync: PlaymatSync): TableFeature {
  let view: PlayerView | null = null;

  function paint(): void {
    if (!view) return;
    for (const { seat } of view.players) {
      const mine = seat === view.seat;
      const area = mine ? parts.own : parts.opponentArea(seat);
      const battlefield = area?.querySelector<HTMLElement>('.bf');
      if (!battlefield) continue;
      const mat = mine ? store.mat : store.hideOthers ? null : sync.remote(seat);
      paintMat(battlefield, mat, store.dim);
      // The same mat, small, beside the player's name on their seat plate.
      const chip = area?.querySelector<HTMLElement>('.plate-mat');
      if (chip) {
        chip.hidden = mat === null;
        paintMat(chip, mat, 0);
      }
    }
  }

  const offStore = store.onChange(paint);
  const offSync = sync.onChange(paint);
  return {
    update(next) {
      view = next;
      paint();
    },
    destroy() {
      offStore();
      offSync();
    },
  };
}
