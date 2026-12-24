// The first eight borders for ballers, in the same materials as the themed ones.
import { tierOf } from '../rarity.js';
import type { Rarity } from '../types.js';
import { border } from './kit.js';
import { MATERIALS, paintThemed, trimOf } from './themed.js';

const made = (id: string, name: string, rarity: Rarity, blurb: string, material: string, a: string, b: string, d: string) => ({ id, name, rarity, blurb, material, a, b, d });

/** Placed on the nine tiers by frames/index.ts, like the other original borders. */
export const SPORT_RECIPES = [
  made('hardwood', 'Home Court', 'common', 'Maple planks, a painted key line and a ball that laps the floor.', 'Parquet Floor', '#f07c22', '#c8102e', '#2a1002'),
  made('netting', 'Nothing But Net', 'rare', 'An orange rim on top and a swishing net down the sides.', 'Rim and Net', '#ff6a1a', '#ffffff', '#2a0c02'),
  made('trophy', 'Champion Gold', 'legendary', 'Laurels climb both sides to a crown of banner stars.', 'Title Banner', '#b8202a', '#ffd86b', '#2a1c00'),
  made('jersey', 'Retired Jersey', 'rare', 'Mesh stripes, stitched numbers and arena lights.', 'Game Jersey', '#1746a2', '#f26a1b', '#06102e'),
  made('scoreboard', 'Jumbotron', 'epic', 'A running LED ticker that will not stop hyping you.', 'Arena Lights', '#ffb31a', '#ff4d4d', '#0a0c12'),
  made('bling', 'Iced Out', 'legendary', 'A fat gold chain and diamonds that will blind the other side.', 'Chain Net', '#ffd24a', '#5fb6d9', '#141005'),
  made('sneaker', 'Fresh Laces', 'common', 'Criss-crossed laces on a clean white sole.', 'Laced Up', '#d7263d', '#2a2a32', '#14141a'),
  made('confetti', 'Parade Day', 'epic', 'Ticker tape never stops falling around you.', 'Ball Rack', '#4361ee', '#ff4d6d', '#101028'),
];

/** Draws a recipe at whatever tier its rarity now says. */
export const sportBorder = (r: (typeof SPORT_RECIPES)[number]) =>
  border(r.id, r.name, r.rarity, r.blurb, paintThemed(MATERIALS.hoops.find((m) => m.name === r.material)!, trimOf(r.a, r.b, r.d, tierOf(r.rarity))));

export const SPORT = SPORT_RECIPES.map(sportBorder);
