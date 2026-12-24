// The UI themes: each one rewrites the app's design tokens (ui/theme.css). All are dark, because
// parts of the app assume light text.
import { retier, spread } from '../../cosmetics/rarity.js';
import type { Rarity } from '../types.js';
import { panelTexture, styleOf, textureOf } from './themeSkin.js';

export interface Theme {
  id: string;
  name: string;
  rarity: Rarity;
  blurb: string;
  tokens: Record<string, string>;
  /** A CSS background painted behind the whole app: emblem, material, then light. */
  backdrop: string;
}

const hsl = (h: number, s: number, l: number): string => `hsl(${h} ${s}% ${l}%)`;

type Backdrop = 'glow' | 'stripes' | 'grid' | 'dots' | 'rays' | 'court' | 'waves' | 'checks' | 'stars';

function backdrop(kind: Backdrop, a: string, b: string): string {
  const soft = (color: string, percent: number): string => `color-mix(in srgb, ${color} ${percent}%, transparent)`;
  switch (kind) {
    case 'glow':
      return `radial-gradient(ellipse at 15% 0%, ${soft(a, 22)}, transparent 55%), radial-gradient(ellipse at 90% 100%, ${soft(b, 20)}, transparent 55%)`;
    case 'stripes':
      return `repeating-linear-gradient(115deg, ${soft(a, 7)} 0 28px, transparent 28px 70px), linear-gradient(${soft(b, 10)}, transparent)`;
    case 'grid':
      return `repeating-linear-gradient(0deg, ${soft(a, 12)} 0 1px, transparent 1px 34px), repeating-linear-gradient(90deg, ${soft(a, 12)} 0 1px, transparent 1px 34px), radial-gradient(ellipse at 50% 110%, ${soft(b, 30)}, transparent 60%)`;
    case 'dots':
      return `radial-gradient(${soft(a, 30)} 1.5px, transparent 2px) 0 0 / 22px 22px, radial-gradient(ellipse at 50% 0%, ${soft(b, 22)}, transparent 60%)`;
    case 'rays':
      return `repeating-conic-gradient(from 0deg at 50% -10%, ${soft(a, 10)} 0deg 6deg, transparent 6deg 14deg), radial-gradient(ellipse at 50% 100%, ${soft(b, 22)}, transparent 60%)`;
    case 'court':
      return `repeating-linear-gradient(90deg, ${soft(a, 16)} 0 46px, ${soft(a, 9)} 46px 92px), radial-gradient(circle at 50% 50%, transparent 0 17%, ${soft(b, 55)} 17% 17.5%, transparent 17.5%)`;
    case 'waves':
      return `repeating-radial-gradient(circle at 50% 130%, ${soft(a, 11)} 0 18px, transparent 18px 46px), linear-gradient(${soft(b, 14)}, transparent 70%)`;
    case 'checks':
      return `repeating-conic-gradient(${soft(a, 8)} 0 25%, transparent 0 50%) 0 0 / 56px 56px, linear-gradient(135deg, ${soft(b, 16)}, transparent 60%)`;
    case 'stars':
      return `radial-gradient(${soft('#ffffff', 65)} 1px, transparent 1.6px) 7px 11px / 83px 97px, radial-gradient(${soft(a, 80)} 1px, transparent 1.8px) 41px 3px / 131px 113px, radial-gradient(ellipse at 70% 20%, ${soft(b, 28)}, transparent 55%)`;
  }
}

const FONTS = {
  plain: "'Inter', 'Segoe UI', system-ui, sans-serif",
  mono: "'Cascadia Code', Consolas, monospace",
  serif: "Georgia, 'Times New Roman', serif",
  round: "'Segoe UI Variable Display', 'Trebuchet MS', system-ui, sans-serif",
  block: "'Bahnschrift', 'Arial Narrow', system-ui, sans-serif",
} as const;

interface Spec {
  /** Hue and saturation of the surfaces. */
  h: number;
  s: number;
  /** Lightness of the page; surfaces step up from it. */
  l?: number;
  accent: string;
  second: string;
  back: Backdrop;
  font?: keyof typeof FONTS;
  radius?: number;
}

function theme(name: string, rarity: Rarity, blurb: string, spec: Spec): Theme {
  const { h, s, l = 7, accent, second, back, font = 'plain', radius = 8 } = spec;
  const style = styleOf(name);
  // A third colour from the other side of the wheel deepens the wash.
  const shade = `radial-gradient(ellipse at 100% 0%, hsl(${(h + 45) % 360} ${Math.min(90, s + 25)}% 34% / 30%), transparent 52%), radial-gradient(ellipse at 0% 100%, hsl(${(h + 320) % 360} ${Math.min(90, s + 20)}% 30% / 28%), transparent 55%), radial-gradient(ellipse at 50% 45%, transparent 55%, rgb(0 0 0 / 45%))`;
  return {
    id: `theme-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name,
    rarity,
    blurb,
    backdrop: `${textureOf(style, accent, second)}, ${backdrop(back, accent, second)}, ${shade}`,
    tokens: {
      '--pt-bg': hsl(h, s, l),
      '--pt-felt': hsl(h, s, l + 3),
      '--pt-surface': hsl(h, s, l + 6),
      '--pt-surface-2': hsl(h, s, l + 11),
      '--pt-surface-3': hsl(h, s, l + 16),
      '--pt-border': hsl(h, s, l + 24),
      '--pt-text': hsl(h, Math.min(s, 40), 94),
      '--pt-text-dim': hsl(h, Math.min(s, 28), 70),
      '--pt-accent': accent,
      '--pt-accent-2': second,
      '--pt-accent-ink': hsl(h, s, 6),
      '--pt-radius': `${radius}px`,
      '--pt-radius-sm': `${Math.round(radius * 0.65)}px`,
      '--pt-font': FONTS[font],
      '--pt-texture': panelTexture(style, accent, second),
    },
  };
}

const BASE: readonly Theme[] = [
  theme('Hardwood Classic', 'rare', 'Maple floor, orange rock.', { h: 26, s: 45, l: 9, accent: '#ff8a2a', second: '#f5d27a', back: 'court', font: 'block' }),
  theme('Thunder Blue', 'rare', 'Electric blue with a sunset stripe.', { h: 213, s: 70, l: 10, accent: '#3fa9ff', second: '#ff6a3d', back: 'stripes', font: 'block' }),
  theme('Purple and Gold', 'epic', 'Showtime colours.', { h: 270, s: 55, l: 10, accent: '#ffc93c', second: '#b77bff', back: 'rays', font: 'block' }),
  theme('Bulls Night', 'rare', 'Red on black, six banners deep.', { h: 355, s: 30, accent: '#ff3b47', second: '#ffffff', back: 'stripes', font: 'block', radius: 3 }),
  theme('Clover Parquet', 'rare', 'Green and tradition.', { h: 145, s: 50, l: 8, accent: '#3ddc84', second: '#e8d9a0', back: 'checks' }),
  theme('Midnight Court', 'common', 'Lights low, game on.', { h: 232, s: 30, accent: '#8f9bff', second: '#56d4ff', back: 'court' }),
  theme('Gold Trophy', 'legendary', 'Champagne and confetti.', { h: 42, s: 40, l: 7, accent: '#ffd35a', second: '#fff0b8', back: 'rays', font: 'serif' }),
  theme('Blacktop', 'common', 'Asphalt and chain nets.', { h: 220, s: 6, l: 8, accent: '#f5f5f5', second: '#ffb020', back: 'dots', font: 'block', radius: 2 }),
  theme('Deep Space', 'epic', 'A table adrift among stars.', { h: 245, s: 45, l: 5, accent: '#9d8bff', second: '#5ee7ff', back: 'stars' }),
  theme('Nebula', 'epic', 'Pink gas and blue dust.', { h: 290, s: 40, accent: '#ff7bd5', second: '#6ab8ff', back: 'stars', radius: 14 }),
  theme('Blood Moon', 'rare', 'A red sky tonight.', { h: 350, s: 45, l: 6, accent: '#ff5a5f', second: '#ffa14a', back: 'glow', font: 'serif' }),
  theme('Deep Sea', 'common', 'Quiet, cold and blue-green.', { h: 196, s: 60, l: 7, accent: '#2ee6d6', second: '#5ea8ff', back: 'waves' }),
  theme('Tidepool', 'common', 'Teal shallows.', { h: 178, s: 40, l: 9, accent: '#6ff0c0', second: '#ffd27a', back: 'waves', radius: 14 }),
  theme('Forest Floor', 'common', 'Moss, bark and fireflies.', { h: 115, s: 25, l: 7, accent: '#a5d65a', second: '#ffd45e', back: 'dots' }),
  theme('Old Growth', 'rare', 'A library in the woods.', { h: 90, s: 18, l: 8, accent: '#d9b56a', second: '#8fc77a', back: 'glow', font: 'serif' }),
  theme('Cherry Blossom', 'rare', 'Plum dusk and pink petals.', { h: 325, s: 28, l: 10, accent: '#ff9ec4', second: '#ffd9e8', back: 'dots', radius: 16, font: 'round' }),
  theme('Bubblegum', 'common', 'Loud pink, no apologies.', { h: 310, s: 50, l: 11, accent: '#ff66c4', second: '#66e6ff', back: 'dots', radius: 18, font: 'round' }),
  theme('Cotton Candy', 'common', 'Pastel fairground.', { h: 260, s: 35, l: 13, accent: '#ffb3de', second: '#aee8ff', back: 'glow', radius: 18, font: 'round' }),
  theme('Synthwave', 'epic', 'Sunset grid, 1986.', { h: 268, s: 60, l: 8, accent: '#ff3db8', second: '#2ee6ff', back: 'grid', font: 'block' }),
  theme('Outrun', 'epic', 'Chrome and magenta.', { h: 300, s: 45, l: 7, accent: '#ffb000', second: '#ff2d95', back: 'grid', radius: 4 }),
  theme('Terminal Green', 'rare', 'You are in the mainframe.', { h: 130, s: 40, l: 4, accent: '#31ff6f', second: '#b6ffcc', back: 'grid', font: 'mono', radius: 0 }),
  theme('Amber CRT', 'rare', 'Warm phosphor.', { h: 36, s: 60, l: 4, accent: '#ffb000', second: '#ffe2a0', back: 'stripes', font: 'mono', radius: 0 }),
  theme('Blueprint', 'common', 'Drafted on engineering paper.', { h: 215, s: 65, l: 13, accent: '#ffffff', second: '#8fd0ff', back: 'grid', font: 'mono', radius: 2 }),
  theme('Game Boy', 'rare', 'Four shades of nostalgia.', { h: 82, s: 45, l: 9, accent: '#b9e04a', second: '#e4f7a0', back: 'checks', font: 'mono', radius: 2 }),
  theme('Arcade Carpet', 'epic', 'Cosmic bowling energy.', { h: 252, s: 40, l: 6, accent: '#ffe23f', second: '#ff4fd8', back: 'stars', font: 'block' }),
  theme('Vaporwave', 'rare', 'A e s t h e t i c.', { h: 280, s: 35, l: 14, accent: '#7dffe0', second: '#ff8ad8', back: 'grid', font: 'serif' }),
  theme('Noir', 'common', 'Black, white and one red.', { h: 0, s: 0, l: 5, accent: '#e8e8e8', second: '#ff3b3b', back: 'stripes', font: 'serif', radius: 2 }),
  theme('Newsprint', 'common', 'Late edition greys.', { h: 40, s: 8, l: 11, accent: '#e8e0cc', second: '#c9a86a', back: 'dots', font: 'serif', radius: 1 }),
  theme('Espresso', 'common', 'Coffee shop table.', { h: 22, s: 32, l: 9, accent: '#d9a066', second: '#f0dcc0', back: 'glow', radius: 12 }),
  theme('Mint Chip', 'common', 'Cool mint, chocolate chips.', { h: 162, s: 22, l: 10, accent: '#8ff0c4', second: '#c8a07a', back: 'dots', radius: 16, font: 'round' }),
  theme('Grape Soda', 'common', 'Fizzy violet.', { h: 275, s: 50, l: 10, accent: '#c08bff', second: '#ff9de2', back: 'dots', radius: 14, font: 'round' }),
  theme('Orange Crush', 'common', 'Very orange. Extremely orange.', { h: 18, s: 65, l: 9, accent: '#ff7a1a', second: '#ffd23f', back: 'stripes', font: 'round', radius: 14 }),
  theme('Ketchup and Mustard', 'common', 'Stadium hot dog.', { h: 4, s: 55, l: 10, accent: '#ffd21f', second: '#ff5a3c', back: 'checks', font: 'block' }),
  theme('Frostbite', 'rare', 'Ice sheets and pale light.', { h: 204, s: 35, l: 10, accent: '#bfe9ff', second: '#ffffff', back: 'glow' }),
  theme('Glacier', 'common', 'Slow blue ice.', { h: 195, s: 30, l: 12, accent: '#8fdcff', second: '#d8f4ff', back: 'waves' }),
  theme('Volcanic', 'epic', 'Black rock and orange seams.', { h: 12, s: 25, l: 5, accent: '#ff6a1f', second: '#ffc04a', back: 'glow', radius: 3 }),
  theme('Toxic Waste', 'rare', 'Do not lick the table.', { h: 100, s: 30, l: 6, accent: '#b6ff1a', second: '#d44bff', back: 'stripes', font: 'block' }),
  theme('Witching Hour', 'rare', 'Candles and a purple sky.', { h: 265, s: 30, l: 7, accent: '#b98bff', second: '#ffb84a', back: 'stars', font: 'serif' }),
  theme('Royal Court', 'legendary', 'Velvet, gilt and serif.', { h: 340, s: 55, l: 9, accent: '#f5c451', second: '#ff8aa8', back: 'checks', font: 'serif', radius: 10 }),
  theme('Casino Felt', 'rare', 'Green baize and gold chips.', { h: 155, s: 65, l: 8, accent: '#ffcf4a', second: '#ff5a5a', back: 'dots', font: 'serif' }),
  theme('Desert Dusk', 'common', 'Sand, rust and a long shadow.', { h: 16, s: 28, l: 11, accent: '#f2a65a', second: '#e6c9a0', back: 'waves' }),
  theme('Jungle Temple', 'rare', 'Stone steps under the canopy.', { h: 135, s: 30, l: 8, accent: '#e0b84a', second: '#4ad9a0', back: 'checks' }),
  theme('Slate', 'common', 'Calm, plain, professional.', { h: 215, s: 14, l: 10, accent: '#7fb0ff', second: '#8fe0d0', back: 'glow', radius: 6 }),
  theme('Graphite Lime', 'common', 'Grey with a sharp edge.', { h: 210, s: 7, l: 9, accent: '#c6f432', second: '#4ad9ff', back: 'stripes', radius: 5 }),
  theme('Ruby', 'rare', 'Cut red stone.', { h: 345, s: 60, l: 7, accent: '#ff4d7a', second: '#ffc2d1', back: 'rays' }),
  theme('Sapphire', 'rare', 'Cut blue stone.', { h: 225, s: 65, l: 9, accent: '#5c8dff', second: '#bcd0ff', back: 'rays' }),
  theme('Emerald', 'rare', 'Cut green stone.', { h: 158, s: 70, l: 6, accent: '#24e29a', second: '#c0ffe4', back: 'rays' }),
  theme('Amethyst', 'rare', 'Cut violet stone.', { h: 278, s: 55, l: 8, accent: '#b96bff', second: '#e8ccff', back: 'rays' }),
  theme('Obsidian', 'epic', 'Glass-black with a cold glint.', { h: 250, s: 12, l: 3, accent: '#d8dcff', second: '#7a7fd9', back: 'glow', radius: 4 }),
  theme('Prismatic', 'legendary', 'Every colour at once.', { h: 255, s: 25, l: 7, accent: '#ff8ad0', second: '#7affd0', back: 'rays', radius: 14 }),
];

/** A hundred more, twenty-five per theme of the new set: name, hue, saturation, accents, backdrop, font. */
type Row = [string, number, number, string, string, Backdrop, (keyof typeof FONTS)?];

const ROWS: readonly Row[] = [
  ['Island Depths', 205, 60, '#4ac4ff', '#8ff0e0', 'waves'],
  ['Mountain Forge', 12, 55, '#ff7a3a', '#ffd23f', 'rays'],
  ['Deep Forest', 130, 40, '#7ee07a', '#d8e86a', 'dots'],
  ['Swamp Mist', 280, 18, '#a98ad8', '#7fbf8a', 'glow'],
  ['Plains Dawn', 44, 35, '#ffe08a', '#ffb27a', 'rays'],
  ['Planeswalker', 265, 55, '#b48cff', '#5ff0ff', 'stars', 'serif'],
  ['Phyrexian Oil', 80, 12, '#d8ff5a', '#ff4a5a', 'grid', 'mono'],
  ['Selesnya Bloom', 95, 30, '#f4f0c0', '#6fd07a', 'dots'],
  ['Izzet Lab', 215, 45, '#ff5a4a', '#4ab8ff', 'grid', 'block'],
  ['Rakdos Carnival', 350, 60, '#ff3b4a', '#ffb22e', 'checks'],
  ['Simic Tide', 180, 45, '#4dffd2', '#7fb0ff', 'waves', 'round'],
  ['Orzhov Vault', 40, 12, '#f4e6b0', '#c8b070', 'checks', 'serif'],
  ['Boros Legion', 8, 50, '#ffcf3d', '#ff5a3a', 'stripes', 'block'],
  ['Golgari Rot', 100, 25, '#b8d84a', '#9a6ad8', 'dots'],
  ['Dimir Shadow', 225, 45, '#7a9aff', '#c07bff', 'glow'],
  ['Gruul Wilds', 20, 50, '#ff8a2a', '#9ae04a', 'stripes', 'block'],
  ['Azorius Court', 210, 40, '#bfe0ff', '#ffe9a0', 'grid', 'serif'],
  ['Mana Vault', 250, 35, '#ffd86b', '#6fc3ff', 'rays'],
  ['Arcane Library', 30, 40, '#e8b86a', '#c07bff', 'stripes', 'serif'],
  ['Dragon Hoard', 38, 65, '#ffc22e', '#ff5a2a', 'dots', 'serif'],
  ['Spirit Realm', 190, 35, '#cff8ff', '#b8a8ff', 'stars'],
  ['Eldrazi Void', 300, 30, '#ff6ad5', '#6affe0', 'glow'],
  ['Artificer Brass', 34, 35, '#d9a050', '#7fd4c4', 'grid'],
  ['Angel Choir', 48, 25, '#fff0b0', '#ffd0e8', 'rays', 'serif'],
  ['Necromancer', 150, 20, '#6fffb0', '#a86cff', 'glow'],
  ['Whiterun Gold', 36, 40, '#e8c060', '#c87a3a', 'stripes', 'serif'],
  ['Solitude Banner', 355, 45, '#ff5a4a', '#e8d8a0', 'checks', 'serif'],
  ['Windhelm Frost', 210, 28, '#bfe4ff', '#e8f4ff', 'dots', 'serif'],
  ['Riften Autumn', 24, 55, '#ff9a3c', '#d84a2a', 'glow', 'serif'],
  ['Markarth Stone', 175, 14, '#8fd0b8', '#d8c890', 'grid', 'serif'],
  ['Winterhold Ice', 200, 50, '#7fe0ff', '#c0a8ff', 'stars', 'serif'],
  ['Dawnstar Night', 232, 40, '#9ab0ff', '#ffd98a', 'stars', 'serif'],
  ['Falkreath Pines', 140, 30, '#8fd08a', '#c8a868', 'stripes', 'serif'],
  ['Morthal Marsh', 90, 18, '#b8d86a', '#7a9a8a', 'waves', 'serif'],
  ['Sovngarde Aurora', 180, 55, '#5fffd0', '#b48cff', 'waves', 'serif'],
  ['Blackreach Glow', 195, 60, '#4affff', '#7a8aff', 'dots', 'serif'],
  ['Oblivion Gate', 5, 70, '#ff4a1a', '#ffb22e', 'rays', 'block'],
  ['Dwemer Brass', 42, 45, '#ffcf6a', '#7fbfb0', 'grid', 'block'],
  ['Nightingale', 250, 20, '#a89aff', '#6fe0ff', 'glow', 'serif'],
  ['Dark Brotherhood', 345, 25, '#d8283a', '#c8ccd4', 'glow', 'serif'],
  ['Thieves Guild', 160, 12, '#c9b060', '#8fb89a', 'checks', 'serif'],
  ['Companions Hall', 18, 35, '#e8a058', '#d8d8e0', 'stripes', 'serif'],
  ['College of Mages', 222, 55, '#6ab0ff', '#e0c8ff', 'rays', 'serif'],
  ['Greybeard Peak', 215, 12, '#dfe8f4', '#a8b8d0', 'glow', 'serif'],
  ['Daedric Ebony', 0, 10, '#e0323c', '#8a1a22', 'rays', 'block'],
  ['Imperial Legion', 2, 55, '#ffcf5a', '#e8e0d0', 'stripes', 'serif'],
  ['Stormcloak Blue', 218, 50, '#7ab8ff', '#e8eef8', 'stripes', 'serif'],
  ['Hearthfire', 20, 60, '#ffa04a', '#ffe08a', 'glow', 'serif'],
  ['Soul Cairn', 270, 50, '#c89aff', '#6affd8', 'dots', 'serif'],
  ['Khajiit Caravan', 32, 45, '#ffc44a', '#4ac8b0', 'checks', 'round'],
  ['Parquet Night', 26, 50, '#ffae42', '#f4e6c8', 'court', 'block'],
  ['Purple Reign Arena', 272, 55, '#ffd23f', '#c07bff', 'court', 'block'],
  ['Green Team', 145, 55, '#48e08a', '#ffffff', 'court', 'block'],
  ['Red Rocket Night', 352, 60, '#ff3b4a', '#ffffff', 'rays', 'block'],
  ['Desert Valley', 20, 55, '#ff8a2a', '#a86cff', 'rays', 'block'],
  ['Mile High', 222, 55, '#ffd23f', '#7ac0ff', 'stripes', 'block'],
  ['Bay Bridge', 220, 65, '#ffc72c', '#4a9dff', 'stripes', 'block'],
  ['South Beach', 325, 45, '#ff6ac1', '#4ae0ff', 'glow', 'round'],
  ['Lake Effect', 205, 55, '#4ab8ff', '#ff6a2a', 'waves', 'block'],
  ['Motor City', 230, 50, '#ff3b4a', '#4a8dff', 'stripes', 'block'],
  ['Lone Court', 215, 10, '#e8ecf4', '#ff8a2a', 'court', 'block'],
  ['Blacktop Summer', 32, 10, '#ffd23f', '#ff6a2a', 'grid', 'block'],
  ['Night Market Court', 285, 45, '#4dfff0', '#ff4fc3', 'grid', 'round'],
  ['Championship Gold', 46, 60, '#ffd86b', '#fff2b8', 'rays', 'block'],
  ['Draft Night', 228, 35, '#e8c15a', '#8ab0ff', 'stars', 'block'],
  ['All-Star Weekend', 255, 60, '#ff5a8a', '#5ae0ff', 'stars', 'round'],
  ['Buzzer Red', 0, 65, '#ff5136', '#ffd23f', 'glow', 'block'],
  ['Ice Veins', 196, 55, '#a8f0ff', '#6a9aff', 'dots', 'block'],
  ['Retro Jerseys', 170, 45, '#ff9a4a', '#4affd0', 'stripes', 'round'],
  ['Film Room', 210, 12, '#7ad0ff', '#c8d0e0', 'grid', 'mono'],
  ['Road Trip', 24, 20, '#f0b060', '#7ab8a0', 'waves', 'block'],
  ['Hoop Dreams', 262, 40, '#ffb060', '#b49aff', 'court', 'round'],
  ['Sneakerhead', 0, 8, '#ff3b4a', '#f4f4f6', 'checks', 'block'],
  ['Mascot Madness', 290, 60, '#8aff5a', '#ffdf3a', 'dots', 'round'],
  ['Rookie Year', 200, 40, '#6affb0', '#8ac8ff', 'court', 'round'],
  ['Old Glory', 220, 55, '#ff4a55', '#ffffff', 'stripes', 'block'],
  ['Liberty Green', 160, 35, '#7fe0b8', '#ffd86b', 'rays', 'serif'],
  ['Fireworks Night', 235, 50, '#ff5a7a', '#5ad0ff', 'stars'],
  ['Great Plains', 42, 40, '#f0c060', '#9ac86a', 'stripes', 'serif'],
  ['Rocky Mountain High', 210, 40, '#a8d8ff', '#e8f0ff', 'waves'],
  ['Grand Canyon', 16, 50, '#ff8a4a', '#ffd090', 'stripes', 'serif'],
  ['Pacific Coast', 198, 55, '#5ad8e0', '#ffb27a', 'waves', 'round'],
  ['Bayou Moon', 130, 30, '#b8e06a', '#ffd86b', 'glow', 'serif'],
  ['Route 66', 12, 30, '#ff6a4a', '#4ac8d0', 'checks', 'block'],
  ['Alaska Lights', 215, 55, '#6affc0', '#a890ff', 'waves'],
  ['Texas Dust', 22, 45, '#ff9a3c', '#f0e0c0', 'rays', 'block'],
  ['Gold Rush', 40, 55, '#ffcf3d', '#c8884a', 'dots', 'serif'],
  ['New England Fall', 10, 50, '#ff7a3a', '#ffd23f', 'dots', 'serif'],
  ['Great Lakes', 204, 50, '#6ac0ff', '#bfe8ff', 'waves'],
  ['Smoky Mountains', 200, 14, '#b0c8d8', '#8ab09a', 'glow', 'serif'],
  ['Yellowstone', 34, 35, '#ffd060', '#5ad0b0', 'rays', 'serif'],
  ['Hawaiian Sunset', 330, 40, '#ff8a5a', '#ffd23f', 'glow', 'round'],
  ['Parchment 1776', 36, 30, '#e8c890', '#c86a4a', 'grid', 'serif'],
  ['Apollo 11', 225, 25, '#e8ecff', '#ff6a3a', 'stars', 'mono'],
  ['Diner Neon', 345, 30, '#ff4f9a', '#4affe8', 'checks', 'round'],
  ['Cherry Orchard', 352, 35, '#ff6a80', '#9ae08a', 'dots', 'serif'],
  ['Pine Tree State', 150, 30, '#7ad890', '#e8e0c0', 'stripes', 'serif'],
  ['Desert Sunset Route', 8, 45, '#ff6a5a', '#ffc44a', 'rays', 'round'],
  ['Capitol Marble', 220, 14, '#e0e8ff', '#c9a227', 'grid', 'serif'],
  ['Liberty Bell Bronze', 30, 35, '#d9a050', '#7fc9a8', 'glow', 'serif'],
];

const PLACE = ['Colours from the multiverse.', 'Straight from the northern holds.', 'Courtside colours.', 'From sea to shining sea.'];
const rarities = spread(ROWS.length);

export const THEMES: readonly Theme[] = [
  ...retier(BASE),
  ...ROWS.map(([name, h, s, accent, second, back, font], i) => theme(name, rarities[(i * 7 + 2) % ROWS.length]!, PLACE[Math.floor(i / 25)]!, { h, s, accent, second, back, ...(font ? { font } : {}), l: 6 + (i % 3) })),
];
