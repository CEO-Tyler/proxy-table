// A cartoon tribute entrance: the chalk toss, then a tomahawk onto the card.
import { disc, linear, lit, oval, poly, shine, sprite, star, streak, TAU } from '../cosmetics/art/kit.js';
import { basketball } from '../cosmetics/art/things.js';
import { clamp, easeOut, rng } from '../cosmetics/fx.js';
import type { GroundCosmetic, Rarity } from '../cosmetics/types.js';

type C = CanvasRenderingContext2D;
const SKIN = '#8a5a3b';
const SHADE = '#6b4229';
const GOLD = '#fdb927';
const PURPLE = '#552583';
const rand = ((): number[] => {
  const next = rng(6);
  return Array.from({ length: 300 }, () => next());
})();
const seg = (t: number, from: number, to: number): number => clamp((t - from) / (to - from));

/** A thick rounded limb through the given points. */
function limb(c: C, pts: readonly number[], width: number, color: string): void {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  for (const [w, stroke] of [[width + 4, '#241208'], [width, color]] as const) {
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.beginPath();
    c.moveTo(pts[0]!, pts[1]!);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i]!, pts[i + 1]!);
    c.stroke();
  }
}

/** The player, drawn in a box about 200 tall with the feet at y = 100. `arms` is each hand's place. */
function player(c: C, arms: { left: readonly [number, number, number, number]; right: readonly [number, number, number, number] }, tuck: number, roar: number): void {
  limb(c, [-13, 30, -20 - tuck * 14, 62 - tuck * 8, -18, 94 - tuck * 30], 17, SKIN);
  limb(c, [13, 30, 20 + tuck * 14, 62 - tuck * 8, 18, 94 - tuck * 30], 17, SKIN);
  for (const side of [-1, 1]) {
    const x = side * 18;
    const y = 96 - tuck * 30;
    oval(c, x + side * 7, y + 3, 17, 8, '#f4f4f8', '#241208', 2.5);
    oval(c, x + side * 7, y + 6, 17, 3, PURPLE);
  }
  // Shorts and jersey.
  poly(c, [-27, 12, 27, 12, 31, 46, 4, 46, 0, 30, -4, 46, -31, 46], GOLD, '#241208', 3);
  poly(c, [-27, 36, -15, 36, -15, 46, -29, 46], PURPLE);
  poly(c, [27, 36, 15, 36, 15, 46, 29, 46], PURPLE);
  poly(c, [-30, -46, -16, -52, 0, -42, 16, -52, 30, -46, 24, -20, 26, 16, -26, 16, -24, -20], linear(c, -30, 0, 30, 0, [[0, '#c98d0c'], [0.5, GOLD], [1, '#c98d0c']]), '#241208', 3);
  c.font = '900 26px Impact, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = PURPLE;
  c.fillText('23', 0, -10);
  c.font = '900 9px Impact, sans-serif';
  c.fillText('THE KING', 0, -30);
  // Arms: shoulder, elbow, hand.
  for (const [sx, a] of [[-27, arms.left], [27, arms.right]] as const) {
    limb(c, [sx, -42, a[0], a[1], a[2], a[3]], 14, SKIN);
    disc(c, a[2], a[3], 9, SKIN, '#241208', 2.5);
  }
  limb(c, [arms.left[2] * 0.55 + arms.left[0] * 0.45, arms.left[3] * 0.55 + arms.left[1] * 0.45, arms.left[2] * 0.75 + arms.left[0] * 0.25, arms.left[3] * 0.75 + arms.left[1] * 0.25], 13, '#f4f4f8');
  // Head: headband, beard and all.
  limb(c, [0, -46, 0, -58], 16, SHADE);
  oval(c, 0, -74, 19, 22, SKIN, '#241208', 3);
  disc(c, -19, -73, 5, SKIN, '#241208', 2);
  disc(c, 19, -73, 5, SKIN, '#241208', 2);
  c.fillStyle = '#1c100a';
  c.beginPath();
  c.moveTo(-18, -72);
  c.quadraticCurveTo(-18, -46, 0, -47);
  c.quadraticCurveTo(18, -46, 18, -72);
  c.quadraticCurveTo(11, -62, 0, -63);
  c.quadraticCurveTo(-11, -62, -18, -72);
  c.fill();
  oval(c, 0, -90, 17, 9, '#24140c');
  poly(c, [-20, -88, 20, -88, 20, -80, -20, -80], '#f8f8fc', '#241208', 2);
  for (const side of [-1, 1]) {
    oval(c, side * 7.5, -74, 3.6, 2.6, '#fff');
    disc(c, side * 7.5, -74, 1.7, '#1c100a');
    limb(c, [side * 3, -79, side * 12, -78 - roar * 2], 1.5, '#1c100a');
  }
  oval(c, 0, -58, 6, 1.5 + roar * 5, '#3a0d0d', '#241208', 1.5);
}

export const LEBRON: GroundCosmetic = {
  kind: 'ground',
  id: 'ground-sample-king',
  name: 'Chalk Toss',
  rarity: 'legendary' as Rarity,
  blurb: 'The King throws the chalk, then throws one down on your card.',
  create(card) {
    return {
      draw(under, over, t) {
        const s = t / 1000;
        if (s > 3.4) return false;
        const u = card.width / 100;
        const cx = card.x + card.width / 2;
        const foot = card.y + card.height * 0.72;
        const fade = 1 - seg(s, 3, 3.4);
        under.save();
        over.save();
        under.globalAlpha = over.globalAlpha = fade;
        // Spotlight.
        lit(under, () => poly(under, [cx - 14 * u, card.y - 90 * u, cx + 14 * u, card.y - 90 * u, cx + 80 * u, foot + 10 * u, cx - 80 * u, foot + 10 * u], linear(under, cx, card.y - 90 * u, cx, foot, [[0, 'rgba(255,230,170,0.5)'], [1, 'rgba(255,230,170,0.04)']])));
        oval(under, cx, foot, 70 * u, 15 * u, 'rgba(253,185,39,0.3)');

        const rise = easeOut(seg(s, 0, 0.35));
        const clap = seg(s, 0.45, 0.8);
        const toss = easeOut(seg(s, 0.8, 1.05));
        const jump = seg(s, 1.75, 2.25);
        const slam = s >= 2.25;
        const air = slam ? 0 : Math.sin(jump * Math.PI * 0.62) * 80 * u;
        const size = 0.95 * u;

        // Chalk in the air, above and behind.
        if (s > 0.85) {
          const k = seg(s, 0.85, 2.6);
          for (let i = 0; i < 130; i++) {
            const a = -Math.PI / 2 + (rand[i]! - 0.5) * 3.2;
            const v = (30 + rand[i + 130]! * 90) * u * easeOut(k * 1.4);
            const x = cx + Math.cos(a) * v * 1.2;
            const y = foot - 118 * u + Math.sin(a) * v + k * k * 55 * u;
            disc(i % 2 ? over : under, x, y, (1 + rand[i + 40]! * 5) * u * (1 - k * 0.5), `rgba(255,255,255,${0.55 * (1 - k)})`);
          }
        }

        // Where the hands are through the routine.
        const together = Math.sin(clap * Math.PI * 0.5) * (1 - toss);
        let left: [number, number, number, number] = [-44 + together * 20, -16, -34 + together * 32, 8 - together * 30];
        let right: [number, number, number, number] = [44 - together * 20, -16, 34 - together * 32, 8 - together * 30];
        if (toss > 0 && jump === 0) {
          left = [-44 - 14 * toss, -16 - 44 * toss, -34 - 40 * toss, 8 - 122 * toss];
          right = [44 + 14 * toss, -16 - 44 * toss, 34 + 40 * toss, 8 - 122 * toss];
        }
        const wind = slam ? 1 : easeOut(seg(jump, 0, 0.75));
        const down = seg(s, 2.15, 2.25);
        if (jump > 0) {
          left = [-52, -30, -62, -6];
          right = [46 - down * 12, -74 + down * 40 - (1 - wind) * 10, 30 - down * 14 - (1 - wind) * -10, -112 + down * 118];
        }
        const squash = slam ? 1 - 0.14 * (1 - seg(s, 2.25, 2.55)) : 1;
        over.save();
        over.translate(cx, foot - air - 100 * size * squash * rise + (1 - rise) * 40 * u);
        over.scale(size * (2 - squash), size * squash * rise);
        player(over, { left, right }, jump > 0 && !slam ? Math.sin(jump * Math.PI) : 0, Math.max(toss * (1 - seg(s, 1.6, 1.75)), slam ? 1 : 0));
        over.restore();
        if (jump > 0 && rise > 0) {
          const bx = cx + right[2] * size;
          const by = foot - air - 100 * size + (right[3] - 14) * size;
          if (!slam) for (let i = 1; i < 6; i++) shine(over, bx, by - i * 3 * u + down * -i * 8 * u, (13 - i * 2) * u, '255,130,30', 0.5);
          sprite(over, bx, slam ? foot - 8 * u : by, 15 * size, s * 6, () => basketball(over));
        }

        if (slam) {
          const k = seg(s, 2.25, 2.95);
          const ix = cx;
          shine(over, ix, foot - 6 * u, 110 * u * easeOut(k), '255,200,90', 1 - k);
          for (let i = 0; i < 3; i++) {
            const q = clamp(k * 1.4 - i * 0.18);
            over.strokeStyle = `rgba(${i % 2 ? '253,185,39' : '255,255,255'},${1 - q})`;
            over.lineWidth = 7 * u * (1 - q) + 0.5;
            over.beginPath();
            over.ellipse(ix, foot, (20 + 130 * easeOut(q)) * u, (6 + 36 * easeOut(q)) * u, 0, 0, TAU);
            over.stroke();
          }
          for (let i = 0; i < 24; i++) {
            const a = (i / 24) * TAU;
            const d = (30 + 90 * easeOut(k)) * u;
            streak(over, ix + Math.cos(a) * d * 0.6, foot + Math.sin(a) * d * 0.3, ix + Math.cos(a) * d, foot + Math.sin(a) * d * 0.55, 4 * u, '255,220,140', 1 - k);
          }
          const pop = easeOut(seg(s, 2.32, 2.5));
          if (pop > 0) {
            over.font = `900 ${28 * u * (1.6 - 0.6 * pop)}px Impact, sans-serif`;
            over.textAlign = 'center';
            over.textBaseline = 'middle';
            over.lineWidth = 6 * u;
            over.strokeStyle = PURPLE;
            over.strokeText('LONG LIVE THE KING', cx, card.y - 110 * u, card.width * 1.9);
            over.fillStyle = GOLD;
            over.fillText('LONG LIVE THE KING', cx, card.y - 110 * u, card.width * 1.9);
            for (const side of [-1, 1]) star(over, cx + side * 100 * u, card.y - 110 * u, 9 * u * pop, '#fff', PURPLE);
          }
        }
        under.restore();
        over.restore();
        return true;
      },
    };
  },
};
