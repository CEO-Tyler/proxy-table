// An "Attack" button on each opponent during your turn. It only announces the attack.
import './attackControl.css';
import { h } from './dom.js';
import { registerTableFeature } from './tableFeatures.js';

registerTableFeature((parts, ui) => {
  const buttons = new Map<number, HTMLButtonElement>();
  return {
    update(view) {
      // A rules game declares attackers when the engine asks.
      const mine = !ui.rules && !ui.pov && view.started && view.turn?.activeSeat === view.seat;
      for (const p of view.players) {
        if (p.seat === view.seat) continue;
        // The area's first child is its header, which every render refills: put the button back.
        const head = parts.opponentArea(p.seat)?.firstElementChild;
        if (!head) continue;
        let button = buttons.get(p.seat);
        if (!button) {
          const seat = p.seat;
          button = h('button.mini.pt-attack', { type: 'button', onclick: () => ui.send({ t: 'attack', seat }) }, '⚔ Attack');
          buttons.set(seat, button);
        }
        button.title = `Declare an attack on ${p.name}`;
        if (mine) head.append(button);
        else button.remove();
      }
    },
  };
});
