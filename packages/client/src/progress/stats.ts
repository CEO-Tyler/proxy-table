// What one player did in one game, and what that is worth.
import { FLOOR_XP, WIN_XP } from './levels.js';

export const MANA = ['W', 'U', 'B', 'R', 'G', 'C'] as const;
export type Mana = (typeof MANA)[number];

export interface MatchStats {
  draws: number;
  /** How many times damage was dealt. */
  hits: number;
  damage: number;
  exiled: number;
  graveyard: number;
  recurred: number;
  spells: number;
  lands: number;
  turns: number;
  creature: number;
  instant: number;
  sorcery: number;
  artifact: number;
  enchantment: number;
  planeswalker: number;
  mana: Record<Mana, number>;
  /** Cards played (cast, or put down as a land), by name. */
  played: Record<string, number>;
}

export const noStats = (): MatchStats => ({
  draws: 0, hits: 0, damage: 0, exiled: 0, graveyard: 0, recurred: 0, spells: 0, lands: 0, turns: 0,
  creature: 0, instant: 0, sorcery: 0, artifact: 0, enchantment: 0, planeswalker: 0,
  mana: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, played: {},
});

export const manaTotal = (s: MatchStats): number => MANA.reduce((n, c) => n + s.mana[c], 0);

/** What each thing is worth towards the performance score: per unit, up to a cap. The caps add to 98. */
const WEIGHTS = [
  { key: 'draws', label: 'Cards drawn', per: 1, cap: 14 },
  { key: 'hits', label: 'Times damage was dealt', per: 1.5, cap: 14 },
  { key: 'damage', label: 'Total damage dealt', per: 0.5, cap: 22 },
  { key: 'exiled', label: 'Cards exiled', per: 2, cap: 8 },
  { key: 'graveyard', label: 'Cards sent to the graveyard', per: 0.8, cap: 10 },
  { key: 'recurred', label: 'Cards brought back from the graveyard', per: 3, cap: 10 },
  { key: 'spells', label: 'Spells cast', per: 1, cap: 12 },
  { key: 'lands', label: 'Lands played', per: 1, cap: 8 },
] as const;

export interface Factor {
  label: string;
  count: number;
  points: number;
}

export const factorsOf = (s: MatchStats): Factor[] => WEIGHTS.map((w) => ({ label: w.label, count: s[w.key], points: Math.min(w.cap, Math.floor(s[w.key] * w.per)) }));

/** 0 to 98. */
export const scoreOf = (s: MatchStats): number => factorsOf(s).reduce((n, f) => n + f.points, 0);

/** A win is always 100 Pizza Rolls; a loss 1 to 99 by how it went. */
export const rollsFor = (won: boolean, s: MatchStats): number => (won ? 100 : 1 + scoreOf(s));

/** XP before the streak: 50 for a win; a loss from 10 up to 49. */
export const baseXpFor = (won: boolean, s: MatchStats): number => (won ? WIN_XP : FLOOR_XP + Math.round((scoreOf(s) / 98) * (WIN_XP - 1 - FLOOR_XP)));
