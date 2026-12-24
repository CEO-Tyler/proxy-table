import { splash, part, pop, TAU } from './kit.js';
import { dot, sparkle } from '../frames/kit.js';

export const goat = splash('goat', 'The GOAT', 'legendary', 'A goat pops up behind your card and stares them down.', 3000, ({ u, o, r, cx, p, s }) => {
  const y = r.y + 40 * p - 80 * p * pop(part(s, 0.1, 0.7));
  const head = (c: CanvasRenderingContext2D): void => {
    c.fillStyle = '#efe9dc';
    for (const side of [-1, 1]) {
      c.strokeStyle = '#b88a3e';
      c.lineWidth = 11 * p;
      c.beginPath();
      c.arc(cx + side * 40 * p, y - 26 * p, 26 * p, side < 0 ? -0.6 : Math.PI + 0.6, side < 0 ? Math.PI * 0.9 : TAU + 0.1);
      c.stroke();
      c.beginPath();
      c.ellipse(cx + side * 44 * p, y, 22 * p, 9 * p, side * 0.35, 0, TAU);
      c.fill();
    }
    c.beginPath();
    c.ellipse(cx, y + 6 * p, 34 * p, 44 * p, 0, 0, TAU);
    c.fill();
    for (const side of [-1, 1]) {
      dot(c, cx + side * 14 * p, y - 6 * p, 8 * p, '#ffcc33');
      c.fillStyle = '#222';
      c.fillRect(cx + side * 14 * p - 6 * p, y - 8 * p, 12 * p, 4 * p);
    }
  };
  head(u);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + s;
    sparkle(o, cx + Math.cos(a) * 85 * p, r.y + r.height / 2 + Math.sin(a) * 100 * p, 8 * p * part(s, 0.7, 1.1), '#ffd23f');
  }
});

export const EXTRA_GROUND = [goat];
