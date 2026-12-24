// Plays a card's attack across the table: in a free table when its owner attacks with it from its
// menu (a rules game's attackers are played from ui/rules/feature.ts).
import { onServerMessage } from '../net/serverBus.js';
import { playAttack } from '../cosmetics/worn.js';
import { cardInfo } from './cards.js';
import type { Arrow } from './rules/arrows.js';
import { registerTableFeature } from './tableFeatures.js';

/** The attack of the card drawn by `el`, at `target`; nothing when it wears none. */
export function strike(el: Element, target: Element): void {
  const look = cardInfo(el as HTMLElement)?.card.look;
  if (look?.attack) playAttack(el, target, look.attack);
}

/**
 * Plays the attack of each creature that has started attacking, once for as long as it attacks.
 * A planned attack is not one yet.
 */
export function createStriker(play: (from: Element, to: Element) => void = strike) {
  const struck = new Set<string>();
  return (arrows: readonly Arrow[], card: (id: string) => Element | undefined, plate: (seat: number) => Element | null): void => {
    const attacking = new Set<string>();
    for (const a of arrows) {
      if (a.kind !== 'attack' || a.planned || !('obj' in a.from)) continue;
      attacking.add(a.from.obj);
      const from = card(a.from.obj);
      const to = 'player' in a.to ? plate(a.to.player) : 'obj' in a.to ? card(a.to.obj) : null;
      if (struck.has(a.from.obj) || !from?.isConnected || !to) continue;
      struck.add(a.from.obj);
      play(from, to);
    }
    for (const id of struck) if (!attacking.has(id)) struck.delete(id);
  };
}

registerTableFeature((parts, ui) => {
  const off = onServerMessage((m) => {
    if (m.t !== 'cue' || m.cue !== 'attack' || !m.iid) return;
    const el = parts.root.querySelector?.(`.card[data-iid="${CSS.escape(m.iid)}"]`);
    const target = m.to === ui.view.seat ? parts.own : parts.opponentArea(m.to)?.firstElementChild;
    if (el && target) strike(el, target);
  });
  return { destroy: off };
});
