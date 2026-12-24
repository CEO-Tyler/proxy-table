// The player's progress: level, streak, chests waiting, the challenge board. Kept in this browser,
// like the wallet, so it is not secure: a real profile on the server has to take it over.
import { CHEST_THEMES, CHEST_TIERS, CHESTS, type ChestTheme, type ChestTier } from '../store/chests/types.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { earn } from '../store/wallet.js';
import { BOARD_SIZE, advance, deal, templateOf, textOf, type Challenge, type DeckProfile } from './challenges.js';
import { costOf } from './levels.js';
import { baseXpFor, factorsOf, rollsFor, scoreOf, type Factor, type MatchStats } from './stats.js';

const KEY = 'progress';
export const BOARD_LEVEL = 2;
export const REFRESHES = 3;
export const REFRESH_WINDOW_MS = 12 * 60 * 60 * 1000;

export interface Progress {
  level: number;
  /** XP into the next level. */
  xp: number;
  streak: number;
  games: number;
  /** Chest ids waiting to be opened. */
  chests: string[];
  /** Drafts waiting to be picked: three chest ids each. */
  drafts: string[][];
  board: Challenge[];
  refresh: { left: number; since: number | null };
  deck: DeckProfile | null;
}

const fresh = (): Progress => ({ level: 0, xp: 0, streak: 0, games: 0, chests: [], drafts: [], board: [], refresh: { left: REFRESHES, since: null }, deck: null });

export function progress(): Progress {
  return { ...fresh(), ...getPref<Partial<Progress>>(KEY, {}) };
}
const save = (p: Progress): void => setPref(KEY, p);
export const onProgress = (fn: () => void): (() => void) => onPref(KEY, fn);
export const resetProgress = (): void => setPref(KEY, undefined);
/** The store opens at level 1. */
export const hasStoreKey = (): boolean => progress().level >= 1;

const FIRST_CHEST = 'chest-universal-rare';
/** How often each chest tier turns up in a draft. */
const DRAFT_WEIGHTS: Record<ChestTier, number> = { rare: 100, epic: 40, 'super-epic': 16, legendary: 7, 'super-legendary': 2.5, 'super-epic-legendary': 0.8 };
const DRAFT_THEMES: readonly ChestTheme[] = CHEST_THEMES.map((t) => t.id).filter((t) => t !== 'universal');

export function draft(random: () => number = Math.random): string[] {
  const out: string[] = [];
  const total = CHEST_TIERS.reduce((n, t) => n + DRAFT_WEIGHTS[t.id], 0);
  while (out.length < 3) {
    let at = random() * total;
    const tier = (CHEST_TIERS.find((t) => (at -= DRAFT_WEIGHTS[t.id]) < 0) ?? CHEST_TIERS[0]!).id;
    const theme = DRAFT_THEMES[Math.floor(random() * DRAFT_THEMES.length)]!;
    const id = `chest-${theme}-${tier}`;
    if (!out.includes(id) && CHESTS.some((c) => c.id === id)) out.push(id);
  }
  return out;
}

/** One level reached, and what came with it. */
export interface LevelUp {
  level: number;
  storeKey?: true;
  chest?: string;
  draft?: string[];
}

function fillBoard(p: Progress, random: () => number): void {
  if (p.level < BOARD_LEVEL) return;
  p.board = p.board.filter((c) => templateOf(c));
  while (p.board.length < BOARD_SIZE) p.board.push(deal(p.board.length, p.board, p.deck, random));
}

function addXp(p: Progress, amount: number, random: () => number): LevelUp[] {
  const ups: LevelUp[] = [];
  if (!Number.isFinite(amount) || amount <= 0) return ups;
  p.xp += Math.floor(amount);
  while (p.xp >= costOf(p.level + 1)) {
    p.xp -= costOf(p.level + 1);
    p.level += 1;
    const up: LevelUp = { level: p.level };
    if (p.level === 1) {
      up.storeKey = true;
      up.chest = FIRST_CHEST;
      p.chests.push(FIRST_CHEST);
    } else if (p.level % 2 === 0) {
      up.draft = draft(random);
      p.drafts.push(up.draft);
    }
    ups.push(up);
  }
  fillBoard(p, random);
  return ups;
}

/** XP from outside a game (the testing screen). */
export function grantXp(amount: number, random: () => number = Math.random): LevelUp[] {
  const p = progress();
  const ups = addXp(p, amount, random);
  save(p);
  return ups;
}

export interface Receipt {
  won: boolean;
  draw: boolean;
  factors: Factor[];
  score: number;
  rolls: number;
  baseXp: number;
  streak: number;
  multiplier: number;
  matchXp: number;
  challenges: { text: string; xp: number }[];
  /** Extra XP that made sure the first game reached level 1. */
  welcomeXp: number;
  totalXp: number;
  levels: LevelUp[];
}

/** Pays out a finished game: rolls, XP, streak, challenges and any levels. */
export function finishGame(stats: MatchStats, result: { won: boolean; draw?: boolean }, random: () => number = Math.random): Receipt {
  const p = progress();
  const won = result.won && !result.draw;
  p.streak = won ? p.streak + 1 : 0;
  p.games += 1;
  const multiplier = Math.max(1, p.streak);
  const baseXp = baseXpFor(won, stats);
  const matchXp = baseXp * multiplier;
  const rolls = rollsFor(won, stats);

  // Challenges move on first: replacements must not be credited with this same game.
  const done: { text: string; xp: number }[] = [];
  const finished: number[] = [];
  p.board = p.board.map((c, slot) => {
    const next = advance(c, stats, won);
    if (next.done) {
      finished.push(slot);
      done.push({ text: textOf(c), xp: templateOf(c)!.xp });
    }
    return next.challenge;
  });
  for (const slot of finished) p.board[slot] = deal(slot, p.board, p.deck, random);

  const earned = matchXp + done.reduce((n, c) => n + c.xp, 0);
  const welcomeXp = p.level === 0 ? Math.max(0, costOf(1) - p.xp - earned) : 0;
  const levels = addXp(p, earned + welcomeXp, random);
  save(p);
  earn(rolls);
  return { won, draw: !!result.draw, factors: factorsOf(stats), score: scoreOf(stats), rolls, baseXp, streak: p.streak, multiplier, matchXp, challenges: done, welcomeXp, totalXp: earned + welcomeXp, levels };
}

/** Takes draft `index` and keeps one of its chests. */
export function pickDraft(index: number, chestId: string): boolean {
  const p = progress();
  if (!p.drafts[index]?.includes(chestId)) return false;
  p.drafts.splice(index, 1);
  p.chests.push(chestId);
  save(p);
  return true;
}

/** Removes one waiting chest, as it is opened. */
export function takeChest(chestId: string): boolean {
  const p = progress();
  const at = p.chests.indexOf(chestId);
  if (at < 0) return false;
  p.chests.splice(at, 1);
  save(p);
  return true;
}

export function refreshesLeft(now = Date.now()): { left: number; resetsAt: number | null } {
  const { left, since } = progress().refresh;
  if (since === null || now - since >= REFRESH_WINDOW_MS) return { left: REFRESHES, resetsAt: null };
  return { left, resetsAt: since + REFRESH_WINDOW_MS };
}

/** Swaps one challenge for another, if a refresh is left. */
export function refreshChallenge(key: string, now = Date.now(), random: () => number = Math.random): boolean {
  const { left, resetsAt } = refreshesLeft(now);
  const p = progress();
  const slot = p.board.findIndex((c) => c.key === key);
  if (slot < 0 || left <= 0) return false;
  p.board[slot] = deal(slot, p.board, p.deck, random);
  p.refresh = { left: left - 1, since: resetsAt === null ? now : resetsAt - REFRESH_WINDOW_MS };
  save(p);
  return true;
}

/** The equipped deck. Challenges the new deck cannot do are dealt again, free. */
export function setDeck(deck: DeckProfile, random: () => number = Math.random): void {
  const p = progress();
  if (JSON.stringify(p.deck) === JSON.stringify(deck)) return;
  p.deck = deck;
  p.board.forEach((c, slot) => {
    const t = templateOf(c);
    const stale = !t || (t.metric === 'card' && !deck.cards.includes(c.card!)) || (t.metric.startsWith('mana-') && !deck.colors.includes(t.metric.slice(5) as never)) || (t.metric in deck.types === false && ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker'].includes(t.metric));
    if (stale) p.board[slot] = deal(slot, p.board, deck, random);
  });
  fillBoard(p, random);
  save(p);
}
