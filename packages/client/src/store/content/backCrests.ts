// Sixteen crests of the northern holds, each its own drawing, about 140 wide around the origin.
// Original art in a Nordic and Daedric manner.
import { circle, each, gem, group, linear, mirrorX, n, path, poly, radial, rect, rivet, shade, star } from './backArt.js';

const K = '#0a0806';
const iron = (id: string, color: string): string =>
  linear(id, -50, -60, 50, 60, [[0, shade(color, 0.7)], [0.3, color], [0.5, shade(color, -0.5)], [0.68, shade(color, 0.35)], [1, shade(color, -0.65)]]);
const defs = (bright: string, second: string): string => `<defs>${iron('a', bright)}${iron('b', second)}${iron('s', '#aab4c4')}${iron('gd', '#d8a93a')}${radial('gl', 0, 0, 60, [[0, shade(bright, 0.8), 0.95], [0.35, bright, 0.6], [1, bright, 0]])}</defs>`;
const out = `stroke="${K}" stroke-width="1.6" stroke-linejoin="round"`;

/** A dragon seen head on: horns, brow, jaws. */
const dragonFace = (fill: string, eye: string): string =>
  mirrorX(
    poly([3, -34, 18, -30, 34, -58, 30, -32, 50, -44, 34, -18, 46, -16, 30, -4, 36, 8, 22, 6, 18, 24, 9, 42, 0, 46, 0, -34], fill, out) +
      poly([8, -14, 26, -18, 20, -7, 10, -6], K) + circle(16, -12, 2.6, eye) + path('M2 -30 L7 -18 L3 4 L8 26 M10 2 L24 -2', K, 1.4) +
      circle(5, 34, 2.2, K) + poly([3, 42, 7, 40, 6, 52], '#f4ead0', out),
  );
/** A wing spread to one side. */
const wing = (fill: string): string =>
  mirrorX(
    path('M14 -6 C30 -40 52 -52 70 -46 C62 -38 64 -30 70 -22 C60 -24 54 -18 58 -6 C48 -12 40 -6 44 8 C34 0 24 4 20 14 Z', K, 1.6, fill) +
      path('M15 -4 C34 -26 50 -40 68 -45 M17 0 C32 -14 46 -18 57 -8 M19 8 C28 -2 36 -1 43 6', shade('#000000', 0.2), 1.1),
  );
const helmet = (): string =>
  mirrorX(path('M22 -20 C44 -20 58 -34 62 -56 C50 -44 38 -40 24 -38 Z', K, 1.6, '#e8dcc0') + path('M28 -28 L32 -36 M38 -29 L43 -39 M48 -34 L54 -46', '#8a7a58', 1.4)) +
  path('M-30 6 C-32 -46 32 -46 30 6 L24 34 L9 40 L7 12 L-7 12 L-9 40 L-24 34 Z', K, 1.8, 'url(#s)') +
  path('M-28 -14 C-14 -22 14 -22 28 -14 M0 -40 V12', 'url(#gd)', 5) + mirrorX(path('M5 -6 L21 -9 L19 2 L7 3 Z', K, 1.4, K)) +
  [-24, -12, 12, 24].map((x) => rivet(x, -16, 2.4, '#d8a93a')).join('');
const axeHead = (): string =>
  rect(-4, -58, 8, 116, '#6a4420', out) + path('M-4 -40 L4 -34 M-4 34 L4 40 M-4 40 L4 46 M-4 46 L4 52', '#2a1804', 2) +
  mirrorX(path('M4 -48 C30 -52 44 -66 50 -56 C62 -34 58 -8 48 4 C42 -10 28 -20 4 -18 Z', K, 1.8, 'url(#s)') + path('M50 -52 C58 -34 55 -12 48 -2', '#ffffff', 2.4) + path('M12 -42 l10 6 l-10 6 l10 6 M26 -42 v16', shade('#8a94a4', -0.4), 2)) +
  rivet(0, -33, 5, '#d8a93a');
const coin = (x: number, y: number, r: number): string =>
  circle(x, y + 2, r, K, 'opacity="0.55"') + circle(x, y, r, 'url(#gd)', out) + circle(x, y, r * 0.76, 'none', 'stroke="#7a5200" stroke-width="1.2"') +
  poly([x, y - r * 0.52, x + r * 0.16, y - r * 0.1, x + r * 0.5, y - r * 0.2, x + r * 0.2, y + r * 0.14, x + r * 0.28, y + r * 0.46, x, y + r * 0.2, x - r * 0.28, y + r * 0.46, x - r * 0.2, y + r * 0.14, x - r * 0.5, y - r * 0.2, x - r * 0.16, y - r * 0.1], '#8a5e06');
const spikes = (count: number, inner: number, outer: number, fill: string): string =>
  each(count, (i) => group(`rotate(${n((i * 360) / count)})`, poly([-5, -inner, 0, -outer, 5, -inner], fill, out)));

export const CRESTS: Record<string, (bright: string, second: string) => string> = {
  'Dragonborn Seal': (a, b) => defs(a, b) + circle(0, 0, 66, 'url(#gl)', 'opacity="0.5"') + wing('url(#b)') + group('translate(0 2) scale(1.05)', dragonFace('url(#a)', '#ffffff')),
  'Iron Guard': (a, b) =>
    defs(a, b) + group('rotate(38)', group('scale(0.95)', axeHead())) + group('rotate(-38)', rect(-3, -62, 6, 124, '#6a4420', out) + poly([-7, -48, 0, -70, 7, -48], 'url(#s)', out)) +
    path('M-38 -34 L0 -46 L38 -34 V4 C36 30 18 46 0 54 C-18 46 -36 30 -38 4 Z', K, 2, 'url(#b)') + path('M-31 -28 L0 -38 L31 -28 V4 C29 25 15 38 0 45 C-15 38 -29 25 -31 4 Z', 'url(#a)', 3) +
    group('translate(0 6) scale(0.56)', helmet()) + [[-30, -24], [30, -24], [-26, 18], [26, 18], [0, 40]].map(([x, y]) => rivet(x!, y!, 3, '#c9d3e2')).join(''),
  'Soul Trapped': (a, b) =>
    defs(a, b) + circle(0, -4, 64, 'url(#gl)') + mirrorX(path('M8 58 C40 46 52 16 40 -14 C38 6 30 12 24 10 C34 26 26 40 6 42 Z', K, 1.8, 'url(#s)') + path('M40 -14 L34 -30 L46 -22 Z', K, 1.4, 'url(#s)') + path('M24 10 L12 4', K, 3)) +
    group('translate(0 -8)', poly([0, -52, 24, -22, 18, 24, 0, 46, -18, 24, -24, -22], 'url(#a)', out) + poly([0, -52, 24, -22, 8, -8], shade(a, 0.45)) + poly([0, -52, -24, -22, -8, -8], shade(a, 0.75)) + poly([-8, -8, 8, -8, 0, 46], shade(a, 0.15)) + path('M-24 -22 L-8 -8 L-18 24 M24 -22 L8 -8 L18 24 M-8 -8 H8', '#ffffff', 0.9) + star(-9, -26, 9, '#ffffff', 4, 0.16)) +
    each(7, (i) => star(Math.cos(i * 2.4) * 46, Math.sin(i * 2.4) * 52, 3 + (i % 3), '#ffffff', 4, 0.2)),
  'Septim Hoard': (a, b) =>
    defs(a, b) + circle(0, 0, 62, 'url(#gl)', 'opacity="0.55"') + [[-42, 34], [-22, 44], [2, 40], [26, 46], [46, 32], [-30, 22], [34, 20], [-8, 26], [14, 24]].map(([x, y]) => coin(x!, y!, 13)).join('') +
    coin(0, -14, 34) + group('translate(0 -14) scale(0.46)', dragonFace('#8a5e06', '#ffe9a0')) + [[-44, -26], [40, -34], [30, -2]].map(([x, y]) => star(x!, y!, 7, '#ffffff', 4, 0.16)).join(''),
  'Gate of Oblivion': (a, b) =>
    defs(a, b) + `<ellipse cy="2" rx="34" ry="50" fill="url(#gl)"/>` + each(6, (i) => `<ellipse cy="2" rx="${n(32 - i * 5)}" ry="${n(47 - i * 7.4)}" fill="none" stroke="${i % 2 ? '#2a0000' : shade(a, 0.4)}" stroke-width="2.4" transform="rotate(${i * 17} 0 2)"/>`) + circle(0, 2, 6, '#ffffff') +
    mirrorX(path('M22 60 C50 34 54 -20 24 -62 C34 -34 36 -16 30 -2 L44 -18 C42 4 36 16 28 22 L42 16 C36 40 30 48 22 60 Z', K, 2, 'url(#b)') + path('M28 -40 C38 -16 36 14 26 42', shade(a, 0.5), 1.6) + circle(38, 2, 2.4, shade(a, 0.7))) +
    path('M-26 58 Q0 46 26 58 L34 66 H-34 Z', K, 1.6, 'url(#b)'),
  'Throat of the World': (a, b) =>
    defs(a, b) + circle(0, -34, 40, 'url(#gl)') + each(3, (i) => path(`M${-58 + i * 6} ${-46 + i * 13} q29 -13 58 -2 t58 -4`, shade(a, 0.6), 2.2 - i * 0.4, 'none', 'opacity="0.8"')) +
    poly([-66, 50, -36, 0, -22, 14, 0, -44, 20, 10, 36, -6, 66, 50], 'url(#b)', out) + poly([0, -44, -12, -16, -4, -20, 0, -8, 7, -22, 12, -14], '#f4f8ff') + poly([0, -44, 20, 10, 10, 2, 4, 26, -2, -2], '#000000', 'opacity="0.35"') +
    poly([-36, 0, -44, 14, -37, 11, -33, 18, -29, 9], '#f4f8ff') + poly([36, -6, 27, 6, 34, 4, 38, 12, 43, 4], '#f4f8ff') + each(7, (i) => path(`M${-2 + i * 2.6} ${46 - i * 9} h5`, shade(a, 0.6), 2.6)) + rect(-66, 50, 132, 7, 'url(#a)', out) +
    group('translate(34 -40) scale(0.3)', wing(K) + dragonFace(K, a)),
  'Companion Axe': (a, b) => defs(a, b) + circle(0, 0, 52, 'url(#gl)', 'opacity="0.4"') + group('rotate(-32)', axeHead()) + group('rotate(32) scale(-1 1)', axeHead()) + circle(0, 0, 15, 'url(#a)', out) + group('scale(0.22)', dragonFace(K, a)),
  'Nine Divines': (a, b) =>
    defs(a, b) + circle(0, 0, 64, 'url(#gl)', 'opacity="0.6"') + circle(0, 0, 44, 'none', 'stroke="url(#a)" stroke-width="4"') +
    each(9, (i) => {
      const at = (i / 9) * Math.PI * 2 - Math.PI / 2;
      return path(`M${n(Math.cos(at) * 16)} ${n(Math.sin(at) * 16)} L${n(Math.cos(at) * 44)} ${n(Math.sin(at) * 44)}`, 'url(#a)', 2.4) + circle(Math.cos(at) * 50, Math.sin(at) * 50, 10, 'url(#b)', out) + gem(Math.cos(at) * 50, Math.sin(at) * 50, 4.6, i % 2 ? a : '#ffd86b');
    }) +
    star(0, 0, 26, 'url(#gd)', 8, 0.45, out) + circle(0, 0, 9, 'url(#a)', out) + gem(0, 0, 4.4, '#ffffff'),
  'Helm of the North': (a, b) => defs(a, b) + circle(0, 0, 60, 'url(#gl)', 'opacity="0.45"') + group('rotate(45)', rect(-3, -64, 6, 128, 'url(#s)', out)) + group('rotate(-45)', rect(-3, -64, 6, 128, 'url(#s)', out)) + group('translate(0 6) scale(1.08)', helmet()) + path('M-20 46 Q0 62 20 46', 'url(#a)', 5),
  'Sweetroll Royal': (a, b) =>
    defs(a, b) + circle(0, -6, 58, 'url(#gl)', 'opacity="0.5"') + `<ellipse cy="36" rx="52" ry="13" fill="url(#s)" ${out}/>` +
    path('M-38 30 C-44 0 -34 -18 -16 -20 H16 C34 -18 44 0 38 30 C20 40 -20 40 -38 30 Z', K, 2, '#c8862e') + path('M-28 30 C-30 4 -24 -12 -14 -20 M-8 36 V-20 M12 35 C14 10 12 -6 8 -20 M30 30 C32 8 26 -10 17 -19', '#8a5212', 3) +
    path('M-34 -8 C-28 -28 28 -28 34 -8 C30 2 26 -8 22 4 C18 14 14 -6 8 2 C4 8 0 -8 -4 6 C-8 18 -12 -8 -18 0 C-24 8 -28 -4 -34 -8 Z', '#7a6a40', 1.4, '#fff6e2') + `<ellipse cy="-20" rx="10" ry="4" fill="#8a5212"/>` +
    group('translate(0 -40)', poly([-22, 12, -26, -12, -12, -1, 0, -18, 12, -1, 26, -12, 22, 12], 'url(#gd)', out) + gem(0, 2, 4, a)),
  'Moonlit Hunt': (a, b) =>
    defs(a, b) + circle(12, -18, 46, 'url(#gl)') + circle(12, -18, 30, '#f4f0dc') + [[2, -28, 7], [22, -12, 5], [18, -32, 3]].map(([x, y, r]) => circle(x!, y!, r!, '#d8d0b4')).join('') +
    path('M-52 54 L-34 18 C-38 2 -30 -10 -20 -16 L-18 -40 L-6 -24 L6 -52 L12 -26 C16 -22 14 -16 6 -12 L-4 -8 L8 -6 L-6 4 C-6 16 2 22 10 32 L14 54 Z', K, 2, 'url(#b)') +
    circle(-8, -20, 2.4, '#ffd23f') + path('M-20 -16 L-12 -2 L-24 4 L-14 18 L-28 26', shade(b, 0.4), 1.4) + each(5, (i) => path(`M${-60 + i * 30} 56 l9 -22 l9 22 z`, K, 1, K)) + rect(-64, 54, 128, 6, K),
  'Cheese Sigil': (a, b) =>
    defs(a, b) + circle(0, 0, 62, 'url(#gl)', 'opacity="0.55"') + poly([-48, 4, 40, -34, 52, -6, -36, 36], '#fff0a0', out) + poly([-48, 4, -36, 36, -36, 56, -48, 26], '#c89414', out) + poly([-36, 36, 52, -6, 52, 16, -36, 56], 'url(#gd)', out) +
    [[-10, 36, 6], [16, 20, 8], [36, 12, 4], [-24, 46, 3], [2, -2, 6], [26, -16, 4]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${n(r! * 0.7)}" fill="#8a5e06" opacity="0.75" transform="rotate(-25 ${x} ${y})"/>`).join('') +
    group('translate(0 -46)', poly([-20, 10, -24, -10, -11, -1, 0, -15, 11, -1, 24, -10, 20, 10], 'url(#a)', out)),
  'Ranger Mark': (a, b) =>
    defs(a, b) + circle(0, 0, 58, 'url(#gl)', 'opacity="0.4"') + path('M-30 -58 C34 -40 34 40 -30 58', K, 9) + path('M-30 -58 C34 -40 34 40 -30 58', 'url(#b)', 6) + path('M-30 -58 L2 0 L-30 58', '#e8e0cc', 1.4) +
    each(3, (i) => group(`translate(2 ${(i - 1) * 2}) rotate(${(i - 1) * 16})`, path('M-44 0 H52', '#8a5a28', 3.4) + poly([50, -7, 70, 0, 50, 7, 55, 0], 'url(#s)', out) + poly([-44, 0, -58, -9, -36, -7, -30, 0], 'url(#a)', out) + poly([-44, 0, -58, 9, -36, 7, -30, 0], 'url(#a)', out))) + circle(2, 0, 7, 'url(#gd)', out),
  'Watchfire': (a, b) =>
    defs(a, b) + circle(0, -20, 66, 'url(#gl)') + path('M-26 4 C-40 -22 -16 -30 -18 -54 C-2 -44 -4 -32 0 -26 C2 -48 14 -52 12 -68 C36 -46 22 -30 28 -20 C34 -24 36 -32 36 -38 C50 -18 38 6 26 8 Z', K, 1.8, 'url(#a)') +
    path('M-14 4 C-22 -14 -4 -20 -4 -36 C10 -24 8 -14 10 -8 C16 -14 18 -20 18 -24 C28 -10 22 4 14 6 Z', 'none', 0, '#ffe9a0') + path('M-34 6 H34 L22 26 H-22 Z', K, 2, 'url(#s)') + path('M-30 12 H30', 'url(#gd)', 3) +
    mirrorX(path('M14 26 L30 62 M14 26 L4 62', K, 8) + path('M14 26 L30 62 M14 26 L4 62', 'url(#b)', 4.4)) + [[-22, -40], [24, -52], [2, -74], [40, -14]].map(([x, y]) => star(x!, y!, 4, '#ffe9a0', 4, 0.2)).join(''),
  'Daedric Mark': (a, b) =>
    defs(a, b) + circle(0, 0, 66, 'url(#gl)', 'opacity="0.65"') + spikes(12, 46, 68, 'url(#b)') + circle(0, 0, 48, K) + circle(0, 0, 45, 'none', 'stroke="url(#a)" stroke-width="3.4"') +
    path('M0 -38 L13 -8 L40 -14 L18 6 L28 38 L0 18 L-28 38 L-18 6 L-40 -14 L-13 -8 Z', 'url(#a)', 3) + path('M-22 -2 Q0 -18 22 -2 Q0 16 -22 -2 Z', K, 1.4, '#f4e4c0') + `<ellipse rx="4" ry="11" fill="${K}"/>` + circle(0, -1, 2, a) +
    each(5, (i) => path(`M${-20 + i * 10} 24 l3 -6 l3 8 m-6 3 h7`, shade(a, 0.45), 1.4)),
  'Ancient Wyrm': (a, b) =>
    defs(a, b) + circle(0, 0, 64, 'url(#gl)', 'opacity="0.45"') +
    // A serpent biting round upon itself, scale by scale.
    each(30, (i) => {
      const at = (i / 33) * Math.PI * 2 - 1.1;
      const r = 13 - i * 0.3;
      return group(`translate(${n(Math.cos(at) * 46)} ${n(Math.sin(at) * 46)}) rotate(${n((at * 180) / Math.PI + 90)})`, circle(0, 0, r, 'url(#b)', out) + path(`M${n(-r * 0.5)} ${n(-r * 0.2)} q${n(r * 0.5)} ${n(r * 0.8)} ${n(r)} 0`, shade(b, 0.45), 1) + (i % 3 === 0 ? poly([-4, -r + 1, 2, -r - 9, 5, -r + 1], 'url(#a)', out) : ''));
    }) +
    group('translate(14 -44) rotate(68) scale(0.6)', dragonFace('url(#a)', '#ffffff')) + star(0, 0, 20, 'url(#a)', 4, 0.28, out) + gem(0, 0, 6, '#ffffff'),
};
