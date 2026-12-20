// Affordability solver: can these untapped mana sources pay this cost?
// Pure logic, browser-safe (no Node APIs).
//
// How it works. A cost is first resolved into the few distinct ways it can be paid, each a
// `Requirement`: how many mana of each type must be that type, how many mana are needed in all,
// and how much life it takes. Hybrid symbols choose an option and Phyrexian symbols choose
// mana or 2 life, so a cost with such symbols has several requirements; a plain cost has one.
//
// The sources are then explored as a set of reachable mana pools. Every source taps for one of
// its choices, and a pool only matters through its count of each mana type and its total, so
// counts are capped at the most any requirement could use. Many different tap orders collapse
// into the same pool, which keeps the search small: it is a memoized search over sources, not
// an enumeration of tap assignments. Sources with the same profile are one group, and only the
// pools a group newly discovered are expanded again, so each pool is expanded once per group.
//
// The cost is payable when some reachable pool covers some requirement: a pool of c_i mana of
// type i and T mana in all pays a requirement that needs n_i of type i and S in all exactly when
// every n_i <= c_i and S <= T. The spare mana go to generic costs (and to X).

import type { Color, CostSymbol } from './manaCost.js';
import type { ManaChoice, SourceProfile } from './manaSources.js';

export interface PayInput {
  /** The cost to pay. null is a cost that did not parse: the verdict is `check`. */
  cost: CostSymbol[] | null;
  /** Profiles of the untapped permanents that could make mana. */
  sources: SourceProfile[];
  /** The player's life total, spent on Phyrexian mana. */
  life: number;
  /** Extra generic mana on top of the cost (commander tax). */
  extraGeneric?: number;
}

export type CastVerdict =
  /** `lifeCost` is the life paid for Phyrexian mana (0 when mana covers it). `maxX` is the largest X
   *  affordable on top of that, present only when the cost has an X. */
  | { status: 'castable'; lifeCost: number; maxX?: number }
  /** Enough mana in total, but not of the right colors. */
  | { status: 'short-colors' }
  /** Not enough mana in total. */
  | { status: 'short-mana' }
  /** Cannot say: the cost did not parse, or an unknown source might make the difference. */
  | { status: 'check' };

// --- Mana types ---------------------------------------------------------------------------

const TYPE_COUNT = 6;
const COLORLESS = 5;
const TYPE_INDEX: Readonly<Record<Color | 'C', number>> = { W: 0, U: 1, B: 2, R: 3, G: 4, C: COLORLESS };

/** Life paid for one Phyrexian symbol instead of mana. */
const PHYREXIAN_LIFE = 2;

/** Safety valve: a search past this many reachable pools gives up and says `check`. Real boards stay far below it. */
const MAX_POOLS = 1_000_000;

// --- Resolving a cost ---------------------------------------------------------------------

/** One way to pay the whole cost. */
interface Requirement {
  /** Mana that must be of this type, indexed by type. */
  need: number[];
  /** Mana needed in all: the typed ones plus the generic ones. */
  size: number;
  /** Life paid for Phyrexian symbols. */
  life: number;
}

/** One way to pay a single symbol: `type` set means mana of that type, otherwise generic or life. */
interface Step {
  type?: number;
  size: number;
  life: number;
}

function stepsFor(symbol: CostSymbol): Step[] {
  switch (symbol.kind) {
    case 'generic':
      return [{ size: symbol.n, life: 0 }];
    case 'color':
      return [{ type: TYPE_INDEX[symbol.c], size: 1, life: 0 }];
    case 'colorless':
      return [{ type: COLORLESS, size: 1, life: 0 }];
    case 'snow':
      return [{ size: 1, life: 0 }];
    case 'hybrid':
      return symbol.options.map((option) =>
        typeof option === 'number'
          ? { size: option, life: 0 }
          : { type: TYPE_INDEX[option], size: 1, life: 0 },
      );
    case 'phyrexian':
      return [
        ...(symbol.options
          ? stepsFor({ kind: 'hybrid', options: symbol.options })
          : [symbol.c === undefined ? { size: 1, life: 0 } : { type: TYPE_INDEX[symbol.c], size: 1, life: 0 }]),
        { size: 0, life: PHYREXIAN_LIFE },
      ];
    case 'x':
      // X is paid at its minimum, 0. What is spare after the rest is reported as maxX.
      return [{ size: 0, life: 0 }];
  }
}

/**
 * Every distinct way to pay the cost with at most `life` life. Ways that differ only in life keep
 * the cheaper one. Bounded by the number of distinct need vectors, not by 2^symbols.
 */
function resolveCost(cost: readonly CostSymbol[], extraGeneric: number, life: number): Requirement[] {
  const keyOf = (need: number[], size: number): string => `${need.join(',')}|${size}`;
  let ways = new Map<string, Requirement>();
  const start: Requirement = { need: new Array<number>(TYPE_COUNT).fill(0), size: extraGeneric, life: 0 };
  ways.set(keyOf(start.need, start.size), start);

  for (const symbol of cost) {
    const steps = stepsFor(symbol);
    const next = new Map<string, Requirement>();
    for (const way of ways.values()) {
      for (const step of steps) {
        const spent = way.life + step.life;
        if (spent > life) continue;
        const need = way.need.slice();
        if (step.type !== undefined) need[step.type] = (need[step.type] ?? 0) + 1;
        const size = way.size + step.size;
        const key = keyOf(need, size);
        const known = next.get(key);
        if (known === undefined || spent < known.life) next.set(key, { need, size, life: spent });
      }
    }
    ways = next;
  }
  return [...ways.values()];
}

// --- Sources ------------------------------------------------------------------------------

/** What one tap of a source can add to the pool: a count per type. */
interface Pick {
  counts: number[];
  size: number;
}

/** Sources with identical choices. */
interface SourceGroup {
  picks: Pick[];
  count: number;
}

function toPick(choice: ManaChoice): Pick {
  const counts = new Array<number>(TYPE_COUNT).fill(0);
  let size = 0;
  for (const mana of choice) {
    const index = TYPE_INDEX[mana];
    if (index === undefined) continue; // not a mana symbol: cannot be modelled, so not counted
    counts[index] = (counts[index] ?? 0) + 1;
    size++;
  }
  return { counts, size };
}

/** True when `a` makes no more mana of any type than `b`, so `b` is at least as good. */
function atMost(a: Pick, b: Pick): boolean {
  return a.counts.every((n, i) => n <= (b.counts[i] ?? 0));
}

/** The choices worth considering: no empty ones, no duplicates, none that another choice beats. */
function usefulPicks(choices: readonly ManaChoice[]): Pick[] {
  const unique = new Map<string, Pick>();
  for (const choice of choices) {
    const pick = toPick(choice);
    if (pick.size > 0) unique.set(pick.counts.join(','), pick);
  }
  const all = [...unique.values()];
  return all.filter((pick) => !all.some((other) => other !== pick && atMost(pick, other)));
}

interface SourceSet {
  groups: SourceGroup[];
  /** Sources that may make mana the groups do not show: unknown ones, and known ones marked partial. */
  unknown: number;
}

function collectSources(sources: readonly SourceProfile[]): SourceSet {
  const groups = new Map<string, SourceGroup>();
  let unknown = 0;
  for (const source of sources) {
    if (source.kind === 'unknown') {
      unknown++;
      continue;
    }
    if (source.kind !== 'known') continue;
    if (source.partial) unknown++;
    const picks = usefulPicks(source.choices);
    if (picks.length === 0) continue;
    const key = picks
      .map((pick) => pick.counts.join(','))
      .sort()
      .join(';');
    const group = groups.get(key);
    if (group === undefined) groups.set(key, { picks, count: 1 });
    else group.count++;
  }
  return { groups: [...groups.values()], unknown };
}

/** The most mana the sources can make in all, picking the biggest choice everywhere. */
function totalSupply(groups: readonly SourceGroup[]): number {
  let total = 0;
  for (const group of groups) {
    total += group.count * Math.max(...group.picks.map((pick) => pick.size));
  }
  return total;
}

// --- The search ---------------------------------------------------------------------------

interface Solution {
  /** The least life any way of paying costs. */
  life: number;
  /** The most mana left over after paying, among the ways that cost that least life. */
  spare: number;
}

/** Returned instead of a Solution when the search outgrew MAX_POOLS or its encoding. */
const TOO_BIG = Symbol('too big');

/**
 * Searches the pools the groups can make for one that pays some requirement. Returns the cheapest
 * (least life) payment, or null when none pays. `wantSpare` reads the leftover mana off the
 * answer, so the pool total is then never capped; otherwise it is capped at what a requirement needs.
 */
function solve(
  requirements: readonly Requirement[],
  groups: readonly SourceGroup[],
  wantSpare: boolean,
): Solution | null | typeof TOO_BIG {
  const supplyTotal = totalSupply(groups);

  // Per type, the most a pool could ever hold and the most any requirement needs of it.
  const cap = new Array<number>(TYPE_COUNT).fill(0);
  for (let type = 0; type < TYPE_COUNT; type++) {
    let supply = 0;
    for (const group of groups) {
      supply += group.count * Math.max(...group.picks.map((pick) => pick.counts[type] ?? 0));
    }
    const needed = Math.max(...requirements.map((r) => r.need[type] ?? 0));
    cap[type] = Math.min(supply, needed);
  }
  const maxSize = Math.max(...requirements.map((r) => r.size));
  // When every choice of a source makes the same amount of mana (every land, say), a pool that taps
  // everything holds exactly supplyTotal mana and beats any pool that taps less. The total then
  // need not be part of the pool, which shrinks the search a lot.
  const trackTotal = !groups.every((group) => group.picks.every((pick) => pick.size === group.picks[0]?.size));
  const capTotal = !trackTotal ? 0 : wantSpare ? supplyTotal : Math.min(supplyTotal, maxSize);

  // A pool is one integer: its capped count per type, then its capped total, in mixed radix.
  const radix = [...cap.map((c) => c + 1), capTotal + 1];
  const stride = new Array<number>(radix.length).fill(1);
  let space = 1;
  for (let i = radix.length - 1; i >= 0; i--) {
    stride[i] = space;
    space *= radix[i] ?? 1;
    if (space > Number.MAX_SAFE_INTEGER) return TOO_BIG;
  }
  const totalSlot = TYPE_COUNT;

  const reached = new Set<number>([0]);
  const parts = new Array<number>(radix.length).fill(0);
  /** Reads a pool's per-type counts and total into `parts`. */
  const decode = (pool: number): void => {
    for (let i = 0; i < radix.length; i++) {
      parts[i] = Math.floor(pool / (stride[i] ?? 1)) % (radix[i] ?? 1);
    }
  };
  for (const group of groups) {
    // Every pool so far is a start for this group's first tap; after that only new pools are.
    let frontier = [...reached];
    for (let tap = 0; tap < group.count && frontier.length > 0; tap++) {
      const fresh: number[] = [];
      for (const pool of frontier) {
        decode(pool);
        for (const pick of group.picks) {
          let next = 0;
          for (let type = 0; type < TYPE_COUNT; type++) {
            next += Math.min(cap[type] ?? 0, (parts[type] ?? 0) + (pick.counts[type] ?? 0)) * (stride[type] ?? 1);
          }
          next += Math.min(capTotal, (parts[totalSlot] ?? 0) + pick.size) * (stride[totalSlot] ?? 1);
          if (!reached.has(next)) {
            reached.add(next);
            fresh.push(next);
            if (reached.size > MAX_POOLS) return TOO_BIG;
          }
        }
      }
      frontier = fresh;
    }
  }

  const leastLife = Math.min(...requirements.map((r) => r.life));
  let best: Solution | null = null;
  for (const pool of reached) {
    decode(pool);
    const total = trackTotal ? (parts[totalSlot] ?? 0) : supplyTotal;
    for (const requirement of requirements) {
      if (best !== null && requirement.life > best.life) continue;
      if (requirement.size > total) continue;
      if (!requirement.need.every((n, type) => n <= (parts[type] ?? 0))) continue;
      const spare = total - requirement.size;
      if (best === null || requirement.life < best.life) best = { life: requirement.life, spare };
      else if (spare > best.spare) best.spare = spare;
    }
    // Nothing beats the cheapest way on life, and spare only matters when it is asked for.
    if (best !== null && best.life === leastLife && !wantSpare) break;
  }
  return best;
}

// --- Public -------------------------------------------------------------------------------

const CHECK: CastVerdict = { status: 'check' };

/** A usable amount of extra generic mana: a whole number, never negative. */
function wholeAmount(n: number | undefined): number {
  return n !== undefined && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/**
 * Can the player pay this cost with these untapped sources? Each known source taps for one of its
 * choices; sources that make no mana are ignored. Paying with mana is preferred to paying life.
 *
 * Unknown sources are never counted as mana. When the known sources can pay, the answer is the normal
 * one; when they cannot and any unknown source is untapped, the answer is `check`, never a shortfall.
 */
export function evaluateCast(input: PayInput): CastVerdict {
  if (input.cost === null) return CHECK;
  // No life to spend at zero or below (or when it is not a number): never "cannot tell".
  const life = Number.isFinite(input.life) ? Math.max(0, input.life) : input.life > 0 ? Infinity : 0;
  const requirements = resolveCost(input.cost, wholeAmount(input.extraGeneric), life);
  if (requirements.length === 0) return CHECK;

  const xCount = input.cost.filter((symbol) => symbol.kind === 'x').length;
  const { groups, unknown } = collectSources(input.sources);

  const payment = solve(requirements, groups, xCount > 0);
  if (payment === TOO_BIG) return CHECK;
  if (payment !== null) {
    return xCount > 0
      ? { status: 'castable', lifeCost: payment.life, maxX: Math.floor(payment.spare / xCount) }
      : { status: 'castable', lifeCost: payment.life };
  }

  // An unknown source may make any amount of mana, of any type, so it could turn any shortfall into
  // a cast. Never a red verdict while one is untapped.
  if (unknown > 0) return CHECK;

  const cheapest = Math.min(...requirements.map((r) => r.size));
  return totalSupply(groups) >= cheapest ? { status: 'short-colors' } : { status: 'short-mana' };
}
