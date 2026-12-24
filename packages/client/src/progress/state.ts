// The player's progress: level, streak, chests waiting, the challenge board. Kept in this browser,
// like the wallet, so it is not secure: a real profile on the server has to take it over.
import { CHEST_THEMES, CHESTS, type ChestTheme } from '../store/chests/types.js';
import { getPref, onPref, setPref } from '../prefs.js';
import { earn } from '../store/wallet.js';
import { BOARD_SIZE, advance, capFor, deal, fits, templateOf, textOf, type Challenge, type DeckProfile } from './challenges.js';
import { costOf } from './levels.js';
import { baseXpFor, factorsOf, placementOf, rollsFor, scoreOf, type Factor, type MatchStats, type Placement } from './stats.js';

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
  const saved = { ...fresh(), ...getPref<Partial<Progress>>(KEY, {}) };
  saved.chests = saved.chests.map(chestId);
  saved.drafts = saved.drafts.map((d) => d.map(chestId));
  // Boards saved when there were more slots.
  const board = saved.board.slice(0, BOARD_SIZE);
  // Boards dealt before rewards were tiered by level: swap anything now out of reach.
  const cap = capFor(saved.level);
  if (!board.some((c) => (templateOf(c)?.xp ?? 0) > cap)) return { ...saved, board };
  board.forEach((c, slot) => {
    if ((templateOf(c)?.xp ?? 0) > cap) board[slot] = deal(slot, board, saved.deck, Math.random, saved.level);
  });
  setPref(KEY, { ...saved, board });
  return { ...saved, board };
}
const save = (p: Progress): void => setPref(KEY, p);
export const onProgress = (fn: () => void): (() => void) => onPref(KEY, fn);
export const resetProgress = (): void => setPref(KEY, undefined);
/** The store opens at level 1. */
export const hasStoreKey = (): boolean => progress().level >= 1;

const FIRST_CHEST = 'chest-universal';
const DRAFT_THEMES: readonly ChestTheme[] = CHEST_THEMES.map((t) => t.id).filter((t) => t !== 'universal');

/** Three different themes to choose between; what is inside is down to the spin. */
export function draft(random: () => number = Math.random): string[] {
  const left = [...DRAFT_THEMES];
  return Array.from({ length: 3 }, () => `chest-${left.splice(Math.floor(random() * left.length), 1)[0]}`);
}

/** A chest saved when every theme had six tiers. */
const chestId = (id: string): string => (CHESTS.some((c) => c.id === id) ? id : (CHESTS.find((c) => id.startsWith(`${c.id}-`))?.id ?? FIRST_CHEST));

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
  while (p.board.length < BOARD_SIZE) p.board.push(deal(p.board.length, p.board, p.deck, random, p.level));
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
  placement: Placement;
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
export function finishGame(stats: MatchStats, result: { won: boolean; draw?: boolean; players?: number; place?: number }, random: () => number = Math.random): Receipt {
  const p = progress();
  const won = result.won && !result.draw;
  p.streak = won ? p.streak + 1 : 0;
  p.games += 1;
  const multiplier = Math.max(1, p.streak);
  const at = { players: result.players ?? 2, place: won ? 1 : (result.place ?? result.players ?? 2) };
  const baseXp = baseXpFor(stats, at);
  const matchXp = baseXp * multiplier;
  const rolls = rollsFor(stats, at);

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
  for (const slot of finished) p.board[slot] = deal(slot, p.board, p.deck, random, p.level);

  const earned = matchXp + done.reduce((n, c) => n + c.xp, 0);
  const welcomeXp = p.level === 0 ? Math.max(0, costOf(1) - p.xp - earned) : 0;
  const levels = addXp(p, earned + welcomeXp, random);
  save(p);
  earn(rolls);
  return { won, draw: !!result.draw, factors: factorsOf(stats), score: scoreOf(stats), rolls, placement: placementOf(stats, at), baseXp, streak: p.streak, multiplier, matchXp, challenges: done, welcomeXp, totalXp: earned + welcomeXp, levels };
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
  p.board[slot] = deal(slot, p.board, p.deck, random, p.level);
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
    const stale = !t || !fits(t, deck) || (t.metric === 'card' && !deck.cards.includes(c.card!));
    if (stale) p.board[slot] = deal(slot, p.board, deck, random, p.level);
  });
  fillBoard(p, random);
  save(p);
}
