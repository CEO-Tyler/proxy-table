// The things scenes are built from.
import { mix, seeded, type Pt, type Scene } from './scene.js';

export const W = 1600;
export const H = 900;

export function stars(s: Scene, seed: number, count: number, color = '#ffffff', down = 460): void {
  const rand = seeded(seed);
  for (let group = 0; group < 3; group++) {
    s.layer({ kind: 'twinkle', dur: 2.2 + group });
    for (let i = 0; i < count / 3; i++) {
      const x = rand() * W;
      const y = rand() * down;
      const r = 1.6 + rand() * rand() * 4.5;
      if (r > 4.2) s.poly([x, y - r * 3, x + r * 0.7, y - r * 0.7, x + r * 3, y, x + r * 0.7, y + r * 0.7, x, y + r * 3, x - r * 0.7, y + r * 0.7, x - r * 3, y, x - r * 0.7, y - r * 0.7], color);
      else s.circle(x, y, r, color, 0.5 + rand() * 0.5);
    }
  }
}

export function sun(s: Scene, x: number, y: number, r: number, color: string): void {
  s.layer();
  s.circle(x, y, r * 1.55, color, 0.14);
  s.circle(x, y, r * 1.25, color, 0.22);
  s.circle(x, y, r, color, 1, r * 2.6);
}

export function moon(s: Scene, x: number, y: number, r: number, color = '#f4f0dc'): void {
  s.layer();
  s.circle(x, y, r, color, 1, r * 2.2);
  const dark = mix(color, '#48506a', 0.3);
  s.circle(x - r * 0.3, y - r * 0.2, r * 0.22, dark);
  s.circle(x + r * 0.35, y + r * 0.25, r * 0.16, dark);
  s.circle(x + r * 0.1, y - r * 0.5, r * 0.1, dark);
}

export function clouds(s: Scene, seed: number, count: number, color: string, y: number, o = 0.5): void {
  const rand = seeded(seed);
  for (let i = 0; i < count; i++) {
    s.layer({ kind: 'drift', by: 60 + rand() * 120, dur: 40 + rand() * 40 });
    const x = (i / count) * W + rand() * 200;
    const cy = y + rand() * 110;
    const k = 0.7 + rand();
    s.oval(x, cy, 130 * k, 24 * k, color, o);
    s.oval(x - 40 * k, cy - 18 * k, 60 * k, 30 * k, color, o);
    s.oval(x + 30 * k, cy - 26 * k, 74 * k, 38 * k, color, o);
  }
}

export function aurora(s: Scene, seed: number, colors: readonly string[]): void {
  const rand = seeded(seed);
  colors.forEach((color, band) => {
    s.layer({ kind: 'drift', by: (band % 2 ? -1 : 1) * 130, dur: 17 + band * 6 });
    const top: Pt[] = [];
    const under: Pt[] = [];
    for (let x = -200; x <= W + 200; x += 100) {
      const y = 70 + band * 55 + Math.sin(x / 210 + band * 2) * 55 + rand() * 30;
      top.push([x, y]);
      under.unshift([x, y + 80 + rand() * 90]);
    }
    s.poly([...top, ...under], color, 0.24);
    s.line(top, color, 6, 0.6);
  });
}

/** A range across the whole width. `peaks` high points; `snow` caps them. */
export function mountains(s: Scene, seed: number, base: number, rise: number, color: string, peaks = 5, snow?: string): void {
  const rand = seeded(seed);
  const tops: Pt[] = [];
  const line: Pt[] = [[-40, base]];
  for (let i = 0; i <= peaks * 2; i++) {
    const x = (i / (peaks * 2)) * (W + 80) - 40 + (rand() - 0.5) * 60;
    const up = i % 2 ? rise * (0.6 + rand() * 0.5) : rise * rand() * 0.3;
    line.push([x, base - up]);
    if (i % 2) tops.push([x, base - up]);
  }
  line.push([W + 40, base], [W + 40, H + 40], [-40, H + 40]);
  s.layer().poly(line, color);
  for (const [x, y] of tops) {
    s.poly([x, y, x + rise * 0.34, y + rise * 0.62, x + rise * 0.1, y + rise * 0.44, x, y + rise * 0.6], mix(color, '#000000', 0.28), 0.7);
    if (snow) s.poly([x, y, x + rise * 0.2, y + rise * 0.3, x + rise * 0.08, y + rise * 0.24, x - rise * 0.02, y + rise * 0.36, x - rise * 0.1, y + rise * 0.22, x - rise * 0.2, y + rise * 0.3], snow);
  }
}

export function hills(s: Scene, seed: number, base: number, rise: number, color: string): void {
  const rand = seeded(seed);
  const phase = rand() * 6;
  const pts: Pt[] = [];
  for (let x = -40; x <= W + 40; x += 80) pts.push([x, base - Math.sin(x / 260 + phase) * rise * 0.6 - rand() * rise * 0.4]);
  s.layer().poly([...pts, [W + 40, H + 40], [-40, H + 40]], color);
}

export function ground(s: Scene, y: number, color: string): void {
  s.layer().rect(-40, y, W + 80, H - y + 40, color);
}

export function water(s: Scene, seed: number, y: number, color: string, shine: string, reflectX?: number): void {
  const rand = seeded(seed);
  s.layer().rect(-40, y, W + 80, H - y + 40, color);
  s.layer({ kind: 'drift', by: 90, dur: 9 });
  for (let i = 0; i < 70; i++) {
    const wy = y + 8 + rand() * (H - y - 10);
    const x = rand() * W;
    const len = 20 + ((wy - y) / (H - y)) * 90;
    s.line([x, wy, x + len, wy], shine, 3, 0.2 + rand() * 0.35);
  }
  if (reflectX !== undefined) {
    s.layer({ kind: 'flicker', dur: 3.4 });
    for (let i = 0; i < 14; i++) {
      const wy = y + 12 + i * ((H - y) / 15);
      const half = 70 - i * 3 + rand() * 40;
      s.line([reflectX - half, wy, reflectX + half, wy], shine, 7, 0.55 - i * 0.025);
    }
  }
}

export function pine(s: Scene, x: number, y: number, h: number, color: string, snow?: string): void {
  s.rect(x - h * 0.03, y - h * 0.14, h * 0.06, h * 0.16, '#2a1a10');
  for (let i = 0; i < 3; i++) {
    const top = y - h + i * h * 0.22;
    const half = h * (0.14 + i * 0.07);
    s.poly([x, top, x + half, top + h * 0.38, x - half, top + h * 0.38], color);
    if (snow) s.poly([x, top, x + half * 0.45, top + h * 0.17, x, top + h * 0.13, x - half * 0.45, top + h * 0.17], snow, 0.85);
  }
}

export function forest(s: Scene, seed: number, y: number, count: number, h: number, color: string, snow?: string, from = 0, to = W): void {
  const rand = seeded(seed);
  s.layer();
  for (let i = 0; i < count; i++) pine(s, from + ((i + rand() * 0.8) / count) * (to - from), y + rand() * 24, h * (0.65 + rand() * 0.7), mix(color, '#000000', rand() * 0.25), snow);
}

/** A skyline, with windows that come and go. */
export function city(s: Scene, seed: number, base: number, color: string, light: string, tall: number, from = -20, to = W + 20): void {
  const rand = seeded(seed);
  const windows: [number, number][] = [];
  s.layer();
  for (let x = from; x < to; ) {
    const w = 54 + rand() * 80;
    const h = tall * (0.3 + rand() * 0.7);
    s.rect(x, base - h, w, h + H - base + 40, color);
    if (rand() > 0.6) s.rect(x + w * 0.3, base - h - 26, w * 0.4, 28, color);
    if (rand() > 0.7) s.line([x + w / 2, base - h - 20, x + w / 2, base - h - 80], color, 5);
    for (let wy = base - h + 16; wy < base - 14; wy += 28) for (let wx = x + 10; wx < x + w - 14; wx += 22) if (rand() > 0.66) windows.push([wx, wy]);
    x += w + 4;
  }
  for (let group = 0; group < 3; group++) {
    s.layer({ kind: 'flicker', dur: 2.6 + group * 1.3 });
    windows.forEach(([x, y], i) => i % 3 === group && s.rect(x, y, 9, 13, light, 0.85));
  }
}

/** A keep or a tower with a pointed or flat top and lit slits. */
export function tower(s: Scene, x: number, base: number, w: number, h: number, stone: string, roof: string, light = '#ffd27a'): void {
  s.rect(x - w / 2, base - h, w, h, stone);
  s.rect(x, base - h, w / 2, h, mix(stone, '#000000', 0.22), 0.8);
  if (roof) s.poly([x - w * 0.66, base - h, x, base - h - w * 1.35, x + w * 0.66, base - h], roof);
  else for (let i = 0; i < 4; i++) s.rect(x - w / 2 + i * (w / 3.5), base - h - 16, w / 7, 18, stone);
  for (let y = base - h + 22; y < base - 30; y += 52) s.rect(x - 6, y, 12, 24, light, 0.95, 20);
}

export function house(s: Scene, x: number, base: number, w: number, wall: string, roof: string, light = '#ffce6a'): void {
  const h = w * 0.55;
  s.rect(x - w / 2, base - h, w, h, wall);
  s.poly([x - w * 0.62, base - h, x, base - h - w * 0.5, x + w * 0.62, base - h], roof);
  s.rect(x - w * 0.08, base - h * 0.6, w * 0.16, h * 0.6, mix(wall, '#000000', 0.5));
  s.rect(x - w * 0.34, base - h * 0.66, w * 0.14, h * 0.3, light, 1, 16);
  s.rect(x + w * 0.2, base - h * 0.66, w * 0.14, h * 0.3, light, 1, 16);
  s.rect(x + w * 0.24, base - h - w * 0.42, w * 0.1, w * 0.22, mix(wall, '#000000', 0.3));
}

export function smoke(s: Scene, x: number, y: number, color = '#b8b8c8'): void {
  s.layer({ kind: 'bob', by: -18, dur: 5 });
  for (let i = 0; i < 6; i++) s.circle(x + Math.sin(i * 1.4) * 14 + i * 9, y - i * 34, 12 + i * 5, color, 0.3 - i * 0.035);
}

export function flame(s: Scene, x: number, y: number, size: number): void {
  s.layer({ kind: 'flicker', dur: 1.3 });
  s.poly([x - size, y, x - size * 0.6, y - size * 1.3, x - size * 0.2, y - size * 0.8, x + size * 0.1, y - size * 2.4, x + size * 0.5, y - size, x + size, y - size * 1.5, x + size * 0.9, y], '#ff8a2a', 1, size * 3);
  s.poly([x - size * 0.5, y, x - size * 0.1, y - size * 1.3, x + size * 0.25, y - size * 0.6, x + size * 0.45, y - size, x + size * 0.5, y], '#ffe07a');
}

/** Things drifting down or up the whole screen: snow, confetti, embers, leaves, petals. */
export function particles(s: Scene, seed: number, kind: 'fall' | 'rise', count: number, colors: readonly string[], size = 6, dur = 18): void {
  const rand = seeded(seed);
  s.layer({ kind, dur });
  for (let i = 0; i < count; i++) {
    const x = rand() * W;
    const y = rand() * H;
    const r = size * (0.4 + rand() * 0.9);
    const a = rand() * 6;
    const color = colors[i % colors.length]!;
    if (colors.length > 2) s.poly([x, y, x + Math.cos(a) * r * 2, y + Math.sin(a) * r * 2, x + Math.cos(a) * r * 2 - Math.sin(a) * r, y + Math.sin(a) * r * 2 + Math.cos(a) * r, x - Math.sin(a) * r, y + Math.cos(a) * r], color, 0.85);
    else s.circle(x, y, r * 0.6, color, 0.35 + rand() * 0.55);
  }
}

export function beam(s: Scene, x: number, y: number, tx: number, ty: number, spread: number, color: string, o = 0.18): void {
  s.layer({ kind: 'sway', deg: 7, at: [x, y], dur: 6 + (x % 5) });
  s.poly([x - 12, y, x + 12, y, tx + spread, ty, tx - spread, ty], color, o);
  s.poly([x - 6, y, x + 6, y, tx + spread * 0.4, ty, tx - spread * 0.4, ty], color, o);
  s.circle(x, y, 18, '#ffffff', 0.95, 70);
}

/** Rows of heads, with phone lights and flashes among them. */
export function crowd(s: Scene, seed: number, top: number, rows: number, shirts: readonly string[]): void {
  const rand = seeded(seed);
  for (let row = 0; row < rows; row++) {
    s.layer(row % 2 ? { kind: 'bob', by: -7, dur: 1.1 + row * 0.2 } : undefined);
    const y = top + row * 34;
    s.rect(-40, y + 16, W + 80, 36, '#0d0a14');
    for (let x = (row % 2) * 18; x < W; x += 36 + rand() * 8) {
      const shirt = mix(shirts[Math.floor(rand() * shirts.length)]!, '#0d0a14', 0.55 - row * 0.07);
      s.oval(x, y + 24, 16, 18, shirt);
      s.circle(x, y, 9 + rand() * 2, mix('#c89a78', '#0d0a14', 0.5 - row * 0.05));
      if (rand() > 0.95) s.line([x + 8, y + 16, x + 22, y - 14], shirt, 7);
    }
  }
  s.layer({ kind: 'twinkle', dur: 1.4 });
  for (let i = 0; i < 26; i++) s.circle(rand() * W, top + rand() * rows * 34, 3.5, '#ffffff', 1, 14);
}

/** A floor running away to the horizon: boards or tiles. */
export function floor(s: Scene, horizon: number, color: string, seam: string, boards = 22): void {
  s.layer().rect(-40, horizon, W + 80, H - horizon + 40, color);
  for (let i = -boards; i <= boards; i++) {
    const x = W / 2 + i * (W / boards) * 0.55;
    if (i % 2 === 0) s.poly([x, horizon, x + (W / boards) * 0.55, horizon, W / 2 + (i + 1) * (W / boards) * 2.1, H, W / 2 + i * (W / boards) * 2.1, H], mix(color, '#000000', 0.1), 0.7);
    s.line([x, horizon, W / 2 + i * (W / boards) * 2.1, H], seam, 2, 0.5);
  }
  for (let k = 1; k < 7; k++) s.line([0, horizon + (H - horizon) * (k / 7) ** 1.7, W, horizon + (H - horizon) * (k / 7) ** 1.7], seam, 1.5, 0.25);
}

/** A hoop on its stand, seen from the floor. */
export function goal(s: Scene, x: number, y: number, k: number, pole = true): void {
  s.layer();
  if (pole) s.line([x, y + 60 * k, x, y + 330 * k], '#596070', 18 * k);
  s.rect(x - 120 * k, y - 100 * k, 240 * k, 160 * k, '#e8f4ff', 0.22);
  s.line([x - 120 * k, y - 100 * k, x + 120 * k, y - 100 * k, x + 120 * k, y + 60 * k, x - 120 * k, y + 60 * k, x - 120 * k, y - 100 * k], '#e8f0fa', 7 * k);
  s.line([x - 45 * k, y - 34 * k, x + 45 * k, y - 34 * k, x + 45 * k, y + 34 * k, x - 45 * k, y + 34 * k, x - 45 * k, y - 34 * k], '#ff6a2a', 6 * k);
  for (let i = 0; i <= 6; i++) s.line([x - 54 * k + i * 18 * k, y + 52 * k, x - 30 * k + i * 10 * k, y + 130 * k], '#f4f4f8', 3 * k, 0.8);
  s.line([x - 42 * k, y + 92 * k, x + 42 * k, y + 92 * k], '#f4f4f8', 3 * k, 0.8);
  s.arc(x, y + 52 * k, 56 * k, 14 * k, 0, Math.PI * 2, '#ff6a2a', 9 * k);
}

export function ball(s: Scene, x: number, y: number, r: number): void {
  s.circle(x, y, r, '#e8761c', 1, r * 0.7);
  s.circle(x - r * 0.25, y - r * 0.3, r * 0.45, '#ffaa4a', 0.55);
  const seam = '#3a1a05';
  s.line([x - r, y, x + r, y], seam, r * 0.07);
  s.line([x, y - r, x, y + r], seam, r * 0.07);
  s.arc(x - r * 1.35, y, r, r, -0.75, 0.75, seam, r * 0.07);
  s.arc(x + r * 1.35, y, r, r, Math.PI - 0.75, Math.PI + 0.75, seam, r * 0.07);
}

/** A dragon on the wing, `k` about 1 for a big one. */
export function dragon(s: Scene, x: number, y: number, k: number, color: string, way = 1): void {
  const p = (v: number[]): number[] => v.map((n, i) => (i % 2 ? y + n * k : x + n * k * way));
  s.layer({ kind: 'bob', by: 26, dur: 3.6 });
  s.poly(p([-10, -6, -60, -96, -170, -120, -128, -74, -160, -48, -104, -40, -128, -10, -60, -10, -30, 8]), mix(color, '#000000', 0.25));
  s.poly(p([14, -6, 58, -112, 190, -150, 140, -88, 176, -62, 112, -44, 132, -12, 66, -8, 36, 10]), color);
  s.poly(p([-78, 6, -30, -14, 40, -10, 78, -30, 112, -34, 150, -20, 108, -14, 88, 0, 46, 20, -20, 24, -86, 14, -150, 40, -210, 26, -178, 20, -214, -2, -160, 14]), color);
  s.poly(p([100, -34, 96, -56, 112, -36]), color);
  s.circle(x + 122 * k * way, y - 24 * k, 4 * k, '#ffb02a', 1, 16 * k);
}

export function bird(s: Scene, x: number, y: number, k: number, color: string): void {
  s.line([x - 26 * k, y - 4 * k, x - 12 * k, y - 14 * k, x, y, x + 12 * k, y - 14 * k, x + 26 * k, y - 4 * k], color, 4.5 * k);
}

export function eagle(s: Scene, x: number, y: number, k: number): void {
  const p = (v: number[]): number[] => v.map((n, i) => (i % 2 ? y + n * k : x + n * k));
  s.layer({ kind: 'fly', by: [260, -30], dur: 26 });
  const wing = '#3c220f';
  s.poly(p([-12, 0, -60, -34, -130, -44, -122, -30, -138, -26, -120, -16, -134, -8, -100, -2, -110, 8, -58, 8, -14, 16]), wing);
  s.poly(p([12, 0, 60, -34, 130, -44, 122, -30, 138, -26, 120, -16, 134, -8, 100, -2, 110, 8, 58, 8, 14, 16]), wing);
  s.oval(x, y + 10 * k, 18 * k, 26 * k, wing);
  s.poly(p([-14, 32, 14, 32, 24, 60, 0, 52, -24, 60]), '#f4f4f0');
  s.circle(x, y - 18 * k, 14 * k, '#f8f8f4');
  s.poly(p([8, -22, 30, -14, 10, -8]), '#ffc21f');
}

export function crystal(s: Scene, x: number, y: number, h: number, color: string): void {
  const w = h * 0.28;
  s.poly([x, y - h, x + w, y - h * 0.68, x + w * 0.7, y, x - w * 0.7, y, x - w, y - h * 0.68], color, 0.92, h * 0.5);
  s.poly([x, y - h, x + w, y - h * 0.68, x + w * 0.7, y, x, y], mix(color, '#05040c', 0.4), 0.55);
  s.line([x, y - h, x, y], mix(color, '#ffffff', 0.7), 3, 0.8);
}

/** A ring of runes, flat on a floor or upright in a sky. */
export function circleOfPower(s: Scene, x: number, y: number, rx: number, ry: number, color: string, seed: number): void {
  const rand = seeded(seed);
  s.layer({ kind: 'flicker', dur: 4 });
  for (const k of [1, 0.86, 0.46]) s.arc(x, y, rx * k, ry * k, 0, Math.PI * 2, color, 4, 0.8);
  const star: Pt[] = Array.from({ length: 6 }, (_, i): Pt => {
    const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5;
    return [x + Math.cos(a) * rx * 0.86, y + Math.sin(a) * ry * 0.86];
  });
  s.line(star, color, 3, 0.65);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    const cx = x + Math.cos(a) * rx * 0.93;
    const cy = y + Math.sin(a) * ry * 0.93;
    s.line([cx - 8 + rand() * 6, cy - ry * 0.035, cx + rand() * 8, cy + ry * 0.035, cx + 9, cy - ry * 0.01], color, 3, 0.9);
  }
}

export function flag(s: Scene, x: number, y: number, k: number): void {
  s.layer();
  s.line([x, y - 10 * k, x, y + 250 * k], '#c8b060', 8 * k);
  s.circle(x, y - 14 * k, 9 * k, '#ffd23f');
  s.layer({ kind: 'sway', deg: 2.5, at: [x, y], dur: 3 });
  const wave = (u: number, v: number): Pt => [x + u * 200 * k, y + v * 116 * k + Math.sin(u * 6.5) * 12 * k * u];
  const strip = (u0: number, u1: number, v0: number, v1: number): Pt[] => {
    const top = Array.from({ length: 9 }, (_, i) => wave(u0 + ((u1 - u0) * i) / 8, v0));
    const under = Array.from({ length: 9 }, (_, i) => wave(u1 - ((u1 - u0) * i) / 8, v1));
    return [...top, ...under];
  };
  for (let i = 0; i < 7; i++) s.poly(strip(0, 1, i / 7, (i + 1) / 7), i % 2 ? '#f4f4fa' : '#c8142e');
  s.poly(strip(0, 0.46, 0, 4 / 7), '#1b2f6e');
  for (let i = 0; i < 12; i++) {
    const [sx, sy] = wave(0.06 + (i % 4) * 0.11, 0.09 + Math.floor(i / 4) * 0.17);
    s.circle(sx, sy, 3.6 * k, '#ffffff');
  }
}

export function firework(s: Scene, x: number, y: number, r: number, color: string, dur = 2.6): void {
  s.layer({ kind: 'twinkle', dur });
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    s.line([x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3, x + Math.cos(a) * r, y + Math.sin(a) * r + r * 0.12], color, 4, 0.9);
    s.circle(x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12 + r * 0.18, 4.5, color, 1, 10);
  }
  s.circle(x, y, r * 0.08, '#ffffff', 1, r * 0.6);
}
