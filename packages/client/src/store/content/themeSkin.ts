// What makes a UI theme more than its colours: a material, an emblem watermarked into the table, and
// trimmed, textured panels and buttons.

/** A CSS url() for an SVG drawn in a `w` x `h` box. */
const tile = (w: number, h: number, body: string): string => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`;
const g = (stroke: string, width: number, opacity: number, inner: string, fill = 'none'): string => `<g fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" opacity="${opacity}">${inner}</g>`;
const d = (path: string): string => `<path d="${path}"/>`;
/** Grain from the browser's own noise, tinted nothing: it only breaks up flat colour. */
const grain = (size: number, x: number, y: number, opacity: number): string =>
  `<filter id="n"><feTurbulence type="fractalNoise" baseFrequency="${x} ${y}" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter><rect width="${size}" height="${size}" filter="url(#n)" opacity="${opacity}"/>`;

export type Material = 'planks' | 'leather' | 'mesh' | 'stone' | 'knotwork' | 'metal' | 'ice' | 'stripes' | 'stars' | 'parchment' | 'circuit' | 'waves' | 'leaves' | 'arcane' | 'scales' | 'asphalt';

const MATERIALS: Record<Material, (a: string, b: string) => { image: string; size: string }> = {
  planks: (a) => ({ size: '240px 240px', image: tile(240, 240, grain(240, 0.004, 0.22, 0.2) + g('#000000', 2, 0.45, [0, 40, 80, 120, 160, 200].map((x, i) => d(`M${x} 0V240M${x} ${(i * 67) % 240}h40`)).join('')) + g(a, 0.8, 0.22, [6, 47, 85, 128, 166, 207].map((x) => d(`M${x} 0c8 60 -6 110 2 170s-2 50 2 70`)).join(''))) }),
  leather: (a) => ({ size: '180px 180px', image: tile(180, 180, grain(180, 0.11, 0.11, 0.24) + g('#000000', 1.4, 0.35, Array.from({ length: 60 }, (_, i) => `<circle cx="${(i * 47) % 180}" cy="${(i * 83) % 180}" r="${1.4 + (i % 3)}"/>`).join('')) + g(a, 1.2, 0.3, d('M0 45C50 20 70 70 180 45M0 135C110 110 130 160 180 135'))) }),
  mesh: (a, b) => ({ size: '24px 24px', image: tile(24, 24, g('#000000', 0, 0.5, '<circle cx="6" cy="6" r="2.6"/><circle cx="18" cy="18" r="2.6"/>', '#000000') + g(a, 0.6, 0.2, d('M0 12H24')) + g(b, 0.6, 0.14, d('M12 0V24'))) }),
  stone: (a) => ({ size: '200px 120px', image: tile(200, 120, grain(200, 0.05, 0.07, 0.22) + g('#000000', 2.6, 0.55, d('M0 2H200M0 62H200M60 2V62M150 2V62M20 62V120M110 62V120M180 62V120')) + g(a, 0.8, 0.22, d('M2 5H58M63 5H148M2 65H18M23 65H108M76 20l8 14l-6 10M140 80l-10 12'))) }),
  knotwork: (a, b) => ({ size: '64px 64px', image: tile(64, 64, grain(64, 0.08, 0.08, 0.14) + g(a, 2.2, 0.2, d('M0 16C16 16 16 48 32 48S48 16 64 16M0 48C16 48 16 16 32 16S48 48 64 48')) + g(b, 1, 0.22, d('M32 0l6 6l-6 6l-6 -6zM0 26l6 6l-6 6M64 26l-6 6l6 6'))) }),
  metal: (a) => ({ size: '120px 120px', image: tile(120, 120, grain(120, 0.002, 0.6, 0.18) + g(a, 1.2, 0.22, '<circle cx="12" cy="12" r="3.4"/><circle cx="108" cy="12" r="3.4"/><circle cx="12" cy="108" r="3.4"/><circle cx="108" cy="108" r="3.4"/>') + g('#000000', 2, 0.4, d('M0 0H120M0 0V120')) + g(a, 0.6, 0.16, d('M2 2H118M2 2V118'))) }),
  ice: (a, b) => ({ size: '220px 220px', image: tile(220, 220, grain(220, 0.012, 0.012, 0.16) + g(a, 1, 0.3, d('M0 40l46 22l18 -30l52 40l40 -18l64 30M46 62l-12 52l40 30l-10 76M116 72l10 66l60 20l34 -18M74 144l52 -6')) + g(b, 0.6, 0.25, d('M64 32l-6 -32M126 138l-16 40M186 158l4 62'))) }),
  stripes: (a, b) => ({ size: '100% 100%', image: tile(400, 260, Array.from({ length: 9 }, (_, i) => `<path d="M0 ${20 * i + 70}C90 ${20 * i + 40} 180 ${20 * i + 100} 270 ${20 * i + 70}S370 ${20 * i + 50} 400 ${20 * i + 62}" fill="none" stroke="${i % 2 ? b : a}" stroke-width="10" opacity="0.1"/>`).join('')) }),
  stars: (a, b) => ({ size: '160px 160px', image: tile(160, 160, [[24, 30, 9, a], [100, 18, 4, b], [132, 92, 12, a], [56, 118, 5, b], [86, 72, 3, a], [12, 140, 3, b], [146, 148, 4, a]].map(([x, y, r, c]) => `<path transform="translate(${x} ${y}) scale(${(r as number) / 10})" d="M0 -10L2.9 -3.2L10 -3L4.4 2L6.2 9L0 5L-6.2 9L-4.4 2L-10 -3L-2.9 -3.2z" fill="${c}" opacity="0.2"/>`).join('')) }),
  parchment: (a) => ({ size: '300px 300px', image: tile(300, 300, grain(300, 0.015, 0.02, 0.26) + grain(300, 0.6, 0.6, 0.08) + g(a, 1, 0.14, d('M20 210c30 -40 50 10 90 -20s40 -60 80 -50s40 50 90 20M60 80l12 -20l12 20l12 -28l14 28M196 244a22 22 0 1 0 44 0a22 22 0 1 0 -44 0M218 214v60M188 244h60'))) }),
  circuit: (a, b) => ({ size: '160px 160px', image: tile(160, 160, g(a, 1.4, 0.24, d('M0 30H50L70 50H110V100L130 120H160M30 160V110L50 90H90M110 0V30L130 50H160M0 130H20')) + g(b, 1.4, 0.34, '<circle cx="50" cy="30" r="3.4"/><circle cx="90" cy="90" r="3.4"/><circle cx="110" cy="100" r="3.4"/><circle cx="20" cy="130" r="3.4"/>')) }),
  waves: (a, b) => ({ size: '120px 60px', image: tile(120, 60, g(a, 2, 0.2, d('M0 20q15 -14 30 0t30 0t30 0t30 0M0 50q15 -14 30 0t30 0t30 0t30 0')) + g(b, 1, 0.2, d('M15 34q15 -10 30 0t30 0t30 0'))) }),
  leaves: (a, b) => ({ size: '150px 150px', image: tile(150, 150, [[30, 30, 30, a], [104, 52, -50, b], [62, 108, 80, a], [130, 128, 10, b], [16, 96, -20, b]].map(([x, y, turn, c]) => `<g transform="translate(${x} ${y}) rotate(${turn})" opacity="0.2"><path d="M0 -20C16 -10 16 10 0 20C-16 10 -16 -10 0 -20z" fill="${c}"/><path d="M0 -18V26" stroke="#000000" stroke-width="1.4"/></g>`).join('')) }),
  arcane: (a, b) => ({ size: '260px 260px', image: tile(260, 260, grain(260, 0.02, 0.02, 0.12) + g(a, 1, 0.2, '<circle cx="130" cy="130" r="92"/><circle cx="130" cy="130" r="78"/><circle cx="130" cy="130" r="30"/>' + d('M130 52L198 169H62zM130 208L62 91H198z')) + g(b, 1.2, 0.24, d('M10 10l8 14l8 -14M240 240l-8 -14l-8 14M16 232v18M244 14v18M8 241h16M236 23h16'))) }),
  scales: (a) => ({ size: '48px 40px', image: tile(48, 40, grain(48, 0.2, 0.2, 0.16) + g('#000000', 2, 0.45, d('M0 0a24 20 0 0 0 48 0M-24 20a24 20 0 0 0 48 0M24 20a24 20 0 0 0 48 0')) + g(a, 0.8, 0.24, d('M2 2a22 18 0 0 0 44 0M-22 22a22 18 0 0 0 44 0M26 22a22 18 0 0 0 44 0'))) }),
  asphalt: (a) => ({ size: '200px 200px', image: tile(200, 200, grain(200, 0.5, 0.5, 0.26) + g(a, 3, 0.2, d('M0 100h60M100 100h60')) + g('#000000', 1, 0.5, d('M30 0l12 34l-8 22l16 28M150 130l-14 30l6 40'))) }),
};

export type Emblem = 'ball' | 'dragon' | 'helm' | 'star' | 'eagle' | 'bell' | 'peak' | 'crystal' | 'crown' | 'gear' | 'flame' | 'wave' | 'leaf' | 'moon' | 'skull';

/** Line art in a 200 box. */
const EMBLEMS: Record<Emblem, string> = {
  ball: '<circle cx="100" cy="100" r="86"/><path d="M14 100h172M100 14v172M40 39c40 34 40 88 0 122M160 39c-40 34 -40 88 0 122"/>',
  dragon: '<path d="M100 26l14 30l20 -10l-6 30l56 -30l-20 38l24 6l-30 16l14 22l-40 -8l-8 26l-24 30l-24 -30l-8 -26l-40 8l14 -22l-30 -16l24 -6l-20 -38l56 30l-6 -30l20 10zM86 92l8 6M114 92l-8 6M100 110v30"/>',
  helm: '<path d="M46 120C40 40 160 40 154 120l-22 -14h-22l-10 42l-10 -42H68zM48 70C20 66 10 40 14 14c14 26 34 26 48 36M152 70c28 -4 38 -30 34 -56c-14 26 -34 26 -48 36M100 50v56M66 160l34 26l34 -26"/>',
  star: '<circle cx="100" cy="100" r="90"/><circle cx="100" cy="100" r="78"/><path d="M100 30l17 50h53l-43 31l16 51l-43 -31l-43 31l16 -51l-43 -31h53z"/>',
  eagle: '<path d="M100 60c8 0 12 8 12 14l14 6c26 -34 52 -40 68 -36c-10 8 -14 16 -14 22l-18 2l6 14l-18 2l2 14l-24 2l-10 20l14 36l-18 -10l-14 26l-14 -26l-18 10l14 -36l-10 -20l-24 -2l2 -14l-18 -2l6 -14l-18 -2c0 -6 -4 -14 -14 -22c16 -4 42 2 68 36l14 -6c0 -6 4 -14 12 -14z"/>',
  bell: '<path d="M80 34h40M88 34c-30 12 -26 60 -36 88l-16 22h128l-16 -22c-10 -28 -6 -76 -36 -88M36 144h128v14H36zM88 158a12 12 0 0 0 24 0M106 70l-10 22l10 16l-12 24"/>',
  peak: '<path d="M10 168L76 56l24 34l26 -52l64 130zM58 86l18 14l14 -12M112 66l14 16l18 -10M30 40a14 14 0 1 0 28 0a14 14 0 1 0 -28 0"/>',
  crystal: '<path d="M100 12l46 60l-46 116L54 72zM54 72h92M100 12L78 72l22 116l22 -116zM30 120l16 26l-16 30l-16 -30zM170 108l14 22l-14 28l-14 -28z"/>',
  crown: '<path d="M34 144L20 56l46 36l34 -62l34 62l46 -36l-14 88zM34 158h132v18H34zM100 108l12 14l-12 14l-12 -14z"/>',
  gear: '<path d="M88 14h24l4 24l18 8l20 -14l16 18l-14 20l8 18l24 4v24l-24 4l-8 18l14 20l-18 16l-20 -14l-18 8l-4 24H88l-4 -24l-18 -8l-20 14l-16 -18l14 -20l-8 -18l-24 -4V92l24 -4l8 -18l-14 -20l18 -16l20 14l18 -8z"/><circle cx="100" cy="100" r="30"/>',
  flame: '<path d="M100 12c10 40 54 58 54 108c0 38 -24 66 -54 66s-54 -28 -54 -66c0 -28 18 -38 24 -60c10 12 12 22 12 30c16 -20 22 -46 18 -78zM100 112c14 18 24 26 24 44c0 14 -10 24 -24 24s-24 -10 -24 -24c0 -14 12 -24 24 -44z"/>',
  wave: '<path d="M10 120c24 0 24 -62 74 -62c36 0 46 32 26 46c-16 10 -32 -6 -20 -18M10 148c30 -18 44 18 74 0s44 18 74 0s28 0 34 4M10 176c30 -18 44 18 74 0s44 18 74 0"/>',
  leaf: '<path d="M100 14c64 34 72 104 0 150C28 118 36 48 100 14zM100 30v162M100 70l-30 -18M100 70l30 -18M100 104l-40 -22M100 104l40 -22M100 136l-32 -18M100 136l32 -18"/>',
  moon: '<path d="M128 18a86 86 0 1 0 50 134a70 70 0 0 1 -50 -134zM150 44l5 14l14 5l-14 5l-5 14l-5 -14l-14 -5l14 -5zM176 96l3 8l8 3l-8 3l-3 8l-3 -8l-8 -3l8 -3z"/>',
  skull: '<path d="M46 96c0 -96 108 -96 108 0c0 22 -10 30 -20 36l-2 28H68l-2 -28c-10 -6 -20 -14 -20 -36zM82 160v-18M100 160v-18M118 160v-18M66 96a14 14 0 1 0 28 0a14 14 0 1 0 -28 0M106 96a14 14 0 1 0 28 0a14 14 0 1 0 -28 0M100 112l-8 14h16z"/>',
};

export interface Style {
  material: Material;
  emblem: Emblem;
}

/** Looked up by the theme's name; the first pattern that matches wins. */
const BY_NAME: readonly [RegExp, Material, Emblem][] = [
  [/whiterun|companions|skyforge|hearthfire/i, 'planks', 'helm'],
  [/solitude|imperial|legion|stormcloak|banner/i, 'leather', 'crown'],
  [/windhelm|winterhold|dawnstar|greybeard|frost|glacier|ice veins/i, 'ice', 'peak'],
  [/riften|thieves|khajiit|caravan/i, 'leather', 'moon'],
  [/markarth|blackreach|dwemer|brass|artificer/i, 'metal', 'gear'],
  [/falkreath|morthal|sovngarde|hall/i, 'knotwork', 'helm'],
  [/oblivion|daedric|brotherhood|soul cairn|dragon|nightingale/i, 'scales', 'dragon'],
  [/college|mages|planeswalker|arcane|mana|eldrazi|spirit|necro|phyrex/i, 'arcane', 'crystal'],
  [/sneaker|leather|rookie|championship|gold trophy/i, 'leather', 'ball'],
  [/jersey|mesh|weekend|mascot|draft|reign|team|mile high|bay bridge|motor/i, 'mesh', 'ball'],
  [/blacktop|road|route|film|lone court/i, 'asphalt', 'ball'],
  [/court|parquet|hardwood|hoop|buzzer|rocket|valley|beach|lake effect|bulls|clover|thunder|purple and gold/i, 'planks', 'ball'],
  [/old glory|liberty|apollo|capitol|fireworks/i, 'stars', 'eagle'],
  [/1776|parchment|library|newsprint|rush|diner/i, 'parchment', 'bell'],
  [/texas|great plains|grand canyon|desert|yellowstone/i, 'stripes', 'star'],
  [/mountain|smoky|alaska|pine|new england/i, 'leaves', 'peak'],
  [/coast|tide|sea|island|pacific|great lakes|hawaii|bayou|simic|vapor/i, 'waves', 'wave'],
  [/forest|moss|jungle|growth|selesnya|golgari|gruul|swamp|cherry|blossom|mint|plains/i, 'leaves', 'leaf'],
  [/volcan|forge|blood|rakdos|orange|ketchup|amber|espresso/i, 'scales', 'flame'],
  [/terminal|circuit|izzet|game boy|blueprint|synth|outrun|arcade|toxic|graphite/i, 'circuit', 'gear'],
  [/space|nebula|witch|moon|night|noir|dimir|obsidian/i, 'stars', 'moon'],
  [/royal|court|vault|casino|orzhov|ruby|sapphire|emerald|amethyst|prism/i, 'arcane', 'crown'],
  [/stone|slate|marble|temple|azorius|angel/i, 'stone', 'star'],
];

export function styleOf(name: string): Style {
  const found = BY_NAME.find(([pattern]) => pattern.test(name));
  return found ? { material: found[1], emblem: found[2] } : { material: 'leather', emblem: 'crystal' };
}

/** The layers painted over a theme's colour wash: emblem in the corner, material everywhere. */
export function textureOf({ material, emblem }: Style, accent: string, second: string): string {
  const mark = tile(200, 200, `<g fill="none" stroke="${accent}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.17">${EMBLEMS[emblem]}</g>`);
  const { image, size } = MATERIALS[material](accent, second);
  return `${mark} right 3vmin bottom 3vmin / 46vmin 46vmin no-repeat, ${image} 0 0 / ${size} ${size === '100% 100%' ? 'no-repeat' : 'repeat'}`;
}

/** The small tile panels and headers wear. */
export function panelTexture({ material }: Style, accent: string, second: string): string {
  return MATERIALS[material](accent, second).image;
}

const PANELS = '.st-head, .st-detail, .st-mock-bar, .seat-plate.full, .seat-plate.compact, .turn-dock, .rail-tabs, .settings-head';

/** Rules that trim and texture the app while a theme is on. They read the theme's own tokens. */
export const SKIN_CSS = [
  `${PANELS}{background-image:linear-gradient(180deg,color-mix(in srgb,var(--pt-accent) 13%,transparent),transparent 70%),var(--pt-texture);box-shadow:inset 0 1px 0 color-mix(in srgb,#ffffff 14%,transparent),inset 0 -2px 0 color-mix(in srgb,var(--pt-accent) 55%,transparent);}`,
  '.st-head,.turn-dock{border-image:linear-gradient(90deg,var(--pt-accent),var(--pt-accent-2),var(--pt-accent)) 1;border-style:solid;border-width:0 0 2px;}',
  '.btn:not(.accent),.mini:not(.accent),.st-btn,.st-tab,.st-chip{background-image:linear-gradient(180deg,color-mix(in srgb,#ffffff 11%,transparent),transparent 48%,color-mix(in srgb,#000000 22%,transparent));box-shadow:inset 0 1px 0 color-mix(in srgb,#ffffff 16%,transparent),0 2px 5px rgb(0 0 0/35%);}',
  '.btn:hover:not(:disabled),.mini:hover:not(:disabled),.st-btn:hover:not(:disabled),.st-tab:hover,.st-chip:hover{box-shadow:0 0 0 1px var(--pt-accent),0 0 14px color-mix(in srgb,var(--pt-accent) 55%,transparent);}',
  '.btn.accent,.mini.accent{background-image:linear-gradient(180deg,color-mix(in srgb,#ffffff 32%,transparent),transparent 45%,color-mix(in srgb,#000000 18%,transparent));}',
  '.opp{background-image:var(--pt-texture);border-color:color-mix(in srgb,var(--pt-accent) 45%,var(--pt-border));box-shadow:inset 0 0 40px rgb(0 0 0/45%);}',
  '.st-tile{border-image:none;box-shadow:inset 0 0 0 1px color-mix(in srgb,#ffffff 8%,transparent),0 6px 16px rgb(0 0 0/40%);}',
  'h1,h2{text-shadow:0 0 18px color-mix(in srgb,var(--pt-accent) 55%,transparent),0 2px 0 rgb(0 0 0/45%);}',
  '::selection{background:var(--pt-accent);color:var(--pt-accent-ink);}',
  '*{scrollbar-color:color-mix(in srgb,var(--pt-accent) 60%,var(--pt-border)) transparent;}',
].join('');
