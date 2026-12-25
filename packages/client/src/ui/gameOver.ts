// The bar over a decided rules game: everyone goes back to the main menu, at a press or after a
// minute. It covers nothing, so a wrong verdict can still be taken back with a fix.
import './gameOver.css';
import { h, setText } from './dom.js';

const SECONDS = 60;

/** Puts the bar up; the returned function takes it down without going anywhere. */
export function showGameOver(onLeave: () => void): () => void {
  let left = SECONDS;
  const count = h('span.pt-over-count', null, '');
  const say = (): void => setText(count, `Back to the main menu in ${left} s`);
  const close = (): void => {
    clearInterval(timer);
    bar.remove();
  };
  const go = (): void => {
    close();
    onLeave();
  };
  const bar = h('div.pt-over', { role: 'status' }, h('b', null, 'Game over'), count, h('button.btn.accent', { type: 'button', onclick: go }, 'Back to the main menu'));
  say();
  document.body.append(bar);
  const timer = setInterval(() => {
    left -= 1;
    if (left <= 0) go();
    else say();
  }, 1000);
  return close;
}
