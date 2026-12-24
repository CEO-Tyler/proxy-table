// A picture as data: layers of flat shapes, so that one scene can be drawn six ways, from a child's
// crayon to a moving painting. Everything is in viewBox units.

export type Pt = readonly [number, number];

export interface Shape {
  pts: Pt[];
  fill: string;
  /** Opacity, 0..1. */
  o: number;
  /** Set for a line of this width; `pts` is then not closed. */
  w?: number;
  /** A light source: the finer styles put a halo round it. */
  glow?: number;
}

export type Motion =
  | { kind: 'drift'; by: number; dur: number }
  | { kind: 'fall' | 'rise'; dur: number }
  | { kind: 'twinkle' | 'flicker'; dur: number }
  | { kind: 'bob'; by: number; dur: number }
  | { kind: 'sway'; deg: number; at: Pt; dur: number }
  | { kind: 'fly'; by: Pt; dur: number };

export interface Layer {
  shapes: Shape[];
  motion?: Motion;
}

export class Scene {
  sky: readonly [string, string, string] = ['#101830', '#2a3a68', '#6a5a80'];
  readonly layers: Layer[] = [{ shapes: [] }];

  constructor(
    readonly w: number,
    readonly h: number,
  ) {}

  /** Starts a new layer, which may move in the finest style. */
  layer(motion?: Motion): this {
    this.layers.push(motion ? { shapes: [], motion } : { shapes: [] });
    return this;
  }

  private add(shape: Shape): this {
    this.layers[this.layers.length - 1]!.shapes.push(shape);
    return this;
  }

  poly(pts: readonly number[] | Pt[], fill: string, o = 1, glow?: number): this {
    const points: Pt[] = typeof pts[0] === 'number' ? pairs(pts as readonly number[]) : [...(pts as Pt[])];
    return this.add(glow ? { pts: points, fill, o, glow } : { pts: points, fill, o });
  }

  rect(x: number, y: number, w: number, h: number, fill: string, o = 1, glow?: number): this {
    return this.poly([x, y, x + w, y, x + w, y + h, x, y + h], fill, o, glow);
  }

  oval(x: number, y: number, rx: number, ry: number, fill: string, o = 1, glow?: number): this {
    const n = Math.max(10, Math.min(36, Math.round((rx + ry) / 8)));
    return this.poly(Array.from({ length: n }, (_, i): Pt => [x + Math.cos((i / n) * Math.PI * 2) * rx, y + Math.sin((i / n) * Math.PI * 2) * ry]), fill, o, glow);
  }

  circle(x: number, y: number, r: number, fill: string, o = 1, glow?: number): this {
    return this.oval(x, y, r, r, fill, o, glow);
  }

  line(pts: readonly number[] | Pt[], color: string, width: number, o = 1, glow?: number): this {
    const points: Pt[] = typeof pts[0] === 'number' ? pairs(pts as readonly number[]) : [...(pts as Pt[])];
    return this.add(glow ? { pts: points, fill: color, o, w: width, glow } : { pts: points, fill: color, o, w: width });
  }

  arc(x: number, y: number, rx: number, ry: number, from: number, to: number, color: string, width: number, o = 1): this {
    return this.line(Array.from({ length: 25 }, (_, i): Pt => {
      const a = from + ((to - from) * i) / 24;
      return [x + Math.cos(a) * rx, y + Math.sin(a) * ry];
    }), color, width, o);
  }
}

const pairs = (v: readonly number[]): Pt[] => Array.from({ length: v.length / 2 }, (_, i): Pt => [v[i * 2]!, v[i * 2 + 1]!]);

export function mix(a: string, b: string, t: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const part = (shift: number): number => Math.round(((x >> shift) & 255) + (((y >> shift) & 255) - ((x >> shift) & 255)) * t);
  return `#${((1 << 24) | (part(16) << 16) | (part(8) << 8) | part(0)).toString(16).slice(1)}`;
}

export function seeded(seed: number): () => number {
  let s = (Math.abs(seed) % 2147483646) + 1;
  for (let i = 0; i < 4; i++) s = (s * 48271) % 2147483647;
  return () => (s = (s * 48271) % 2147483647) / 2147483647;
}

// ---- drawing it --------------------------------------------------------------------------------

/** 0 crayon, 1 pencil and chalk, 2 flat, 3 pixel art, 4 painted, 5 painted and moving. */
export type Style = 0 | 1 | 2 | 3 | 4 | 5;

const n1 = (v: number): string => String(Math.round(v * 10) / 10);
const pathOf = (pts: readonly Pt[], closed: boolean): string => `M${pts.map(([x, y]) => `${n1(x)} ${n1(y)}`).join('L')}${closed ? 'z' : ''}`;

const flat = (s: Shape): string =>
  s.w === undefined
    ? `<path d="${pathOf(s.pts, true)}" fill="${s.fill}"${s.o < 1 ? ` opacity="${s.o}"` : ''}/>`
    : `<path d="${pathOf(s.pts, false)}" fill="none" stroke="${s.fill}" stroke-width="${s.w}" stroke-linecap="round" stroke-linejoin="round"${s.o < 1 ? ` opacity="${s.o}"` : ''}/>`;

/** Points every so often along the edge, each nudged: a hand that cannot hold still. */
function shaky(s: Shape, step: number, by: number, rand: () => number): Pt[] {
  const out: Pt[] = [];
  const n = s.pts.length;
  for (let i = 0; i < (s.w === undefined ? n : n - 1); i++) {
    const [ax, ay] = s.pts[i]!;
    const [bx, by2] = s.pts[(i + 1) % n]!;
    const parts = Math.max(1, Math.round(Math.hypot(bx - ax, by2 - ay) / step));
    for (let k = 0; k < parts; k++) out.push([ax + ((bx - ax) * k) / parts + (rand() - 0.5) * by, ay + ((by2 - ay) * k) / parts + (rand() - 0.5) * by]);
  }
  if (s.w !== undefined) out.push(s.pts[n - 1]!);
  return out;
}

/**
 * The shapes a child or a quick sketch would bother with: all the big ones, and one in five of the
 * little repeated things (heads in a crowd, flecks, windows).
 */
function roughly(layer: Layer): Shape[] {
  let small = 0;
  return layer.shapes.filter((s) => {
    const { w, h } = boundsOf(s);
    return Math.max(w, h) >= 40 || small++ % 5 === 0;
  });
}

/** Crayon on dark sugar paper: bright, waxy, over the lines twice and never filled in properly. */
function crayon(scene: Scene, seed: number): string {
  const rand = seeded(seed);
  const paper = mix(scene.sky[0], '#10101c', 0.55);
  let out = `<rect width="${scene.w}" height="${scene.h}" fill="${paper}"/>`;
  const scribble = (y: number, color: string): string => {
    const pts: Pt[] = [];
    for (let x = -20; x <= scene.w + 20; x += 46) pts.push([x + rand() * 30, y + (pts.length % 2 ? 46 : -14) + rand() * 30]);
    return `<path d="${pathOf(pts, false)}" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="round" opacity="0.22"/>`;
  };
  out += scribble(60, scene.sky[1]) + scribble(130, scene.sky[2]);
  for (const layer of scene.layers) {
    for (const s of roughly(layer)) {
      const color = mix(s.fill, '#ffffff', 0.18);
      if (s.w === undefined) out += `<path d="${pathOf(shaky(s, 34, 11, rand), true)}" fill="${color}" fill-opacity="${n1(s.o * 0.3)}" stroke="${color}" stroke-width="7" stroke-linejoin="round" opacity="${s.o < 0.4 ? 0.45 : 0.9}"/>`;
      else out += `<path d="${pathOf(shaky(s, 34, 12, rand), false)}" fill="none" stroke="${color}" stroke-width="${Math.max(6, s.w)}" stroke-linecap="round" opacity="${n1(s.o * 0.9)}"/>`;
      if (s.w === undefined && s.o > 0.6) out += `<path d="${pathOf(shaky(s, 46, 22, rand), true)}" fill="none" stroke="${color}" stroke-width="3" opacity="0.45"/>`;
    }
  }
  return out;
}

/** White and coloured pencil on a dark squared notebook, hatched. */
function pencil(scene: Scene, seed: number): string {
  const rand = seeded(seed);
  const paper = mix(scene.sky[0], '#0c1220', 0.6);
  let out = `<defs><pattern id="h" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><path d="M0 0V14" stroke="#ffffff" stroke-width="2"/></pattern><pattern id="q" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M40 0H0V40" fill="none" stroke="#8fb4ff" stroke-width="1" opacity="0.2"/></pattern></defs>`;
  out += `<rect width="${scene.w}" height="${scene.h}" fill="${paper}"/><rect width="${scene.w}" height="${scene.h}" fill="url(#q)"/><path d="M110 0V${scene.h}" stroke="#ff7a8a" stroke-width="2.5" opacity="0.45"/>`;
  for (const layer of scene.layers) {
    for (const s of roughly(layer)) {
      const color = mix(s.fill, '#ffffff', 0.45);
      if (s.w === undefined) {
        const d = pathOf(shaky(s, 80, 3, rand), true);
        out += `<path d="${d}" fill="${paper}" fill-opacity="${n1(s.o * 0.55)}" stroke="${color}" stroke-width="2.6" stroke-linejoin="round" opacity="${s.o < 0.4 ? 0.4 : 0.95}"/>`;
        if (s.o > 0.5) out += `<path d="${d}" fill="url(#h)" opacity="0.13"/><path d="${pathOf(shaky(s, 90, 7, rand), true)}" fill="none" stroke="${color}" stroke-width="1" opacity="0.4"/>`;
      } else out += `<path d="${pathOf(shaky(s, 70, 3, rand), false)}" fill="none" stroke="${color}" stroke-width="${Math.min(5, s.w)}" stroke-linecap="round" opacity="${n1(s.o)}"/>`;
    }
  }
  return out;
}

const PIXELS_WIDE = 200;
const rgbOf = (hex: string): [number, number, number] => {
  const v = parseInt(hex.slice(1), 16);
  return [v >> 16, (v >> 8) & 255, v & 255];
};

/** A line as the quadrilaterals it covers. */
function quads(s: Shape, min: number): Pt[][] {
  const half = Math.max(min, s.w!) / 2;
  return s.pts.slice(1).map((b, i): Pt[] => {
    const a = s.pts[i]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = (-(b[1] - a[1]) / len) * half;
    const ny = ((b[0] - a[0]) / len) * half;
    return [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]];
  });
}

/** Real pixel art: the shapes are filled into a small grid, row by row, and each run is one block. */
function pixel(scene: Scene): string {
  const cell = scene.w / PIXELS_WIDE;
  const rows = Math.ceil(scene.h / cell);
  const grid = new Uint8ClampedArray(PIXELS_WIDE * rows * 3);
  const [top, middle, bottom] = scene.sky.map(rgbOf) as [[number, number, number], [number, number, number], [number, number, number]];
  const bands = 14;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < PIXELS_WIDE; x++) {
      // Banded sky, with a checkerboard where two bands meet.
      const exact = (y / rows) * bands;
      const band = Math.floor(exact) + (exact % 1 > 0.6 && (x + y) % 2 ? 1 : 0);
      const t = Math.min(1, band / bands);
      const [from, to, k] = t < 0.55 ? [top, middle, t / 0.55] : [middle, bottom, (t - 0.55) / 0.45];
      for (let c = 0; c < 3; c++) grid[(y * PIXELS_WIDE + x) * 3 + c] = from[c]! + (to[c]! - from[c]!) * k;
    }
  }
  const fill = (pts: readonly Pt[], color: [number, number, number], alpha: number): void => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const [, y] of pts) {
      lo = Math.min(lo, y);
      hi = Math.max(hi, y);
    }
    for (let row = Math.max(0, Math.floor(lo / cell)); row <= Math.min(rows - 1, Math.floor(hi / cell)); row++) {
      const y = (row + 0.5) * cell;
      const cross: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [ax, ay] = pts[i]!;
        const [bx, by] = pts[(i + 1) % pts.length]!;
        if (ay <= y !== by <= y) cross.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
      cross.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cross.length; i += 2) {
        const first = Math.max(0, Math.round(cross[i]! / cell));
        const last = Math.min(PIXELS_WIDE, Math.max(Math.round(cross[i + 1]! / cell), first + 1));
        for (let x = first; x < last; x++) {
          const at = (row * PIXELS_WIDE + x) * 3;
          for (let c = 0; c < 3; c++) grid[at + c] = grid[at + c]! + (color[c]! - grid[at + c]!) * alpha;
        }
      }
    }
  };
  for (const layer of scene.layers) {
    for (const s of layer.shapes) {
      const color = rgbOf(s.fill);
      if (s.w === undefined) fill(s.pts, color, s.o);
      else for (const quad of quads(s, cell)) fill(quad, color, s.o);
    }
  }
  // One path per colour, coarsened a little so that there are few of them.
  const byColor = new Map<string, string>();
  for (let y = 0; y < rows; y++) {
    let start = 0;
    let last = '';
    for (let x = 0; x <= PIXELS_WIDE; x++) {
      const at = (y * PIXELS_WIDE + x) * 3;
      const color = x < PIXELS_WIDE ? `#${[0, 1, 2].map((c) => Math.min(255, Math.round(grid[at + c]! / 10) * 10).toString(16).padStart(2, '0')).join('')}` : '';
      if (color === last) continue;
      if (last) byColor.set(last, `${byColor.get(last) ?? ''}M${start} ${y}h${x - start}v1h${start - x}z`);
      start = x;
      last = color;
    }
  }
  return `<g transform="scale(${cell})" shape-rendering="crispEdges">${[...byColor].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('')}</g>`;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The painted look of some layers: gradients for the big shapes, halos round the lights. */
function paint(scene: Scene, layers: readonly Layer[], from: number): { defs: string; body: string } {
  const bottom = scene.sky[2];
  let defs = '';
  const halos = new Map<string, string>();
  const halo = (color: string): string => {
    let id = halos.get(color);
    if (!id) {
      id = `g${halos.size}`;
      halos.set(color, id);
      defs += `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="0.75"/><stop offset="0.35" stop-color="${color}" stop-opacity="0.28"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
    }
    return `url(#${id})`;
  };
  const shades = new Map<string, string>();
  /** Lit from above, sunk in shadow below. */
  const shade = (color: string): string => {
    let id = shades.get(color);
    if (!id) {
      id = `s${shades.size}`;
      shades.set(color, id);
      defs += `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${mix(color, '#ffffff', 0.22)}"/><stop offset="0.45" stop-color="${color}"/><stop offset="1" stop-color="${mix(color, '#05040c', 0.38)}"/></linearGradient>`;
    }
    return `url(#${id})`;
  };
  let body = '';
  layers.forEach((layer, n) => {
    const i = from + n;
    for (const s of layer.shapes) {
      const { x, y, w: wide, h: tall } = boundsOf(s);
      if (s.glow) body += `<circle cx="${n1(x + wide / 2)}" cy="${n1(y + tall / 2)}" r="${n1(Math.max(wide, tall) / 2 + s.glow)}" fill="${halo(s.fill)}"/>`;
      if (s.w === undefined && wide > 60 && tall > 40) {
        body += `<path d="${pathOf(s.pts, true)}" fill="${shade(s.fill)}" stroke="${mix(s.fill, '#ffffff', 0.5)}" stroke-width="1.6" stroke-opacity="0.35"${s.o < 1 ? ` opacity="${s.o}"` : ''}/>`;
      } else body += flat(s);
    }
    // Haze between the far layers, so the distance reads.
    if (i && i < scene.layers.length / 2 && i % 2 === 0 && !layer.motion) body += `<rect y="${scene.h * 0.35}" width="${scene.w}" height="${scene.h * 0.65}" fill="${bottom}" opacity="0.07"/>`;
  });
  return { defs, body };
}

function boundsOf(s: Shape): Box {
  const xs = s.pts.map((p) => p[0]);
  const ys = s.pts.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

const skyRect = (scene: Scene): string => `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${scene.sky[0]}"/><stop offset="0.55" stop-color="${scene.sky[1]}"/><stop offset="1" stop-color="${scene.sky[2]}"/></linearGradient>`;
const vignette = '<radialGradient id="vg" cx="50%" cy="45%" r="75%"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.6"/></radialGradient>';
const svg = (box: Box, body: string, fit = 'xMidYMid slice'): string => `<svg xmlns="http://www.w3.org/2000/svg" width="${n1(box.w)}" height="${n1(box.h)}" viewBox="${n1(box.x)} ${n1(box.y)} ${n1(box.w)} ${n1(box.h)}" preserveAspectRatio="${fit}">${body}</svg>`;

/** A slice of a painted scene: a picture, where it sits, and how it moves. */
export interface Piece {
  svg: string;
  box: Box;
  motion?: Motion;
}

/**
 * The painted scene taken apart, so that a page can move the pieces itself: still layers that follow
 * one another are one picture, and each moving layer is its own, cut down to what it covers.
 */
export function pieces(scene: Scene): Piece[] {
  const whole: Box = { x: 0, y: 0, w: scene.w, h: scene.h };
  const out: Piece[] = [];
  let run: Layer[] = [];
  let start = 0;
  const flush = (): void => {
    const first = out.length === 0;
    if (!run.some((l) => l.shapes.length) && !first) return;
    const { defs, body } = paint(scene, run, start);
    const sky = first ? `<rect width="${scene.w}" height="${scene.h}" fill="url(#sky)"/>` : '';
    out.push({ box: whole, svg: svg(whole, `<defs>${first ? skyRect(scene) : ''}${defs}</defs>${sky}${body}`, 'none') });
    run = [];
  };
  scene.layers.forEach((layer, i) => {
    const motion = layer.motion;
    if (!motion) {
      if (!run.length) start = i;
      run.push(layer);
      return;
    }
    if (!layer.shapes.length) return;
    flush();
    let box = whole;
    if (motion.kind !== 'fall' && motion.kind !== 'rise') {
      const all = layer.shapes.map((s) => {
        const b = boundsOf(s);
        const pad = (s.glow ?? 0) + (s.w ?? 2);
        return { x0: b.x - pad, y0: b.y - pad, x1: b.x + b.w + pad, y1: b.y + b.h + pad };
      });
      const x = Math.min(...all.map((b) => b.x0));
      const y = Math.min(...all.map((b) => b.y0));
      box = { x, y, w: Math.max(...all.map((b) => b.x1)) - x, h: Math.max(...all.map((b) => b.y1)) - y };
    }
    const { defs, body } = paint(scene, [layer], i);
    out.push({ box, motion, svg: svg(box, `<defs>${defs}</defs>${body}`, 'none') });
  });
  flush();
  return out;
}

/** Bright specks that drift up in front of everything in the finest style. */
export function motes(scene: Scene): Piece {
  const rand = seeded(91);
  const box: Box = { x: 0, y: 0, w: scene.w, h: scene.h };
  const body = Array.from({ length: 60 }, () => `<circle cx="${n1(rand() * scene.w)}" cy="${n1(rand() * scene.h)}" r="${n1(1 + rand() * rand() * 6)}" fill="#fff" opacity="${n1(0.1 + rand() * 0.3)}"/>`).join('');
  return { box, motion: { kind: 'rise', dur: 46 }, svg: svg(box, body, 'none') };
}

function painted(scene: Scene): string {
  const { defs, body } = paint(scene, scene.layers, 0);
  return `<defs>${skyRect(scene)}${vignette}${defs}</defs><rect width="${scene.w}" height="${scene.h}" fill="url(#sky)"/>${body}<rect width="${scene.w}" height="${scene.h}" fill="url(#vg)"/>`;
}

/** The scene as a whole SVG document in the given style. */
export function draw(scene: Scene, style: Style, seed = 1): string {
  const body =
    style === 0 ? crayon(scene, seed)
    : style === 1 ? pencil(scene, seed)
    : style === 2 ? `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${scene.sky[0]}"/><stop offset="0.55" stop-color="${scene.sky[1]}"/><stop offset="1" stop-color="${scene.sky[2]}"/></linearGradient></defs><rect width="${scene.w}" height="${scene.h}" fill="url(#sky)"/>${scene.layers.map((l) => l.shapes.map(flat).join('')).join('')}`
    : style === 3 ? pixel(scene)
    : painted(scene);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${scene.w}" height="${scene.h}" viewBox="0 0 ${scene.w} ${scene.h}" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
}
