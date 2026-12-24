// The whole of what is saved for one player, and everything a player may ask to have done to it.
// Pure: the player's own app keeps the profile and applies these to it.
import { CATEGORY_IDS, CHESTS, SLOTS, STARTERS, TIERS, itemEntry, rollChest, type Category } from './catalog.js';
import { templateOf, type Challenge, type DeckProfile } from './challenges.js';
import { BOARD_SIZE } from './challenges.js';
import { REFRESHES, freshProgress, pickDraft, refreshChallenge, takeChest, type Progress } from './state.js';

export interface Profile extends Progress {
  /** Pizza Rolls. */
  rolls: number;
  owned: string[];
  equipped: Partial<Record<Category, string[]>>;
  /** The last games paid into this profile, so one is never paid twice. */
  paidGames: string[];
}

export const PAID_GAMES_KEPT = 50;

export const freshProfile = (): Profile => ({
  ...freshProgress(),
  rolls: 0,
  owned: [],
  equipped: { emote: STARTERS.slice(0, 4), sound: STARTERS.slice(4) },
  paidGames: [],
});

export const ownsItem = (p: Profile, id: string): boolean => STARTERS.includes(id) || p.owned.includes(id);

/** Hands over an item for nothing, as a chest does. True if it was not owned already. */
export function grantItem(p: Profile, id: string): boolean {
  if (!itemEntry(id) || ownsItem(p, id)) return false;
  p.owned.push(id);
  return true;
}

export type Bought = 'bought' | 'owned' | 'chest-only' | 'short' | 'unknown';

export function buyItem(p: Profile, id: string): Bought {
  const item = itemEntry(id);
  if (!item) return 'unknown';
  if (ownsItem(p, id)) return 'owned';
  const price = TIERS.find((t) => t.id === item.rarity)!.price;
  if (price === null) return 'chest-only';
  if (p.rolls < price) return 'short';
  p.rolls -= price;
  p.owned.push(id);
  return 'bought';
}

/** Equips or takes off. A full row of emotes or sounds drops the oldest. */
export function toggleItem(p: Profile, id: string): boolean {
  const item = itemEntry(id);
  if (!item || !ownsItem(p, id)) return false;
  const current = p.equipped[item.category] ?? [];
  p.equipped[item.category] = current.includes(id) ? current.filter((x) => x !== id) : [...current, id].slice(-SLOTS[item.category]);
  return true;
}

const record = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const chestIds = (v: unknown): string[] => strings(v).filter((id) => CHESTS.some((c) => c.id === id));

function challengeOf(v: unknown): Challenge[] {
  const c = record(v);
  if (typeof c.key !== 'string' || typeof c.template !== 'string') return [];
  const out: Challenge = { key: c.key, template: c.template, progress: count(c.progress) };
  if (typeof c.card === 'string') out.card = c.card;
  if (c.progress2 !== undefined) out.progress2 = count(c.progress2);
  return templateOf(out) ? [out] : [];
}

function deckOf(v: unknown): DeckProfile | null {
  const d = record(v);
  if (typeof d.name !== 'string') return null;
  return { name: d.name, cards: strings(d.cards), colors: strings(d.colors) as DeckProfile['colors'], types: record(d.types) as DeckProfile['types'] };
}

/** A profile from whatever was stored: a field that is missing or wrong (hand-edited) falls back, alone. */
export function normalizeProfile(raw: unknown): Profile {
  const r = record(raw);
  const fresh = freshProfile();
  const equipped: Profile['equipped'] = {};
  if (r.equipped === undefined) Object.assign(equipped, fresh.equipped);
  else for (const category of CATEGORY_IDS) {
    const worn = record(r.equipped)[category];
    if (worn !== undefined) equipped[category] = strings(worn).filter((id) => itemEntry(id)?.category === category).slice(-SLOTS[category]);
  }
  const refresh = record(r.refresh);
  return {
    level: count(r.level),
    xp: count(r.xp),
    streak: count(r.streak),
    games: count(r.games),
    chests: chestIds(r.chests),
    drafts: (Array.isArray(r.drafts) ? r.drafts.map(chestIds) : []).filter((d) => d.length > 0),
    board: (Array.isArray(r.board) ? r.board.flatMap(challengeOf) : []).slice(0, BOARD_SIZE),
    refresh: { left: refresh.left === undefined ? REFRESHES : Math.min(REFRESHES, count(refresh.left)), since: typeof refresh.since === 'number' ? refresh.since : null },
    deck: deckOf(r.deck),
    rolls: count(r.rolls),
    owned: strings(r.owned),
    equipped,
    paidGames: strings(r.paidGames).slice(-PAID_GAMES_KEPT),
  };
}

export type ProfileAction =
  | { k: 'buy'; item: string }
  | { k: 'equip'; item: string }
  | { k: 'openChest'; chest: string }
  | { k: 'pickDraft'; index: number; chest: string }
  | { k: 'refresh'; key: string };

export interface ActionResult {
  ok: boolean;
  /** Why not, in words for the player. */
  reason?: string;
  bought?: Bought;
  /** What came out of a chest. */
  pull?: { item: string; duplicate: boolean };
}

const no = (reason: string): ActionResult => ({ ok: false, reason });

export function applyAction(p: Profile, action: ProfileAction, now: number, random: () => number): ActionResult {
  switch (action.k) {
    case 'buy': {
      const bought = buyItem(p, action.item);
      if (bought === 'bought') return { ok: true, bought };
      const why = { owned: 'You already own that.', 'chest-only': 'That one only comes out of chests.', short: 'Not enough Pizza Rolls.', unknown: 'There is no such item.' };
      return { ok: false, bought, reason: why[bought] };
    }
    case 'equip':
      return toggleItem(p, action.item) ? { ok: true } : no('You do not own that.');
    case 'openChest': {
      const chest = CHESTS.find((c) => c.id === action.chest);
      if (!chest || !takeChest(p, chest.id)) return no('You do not have that chest.');
      const item = rollChest(chest, (id) => ownsItem(p, id), random);
      return { ok: true, pull: { item: item.id, duplicate: !grantItem(p, item.id) } };
    }
    case 'pickDraft':
      return pickDraft(p, action.index, action.chest) ? { ok: true } : no('That chest is not on offer.');
    case 'refresh':
      return refreshChallenge(p, action.key, now, random) ? { ok: true } : no('No refresh left for that.');
  }
}
