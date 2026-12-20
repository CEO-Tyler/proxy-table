// The bundled mats: original drawings made of gradients and simple shapes, as SVG so that they fit
// like pictures do (cover or contain).
import type { PlaymatPreset } from '@proxytable/shared';

const W = 1600;
const H = 900;

/** A repeatable scatter: the same seed always draws the same mat. */
function scatter(seed: number, count: number, draw: (x: number, y: number, r: number) => string): string {
  let state = seed;
  const next = (): number => (state = (state * 48271) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => draw(Math.round(next() * W), Math.round(next() * H), next())).join('');
}

const stops = (colors: readonly string[]): string =>
  colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('');

function svg(colors: readonly string[], shapes: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">${stops(colors)}</linearGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/>${shapes}</svg>`
  );
}

const DRAWINGS: Record<PlaymatPreset, { name: string; svg: () => string }> = {
  forest: {
    name: 'Forest',
    svg: () =>
      svg(
        ['#0f2a1c', '#2f5d38', '#14301f'],
        scatter(11, 60, (x, y, r) => {
          const s = 30 + r * 80;
          return `<path d="M${x} ${y - s}l${s * 0.6} ${s * 1.5}h${-s * 1.2}z" fill="#08180f" opacity="${0.2 + r * 0.3}"/>`;
        }),
      ),
  },
  ocean: {
    name: 'Ocean',
    svg: () =>
      svg(
        ['#0b2a4a', '#14607a', '#071a33'],
        Array.from({ length: 9 }, (_, i) => {
          const y = 80 + i * 95;
          return `<path d="M0 ${y}q200 -60 400 0t400 0t400 0t400 0" fill="none" stroke="#7fd4e6" stroke-width="${3 + (i % 3) * 3}" opacity="0.22"/>`;
        }).join(''),
      ),
  },
  ember: {
    name: 'Ember',
    svg: () =>
      svg(
        ['#2b0b0b', '#8a2f12', '#1b0707'],
        scatter(23, 140, (x, y, r) => `<circle cx="${x}" cy="${y}" r="${2 + r * r * 14}" fill="#ffb347" opacity="${0.15 + r * 0.4}"/>`),
      ),
  },
  nebula: {
    name: 'Nebula',
    svg: () =>
      svg(
        ['#0a0820', '#2a1650', '#08101f'],
        `<defs><radialGradient id="c"><stop offset="0" stop-color="#c45ac8" stop-opacity="0.55"/><stop offset="1" stop-color="#c45ac8" stop-opacity="0"/></radialGradient></defs>` +
          `<ellipse cx="520" cy="360" rx="560" ry="300" fill="url(#c)"/><ellipse cx="1180" cy="620" rx="460" ry="280" fill="url(#c)"/>` +
          scatter(37, 220, (x, y, r) => `<circle cx="${x}" cy="${y}" r="${0.8 + r * r * 3}" fill="#fff" opacity="${0.3 + r * 0.7}"/>`),
      ),
  },
  parchment: {
    name: 'Parchment',
    svg: () =>
      svg(
        ['#d8c59a', '#eadbb5', '#bfa676'],
        scatter(41, 90, (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="${10 + r * 60}" ry="${6 + r * 30}" fill="#7a5a2c" opacity="0.07"/>`) +
          `<rect x="40" y="40" width="${W - 80}" height="${H - 80}" fill="none" stroke="#6b4a22" stroke-width="6" opacity="0.5"/>` +
          `<circle cx="800" cy="450" r="210" fill="none" stroke="#6b4a22" stroke-width="5" opacity="0.3"/>`,
      ),
  },
  slate: {
    name: 'Slate',
    svg: () =>
      svg(
        ['#39424f', '#20262f', '#2e3642'],
        Array.from({ length: 24 }, (_, i) => `<path d="M${i * 110 - 900} ${H}l900 ${-H}" stroke="#8fa0b8" stroke-width="2" opacity="0.14"/>`).join(''),
      ),
  },
};

const urls = new Map<PlaymatPreset, string>();

export const presetName = (id: PlaymatPreset): string => DRAWINGS[id].name;

export function presetUrl(id: PlaymatPreset): string {
  let url = urls.get(id);
  if (!url) {
    url = `data:image/svg+xml,${encodeURIComponent(DRAWINGS[id].svg())}`;
    urls.set(id, url);
  }
  return url;
}
