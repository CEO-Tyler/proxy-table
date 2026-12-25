// A watcher's choice of side: the whole table (free table only) or one player's.
import { h } from './dom.js';

export function povBar(names: readonly string[], chosen: number | null, whole: boolean, choose: (seat: number | null) => void): HTMLElement {
  const button = (seat: number | null, label: string): HTMLElement => {
    const b = h('button.btn.small.pov-choice', { type: 'button', onclick: () => choose(seat) }, label);
    b.setAttribute('aria-pressed', String(seat === chosen));
    return b;
  };
  return h('div.pov-bar', null, h('span.muted', null, 'View'), ...(whole ? [button(null, 'Whole table')] : []), ...names.map((name, seat) => button(seat, name)));
}
