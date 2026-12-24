// The materials and metalwork every card back is built from: textured grounds, lit metal, borders for
// each theme and a medallion in the middle. A card is 200 by 280.
export const n = (v: number): string => String(Math.round(v * 10) / 10);
export const each = (count: number, make: (i: number) => string): string => Array.from({ length: count }, (_, i) => make(i)).join('');
export const circle = (x: number, y: number, r: number, fill: string, extra = ''): string => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}" ${extra}/>`;
export const rect = (x: number, y: number, w: number, h: number, fill: string, extra = ''): string => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}" ${extra}/>`;
export const poly = (points: readonly number[] | string, fill: string, extra = ''): string => `<polygon points="${typeof points === 'string' ? points : points.map(n).join(' ')}" fill="${fill}" ${extra}/>`;
export const path = (d: string, stroke: string, width: number, fill = 'none', extra = ''): string =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const text = (value: string, x: number, y: number, size: number, fill: string, extra = ''): string =>
  `<text x="${n(x)}" y="${n(y)}" font-family="Georgia, serif" font-weight="bold" font-size="${size}" text-anchor="middle" fill="${fill}" ${extra}>${value}</text>`;
export const group = (transform: string, body: string, extra = ''): string => `<g transform="${transform}" ${extra}>${body}</g>`;
export const star = (x: number, y: number, r: number, fill: string, points = 5, inner = 0.42, extra = ''): string =>
  poly(
    Array.from({ length: points * 2 }, (_, i) => {
      const a = (i * Math.PI) / points - Math.PI / 2;
      const d = i % 2 ? r * inner : r;
      return [x + Math.cos(a) * d, y + Math.sin(a) * d];
    }).flat(),
    fill,
    extra,
  );
/** The same drawing on both sides of the middle line. */
export const mirrorX = (body: string): string => body + group('scale(-1 1)', body);
export const mirrored = (body: string): string => body + group('translate(200 0) scale(-1 1)', body);
/** A drawing made for the top left corner, set in all four. */
export const corners = (body: string): string =>
  body + group('translate(200 0) scale(-1 1)', body) + group('translate(0 280) scale(1 -1)', body) + group('translate(200 280) scale(-1 -1)', body);

/** A colour made lighter (amount above 0) or darker. Takes #rrggbb. */
export function shade(hex: string, amount: number): string {
  const v = parseInt(hex.slice(1, 7), 16);
  const to = amount > 0 ? 255 : 0;
  const mix = (c: number): number => Math.round(c + (to - c) * Math.abs(amount));
  return `#${[v >> 16, (v >> 8) & 255, v & 255].map((c) => mix(c).toString(16).padStart(2, '0')).join('')}`;
}

export const linear = (id: string, x1: number, y1: number, x2: number, y2: number, stops: readonly (readonly [number, string, number?])[]): string =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')}</linearGradient>`;
export const radial = (id: string, cx: number, cy: number, r: number, stops: readonly (readonly [number, string, number?])[]): string =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('')}</radialGradient>`;
/** Polished metal of any colour, running across whatever is about 100 wide around the origin. */
export const metal = (id: string, color: string, span = 60): string =>
  linear(id, -span, -span, span, span, [[0, shade(color, 0.75)], [0.25, color], [0.48, shade(color, -0.45)], [0.62, shade(color, 0.5)], [0.8, color], [1, shade(color, -0.6)]]);

export type Texture = 'leather' | 'parchment' | 'stone' | 'wood' | 'cloth' | 'steel' | 'velvet';
const NOISE: Record<Texture, [frequency: string, octaves: number, strength: number]> = {
  leather: ['0.16', 3, 0.55],
  parchment: ['0.035', 5, 0.45],
  stone: ['0.06', 5, 0.7],
  wood: ['0.008 0.22', 3, 0.6],
  cloth: ['0.55', 2, 0.17],
  steel: ['0.006 0.5', 2, 0.4],
  velvet: ['0.02', 4, 0.5],
};
/** Grain laid over a whole card: light where the noise is high, dark where it is low. */
export function grain(texture: Texture, seed = 3): string {
  const [frequency, octaves, strength] = NOISE[texture];
  return (
    `<filter id="g-${texture}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}"/>` +
    `<feColorMatrix type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${n(-strength * 3)} 0 0 0 ${n(strength * 1.5)}"/></filter>` +
    `<rect width="200" height="280" filter="url(#g-${texture})"/>` +
    `<filter id="h-${texture}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}"/>` +
    `<feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 ${n(strength * 2)} 0 0 0 ${n(-strength)}"/></filter>` +
    `<rect width="200" height="280" filter="url(#h-${texture})" opacity="0.5"/>`
  );
}

export const vignette = (strength = 0.75): string =>
  `<defs>${radial('vig', 100, 130, 180, [[0.35, '#000000', 0], [1, '#000000', strength]])}${linear('sheen', 0, 0, 200, 280, [[0.18, '#ffffff', 0], [0.34, '#ffffff', 0.13], [0.5, '#ffffff', 0]])}</defs>` +
  rect(0, 0, 200, 280, 'url(#vig)') + rect(0, 0, 200, 280, 'url(#sheen)');

/** A domed stud. */
export const rivet = (x: number, y: number, r: number, color: string): string =>
  circle(x, y + r * 0.35, r, '#000000', 'opacity="0.5"') + circle(x, y, r, shade(color, -0.35)) + circle(x - r * 0.15, y - r * 0.15, r * 0.7, color) + circle(x - r * 0.3, y - r * 0.35, r * 0.28, shade(color, 0.8));
export const gem = (x: number, y: number, r: number, color: string): string =>
  poly([x, y - r * 1.35, x + r, y, x, y + r * 1.35, x - r, y], shade(color, -0.4), `stroke="${shade(color, 0.6)}" stroke-width="0.8"`) +
  poly([x, y - r * 1.35, x + r, y, x, y], shade(color, 0.3)) + poly([x, y - r * 1.35, x - r, y, x, y], shade(color, 0.65)) + poly([x, y, x + r, y, x, y + r * 1.35], color) +
  star(x - r * 0.3, y - r * 0.5, r * 0.45, '#ffffff', 4, 0.2);

/** A two-strand braid running down from (x, y0) to (x, y1). */
function braid(x: number, y0: number, y1: number, color: string, width = 4): string {
  const strand = (phase: number): string => {
    let d = '';
    for (let y = y0; y <= y1; y += 3) d += `${d ? 'L' : 'M'}${n(x + Math.sin((y - y0) / 7 + phase) * width)} ${y}`;
    return d;
  };
  return [0, Math.PI].map((p) => path(strand(p), '#000000', 4.2) + path(strand(p), color, 2.4) + path(strand(p), shade(color, 0.55), 0.8)).join('');
}
const braidAcross = (y: number, x0: number, x1: number, color: string): string => group(`translate(0 ${y}) rotate(-90)`, braid(0, x0, x1, color));

export type Style = 'arcane' | 'nordic' | 'court' | 'liberty';

/** The border that tells the theme at a glance. `tier` 0-8 adds to it. */
export function border(style: Style, bright: string, second: string, tier: number): string {
  const gold = 'url(#rim)';
  const defs = `<defs>${linear('rim', 0, 0, 200, 280, [[0, shade(bright, 0.7)], [0.2, bright], [0.35, shade(bright, -0.5)], [0.5, shade(bright, 0.55)], [0.68, bright], [0.84, shade(bright, -0.55)], [1, shade(bright, 0.3)]])}</defs>`;
  const frame = rect(3.5, 3.5, 193, 273, 'none', 'stroke="#000000" stroke-width="7" rx="11"') + rect(4.5, 4.5, 191, 271, 'none', `stroke="${gold}" stroke-width="5" rx="10"`);
  if (style === 'nordic') {
    // Iron band, braids down both sides, carved beast heads in the corners.
    const head = path('M9 46 L9 20 Q9 9 20 9 L46 9 L40 15 L27 14 L36 22 L26 21 L29 29 L22 26 L21 36 L14 27 L14 40 Z', '#000000', 1.6, gold) +
      circle(18, 18, 2.6, second) + circle(18, 18, 1, '#ffffff') + path('M14 13 Q24 12 26 18 M13 15 Q12 24 18 26', shade(bright, -0.6), 1);
    return (
      defs + frame + rect(10, 10, 180, 260, 'none', `stroke="#000000" stroke-width="6"`) + rect(10, 10, 180, 260, 'none', `stroke="${shade(bright, -0.55)}" stroke-width="3.5"`) +
      braid(14, 52, 228, gold, 3.4) + braid(186, 52, 228, gold, 3.4) + braidAcross(14, 52, 148, gold) + braidAcross(266, 52, 148, gold) +
      corners(head) + [[100, 9], [100, 271]].map(([x, y]) => rivet(x!, y!, 3.4, bright)).join('') +
      (tier >= 3 ? [[9, 140], [191, 140]].map(([x, y]) => gem(x!, y!, 4.6, second)).join('') : '') +
      (tier >= 6 ? each(8, (i) => path(`M${64 + i * 9} 22 l3 -4 l3 4 l-3 6 z`, shade(bright, 0.4), 0.8, gold)) + each(8, (i) => path(`M${64 + i * 9} 258 l3 -4 l3 4 l-3 6 z`, shade(bright, 0.4), 0.8, gold)) : '')
    );
  }
  if (style === 'court') {
    // Pebbled leather binding, double stitching and net at the corners.
    const net = each(5, (i) => path(`M10 ${14 + i * 9} L${14 + i * 9} 10`, '#ffffff', 1.1, 'none', 'opacity="0.75"')) + each(5, (i) => path(`M10 ${50 - i * 9} L${50 - i * 9} 10`, '#ffffff', 0.5, 'none', 'opacity="0.4"')) +
      each(4, (i) => path(`M10 ${10 + i * 9} L${37 - i * 9} 37`, '#ffffff', 0.9, 'none', 'opacity="0.6"')) + path('M10 52 Q34 34 52 10', gold, 3.4);
    return (
      defs + rect(8, 8, 184, 264, 'none', 'stroke="#6a2f0c" stroke-width="12" rx="10"') + rect(8, 8, 184, 264, 'none', 'stroke="#c8661c" stroke-width="8" rx="10"') +
      rect(4.6, 4.6, 190.8, 270.8, 'none', 'stroke="#fff1d0" stroke-width="1.1" stroke-dasharray="5 4" rx="11"') + rect(11.6, 11.6, 176.8, 256.8, 'none', 'stroke="#fff1d0" stroke-width="1.1" stroke-dasharray="5 4" rx="7"') +
      rect(1.5, 1.5, 197, 277, 'none', 'stroke="#000000" stroke-width="3" rx="12"') + rect(15, 15, 170, 250, 'none', `stroke="${gold}" stroke-width="2.5" rx="5"`) +
      corners(net) + (tier >= 3 ? corners(rivet(15, 15, 4.6, bright)) : '') + (tier >= 6 ? [[100, 15], [100, 265], [15, 140], [185, 140]].map(([x, y]) => gem(x!, y!, 4, bright)).join('') : '')
    );
  }
  if (style === 'liberty') {
    // Twisted rope, a row of stars and bunting swags.
    const swag = path('M16 16 Q58 46 100 20 Q142 46 184 16', '#7a0a1a', 11) + path('M16 16 Q58 46 100 20 Q142 46 184 16', '#d4172a', 8) + path('M16 16 Q58 40 100 18 Q142 40 184 16', '#ffffff', 3.4) + path('M16 14 Q58 30 100 15 Q142 30 184 14', '#1d3a8a', 4);
    const rope = (d: string): string => path(d, '#000000', 6) + path(d, gold, 4.4) + path(d, shade(bright, -0.55), 4.4, 'none', 'stroke-dasharray="1.5 4"');
    return (
      defs + frame + rope('M10 30 V250') + rope('M190 30 V250') + swag + group('translate(0 280) scale(1 -1)', swag) +
      [16, 100, 184].map((x) => star(x, 17, 9, gold, 5, 0.42, 'stroke="#000000" stroke-width="1"') + star(x, 263, 9, gold, 5, 0.42, 'stroke="#000000" stroke-width="1"')).join('') +
      (tier >= 3 ? each(9, (i) => star(19, 52 + i * 22, 3.2, '#ffffff') + star(181, 52 + i * 22, 3.2, '#ffffff')) : '') +
      (tier >= 6 ? rect(23, 34, 154, 212, 'none', `stroke="${gold}" stroke-width="1.4" rx="4"`) : '')
    );
  }
  // Arcane: scrolling filigree with a jewel in each corner.
  const scroll = path('M12 62 C12 30 30 12 62 12 M12 62 C24 60 28 50 22 45 C16 41 12 48 17 51 M62 12 C60 24 50 28 45 22 C41 16 48 12 51 17 M15 34 C26 34 34 26 34 15 M12 80 C18 72 18 66 13 62 M80 12 C72 18 66 18 62 13', gold, 2.2) +
    path('M20 44 C30 36 36 30 44 20 M22 28 l6 6 M28 22 l6 6', gold, 1);
  return (
    defs + frame + rect(10.5, 10.5, 179, 259, 'none', `stroke="${gold}" stroke-width="1.3" rx="7"`) + rect(14, 14, 172, 252, 'none', `stroke="${second}" stroke-width="0.7" rx="5" opacity="0.7"`) +
    corners(scroll + gem(24, 24, 5.4, second)) + mirrored(path('M10 100 Q20 120 10 140 Q20 160 10 180', gold, 1.6)) + [[100, 10.5], [100, 269.5]].map(([x, y]) => gem(x!, y!, 4.6, bright)).join('') +
    (tier >= 3 ? each(2, (i) => path(`M62 ${i ? 266 : 14} q19 ${i ? -13 : 13} 38 0 q19 ${i ? -13 : 13} 38 0`, gold, 1.5)) : '') +
    (tier >= 6 ? [[10.5, 140], [189.5, 140]].map(([x, y]) => gem(x!, y!, 5, bright)).join('') : '')
  );
}

/** The centrepiece: light behind, a turned metal ring and the emblem sunk into a dark field. */
export function medallion(style: Style, emblem: string, ground: string, bright: string, second: string, tier: number, y = 140): string {
  const rays = 12 + tier * 2;
  const defs = `<defs>${radial('halo', 100, y, 100, [[0, bright, 0.55], [0.55, bright, 0.16], [1, bright, 0]])}${radial('field', 100, y - 20, 84, [[0, shade(ground, 0.22)], [1, shade(ground, -0.55)]])}${linear('ring', 42, y - 58, 158, y + 58, [[0, shade(bright, 0.75)], [0.22, bright], [0.45, shade(bright, -0.55)], [0.62, shade(bright, 0.45)], [0.82, bright], [1, shade(bright, -0.6)]])}</defs>`;
  const burst = tier >= 2
    ? each(rays, (i) => {
        const a = (i / rays) * Math.PI * 2;
        const far = i % 2 ? 84 : 104;
        return poly([100 + Math.cos(a - 0.06) * 56, y + Math.sin(a - 0.06) * 56, 100 + Math.cos(a) * far, y + Math.sin(a) * far, 100 + Math.cos(a + 0.06) * 56, y + Math.sin(a + 0.06) * 56], 'url(#ring)', 'opacity="0.55"');
      })
    : '';
  const marks = style === 'court'
    ? each(36, (i) => group(`rotate(${i * 10} 100 ${y})`, rect(99.3, y - 58, 1.4, i % 3 ? 3 : 6, ground)))
    : style === 'liberty'
      ? each(13, (i) => star(100 + Math.cos((i / 13) * Math.PI * 2 - 1.57) * 55, y + Math.sin((i / 13) * Math.PI * 2 - 1.57) * 55, 3.6, ground))
      : style === 'nordic'
        ? each(24, (i) => group(`rotate(${i * 15} 100 ${y})`, path(['M97 -58 l3 8 l3 -8', 'M100 -59 v9 m-3 -6 l6 3', 'M97 -51 l6 -7 m-6 0 l6 7', 'M98 -59 v9 l5 -4'][i % 4]!.replace(/(M\d+ )(-?\d+)/, (_, a: string, b: string) => a + (y + Number(b))), ground, 1.2)))
        : each(16, (i) => circle(100 + Math.cos((i / 16) * Math.PI * 2) * 55, y + Math.sin((i / 16) * Math.PI * 2) * 55, i % 4 ? 1.5 : 3, ground));
  const shield = style === 'nordic' ? each(8, (i) => rivet(100 + Math.cos((i / 8) * Math.PI * 2 + 0.39) * 65, y + Math.sin((i / 8) * Math.PI * 2 + 0.39) * 65, 3, bright)) : '';
  return (
    defs + circle(100, y, 100, 'url(#halo)') + burst +
    circle(100, y + 4, 62, '#000000', 'opacity="0.55"') + circle(100, y, 61, 'url(#ring)', 'stroke="#000000" stroke-width="1.5"') +
    circle(100, y, 51, 'url(#field)', 'stroke="#000000" stroke-width="2"') + marks + circle(100, y, 47, 'none', `stroke="${second}" stroke-width="1" opacity="0.8"`) +
    (tier >= 5 ? circle(100, y, 66, 'none', 'stroke="url(#ring)" stroke-width="2"') : '') + shield +
    group(`translate(100 ${y + 2.5})`, emblem, 'opacity="0.45" style="filter:brightness(0)"') + group(`translate(100 ${y})`, emblem)
  );
}

/** A named plate across the foot of a card. */
export function plaque(value: string, bright: string, ink: string): string {
  const size = value.length > 17 ? 9.5 : value.length > 12 ? 11.5 : 14;
  return (
    path('M22 238 L32 232 H168 L178 238 V256 L168 262 H32 L22 256 Z', bright, 2, ink) + path('M30 237 H170 M30 257 H170', bright, 0.6) +
    text(value, 100, 251.5, size, '#fff3d6', `stroke="#000000" stroke-width="2.4" paint-order="stroke" letter-spacing="0.5"`) + rivet(27, 247, 2.4, bright) + rivet(173, 247, 2.4, bright)
  );
}

export const svg = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 280" preserveAspectRatio="none">${body}</svg>`;
