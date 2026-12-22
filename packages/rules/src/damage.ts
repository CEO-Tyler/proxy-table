// Dealing damage (CR 120): one function for combat damage and for damage from effects, so that
// deathtouch, lifelink, infect, wither, toxic, protection, prevention, planeswalker loyalty and
// commander damage are the same wherever damage comes from.
import { allChars } from './characteristics.js';
import { makePrompt } from './agenda.js';
import { emit } from './events.js';
import type { Answer, Prompt } from './prompts.js';
import type { ShieldPlan } from './shields.js';
import { amountShields, plan } from './shields.js';
import { hasDeathtouch, hasLifelink } from './keywords.js';
import { matchBody } from './layers.js';
import type { CardLibrary } from './library.js';
import { countersForbidden, lifeLocked, rulesInForce } from './playerRules.js';
import { protectedFrom } from './rules.js';
import type { Derived, GameState, ObjId, Seat, Target } from './state.js';
import { countersOn, findObject, hasType, isCommander, isPlaying } from './state.js';

/** n damage from src (as it is, or last was) to a permanent or a player. */
export interface Hit { src: Derived; to: Target; n: number;
  /** CR 615.12: this damage can't be prevented (prevention effects and protection do nothing to it). */
  unpreventable?: true }

const addCounters = (state: GameState, id: ObjId, kind: string, n: number): void => {
  const obj = findObject(state, id);
  if (!obj || n <= 0) return;
  obj.counters[kind] = countersOn(obj, kind) + n;
  emit(state, 'public', { k: 'counters', on: { obj: id }, kind, delta: n });
};

/** The n of each "toxic n" a source has, added up (CR 702.164b). */
function toxicOf(d: Derived): number {
  let n = 0;
  for (const a of d.abilities) if (a.ir.kind === 'keyword' && a.ir.kw === 'toxic') n += a.ir.n ?? 1;
  return n;
}

/**
 * How much of a hit is prevented by static abilities on the battlefield (CR 615) and by
 * protection (CR 702.16e). Prevention "shields" that are used up are not modelled: a static
 * "prevent N" applies to every hit.
 */
function prevented(state: GameState, board: readonly Derived[], hit: Hit, target: Derived | null, combat: boolean): number {
  if (target && protectedFrom(state, target, hit.src)) return hit.n;
  let stop = 0;
  for (const src of board) {
    for (const entry of src.abilities) {
      const ir = entry.ir;
      if (ir.kind !== 'replacement' || ir.rep.event !== 'damage' || ir.rep.apply.k !== 'prevent' || ir.rep.unless) continue;
      const m = ir.rep.match;
      if (m.combat !== undefined && m.combat !== combat) continue;
      if (m.what !== undefined) {
        if (!target) continue;
        if (m.what === 'self' ? target.id !== src.id : !matchBody(state, m.what, target, src.controller, src.id)) continue;
      }
      if (m.player !== undefined) {
        if (!('player' in hit.to)) continue;
        const seat = hit.to.player;
        if (m.player === 'you' ? seat !== src.controller : m.player === 'eachOpponent' ? seat === src.controller : m.player !== 'eachPlayer') continue;
      }
      if (m.what === undefined && m.player === undefined) continue;
      const n = ir.rep.apply.n;
      if (n === 'all') return hit.n;
      if (typeof n === 'number') stop += n;
    }
  }
  // Effects that prevent all damage this turn (CR 615.1); a shield of another turn is over.
  for (const s of state.shields ?? []) {
    if (s.turn !== state.turn.number || (s.combat && !combat)) continue;
    if (s.left !== undefined) continue;   // a shield that is used up: shields.ts
    if (s.objs === null) return hit.n;
    if (s.side !== 'by' && target && s.objs.includes(target.id)) return hit.n;
    if (s.side !== 'to' && s.objs.includes(hit.src.id)) return hit.n;
  }
  return Math.min(hit.n, stop);
}

function shieldPlan(state: GameState, board: readonly Derived[], byId: ReadonlyMap<ObjId, Derived>, hits: readonly Hit[], combat: boolean, picks: readonly number[]): ShieldPlan | null {
  return plan(state, byId, hits, combat, picks, (i) => {
    const hit = hits[i] as Hit;
    return prevented(state, board, hit, 'obj' in hit.to ? byId.get(hit.to.obj) ?? null : null, combat);
  });
}

/**
 * The decision the affected player still has to make about shields before these hits are dealt
 * (CR 615.7, 616.1), as a prompt; null when the picks settle everything. The caller asks, adds the
 * answer to picks, asks again, and passes the picks to dealDamage.
 */
export function shieldQuestion(state: GameState, lib: CardLibrary, hits: readonly Hit[], combat: boolean, picks: readonly number[]): Prompt | null {
  if (amountShields(state).length === 0) return null;
  const board = allChars(state, lib, 'battlefield');
  const ask = shieldPlan(state, board, new Map(board.map((d) => [d.id, d])), hits, combat, picks)?.ask ?? null;
  if (!ask) return null;
  return makePrompt(state, {
    seat: ask.seat, title: 'choosing which damage to prevent',
    body: { k: 'modes', min: 1, max: 1, texts: ask.texts }, default: { k: 'modes', modes: [0] },
  });
}

/** The pick a shield prompt's answer stands for. */
export function shieldPick(answer: Answer | undefined): number {
  return answer && answer.k === 'modes' && typeof answer.modes[0] === 'number' ? answer.modes[0] : 0;
}

/** Uses the shields up and says what each prevented (CR 615.7; a 'prevented' event for "when damage is prevented this way", CR 615.13). */
function useShields(state: GameState, hits: readonly Hit[], p: ShieldPlan): void {
  for (const u of p.used) {
    const s = (state.shields ?? []).find((x) => x.id === u.shield);
    if (!s || s.left === undefined || u.n <= 0) continue;
    s.left -= u.n;
    emit(state, 'public', { k: 'prevented', shield: u.shield, to: (hits[u.hit] as Hit).to, n: u.n });
  }
}

/**
 * Deals every hit at once (CR 120.3, 510.2): life, poison, marked damage, -1/-1 counters,
 * loyalty; then lifelink for each source (CR 702.15b). Emits 'damage', 'life' and 'counters'
 * events. combat: this is combat damage (commander damage, CR 903.10a; toxic, CR 702.164c).
 * Returns what each hit really dealt, parallel to hits.
 */
export function dealDamage(state: GameState, lib: CardLibrary, hits: readonly Hit[], combat: boolean, picks: readonly number[] = []): number[] {
  const board = allChars(state, lib, 'battlefield');
  const byId = new Map(board.map((d) => [d.id, d]));
  // Shields that are used up, with what the affected players decided about them (CR 615.7, 616.1).
  const shielded = shieldPlan(state, board, byId, hits, combat, picks);
  const dealt: number[] = [];
  const bySource = new Map<ObjId, { src: Derived; n: number }>();
  // CR 101.2, 119.7, 119.8: the rules about players and counters in force as the damage is dealt.
  const force = rulesInForce(state, lib);
  for (const hit of hits) {
    const target = 'obj' in hit.to ? byId.get(hit.to.obj) ?? null : null;
    let n = hit.n;
    if (n <= 0 || ('obj' in hit.to && !target) || ('player' in hit.to && !isPlaying(state, hit.to.player))) { dealt.push(0); continue; }   // CR 120.8
    if (target && !(hasType(target, 'creature') || hasType(target, 'planeswalker') || hasType(target, 'battle'))) { dealt.push(0); continue; }   // CR 120.1
    if (!hit.unpreventable) n -= shielded ? shielded.stop[dealt.length] ?? 0 : prevented(state, board, hit, target, combat);
    if (n <= 0) { dealt.push(0); continue; }
    dealt.push(n);
    const src = hit.src;
    const tally = bySource.get(src.id) ?? { src, n: 0 };
    tally.n += n;
    bySource.set(src.id, tally);
    const infect = src.keywords.includes('infect');
    if ('player' in hit.to) {
      const seat: Seat = hit.to.player;
      const p = state.players[seat];
      if (!p) continue;
      const srcObj = findObject(state, src.id);
      const card = combat && srcObj && isCommander(state, srcObj) ? srcObj.card : null;
      emit(state, 'public', { k: 'damage', src: src.id, to: { player: seat }, n, combat, commander: card });
      const noPoison = countersForbidden(state, lib, { player: seat }, 'poison', force);
      if (infect) {
        // CR 702.90b, 120.3b: poison counters instead of life loss.
        if (!noPoison) {
          p.poison += n;
          emit(state, 'public', { k: 'counters', on: { player: seat }, kind: 'poison', delta: n });
        }
      } else if (!lifeLocked(state, lib, seat, 'lose', combat ? 'combatDamage' : 'other', force)) {
        p.life -= n;   // CR 120.3a
        emit(state, 'public', { k: 'life', seat, delta: -n, cause: 'damage' });
      }
      if (card !== null) p.commanderDamage[card] = (p.commanderDamage[card] ?? 0) + n;   // CR 903.10a
      const toxic = combat ? toxicOf(src) : 0;
      if (toxic > 0 && !noPoison) {
        // CR 702.164c, 120.3g.
        p.poison += toxic;
        emit(state, 'public', { k: 'counters', on: { player: seat }, kind: 'poison', delta: toxic });
      }
      continue;
    }
    const obj = findObject(state, hit.to.obj);
    if (!obj || !target) continue;
    emit(state, 'public', { k: 'damage', src: src.id, to: { obj: obj.id }, n, combat, commander: null });
    if (hasType(target, 'creature')) {
      // CR 702.80a wither, 702.90c infect, 120.3d: -1/-1 counters instead of marked damage.
      if (infect || src.keywords.includes('wither')) { if (!countersForbidden(state, lib, { obj: obj.id }, '-1/-1', force)) addCounters(state, obj.id, '-1/-1', n); }
      else obj.damage += n;   // CR 120.3e
      if (hasDeathtouch(src.keywords)) obj.deathtouched = true;   // CR 702.2b, for sba.ts
    }
    if (hasType(target, 'planeswalker')) {
      // CR 120.3c: that many loyalty counters are removed.
      const removed = Math.min(n, countersOn(obj, 'loyalty'));
      if (removed > 0) {
        const left = countersOn(obj, 'loyalty') - removed;
        if (left > 0) obj.counters.loyalty = left;
        else delete obj.counters.loyalty;
        emit(state, 'public', { k: 'counters', on: { obj: obj.id }, kind: 'loyalty', delta: -removed });
      }
    }
  }
  if (shielded) useShields(state, hits, shielded);
  // CR 702.15b, 702.15e: each lifelink source is its own life gain.
  for (const { src, n } of bySource.values()) {
    if (n <= 0 || !hasLifelink(src.keywords)) continue;
    const p = state.players[src.controller];
    if (!p || !isPlaying(state, src.controller) || lifeLocked(state, lib, src.controller, 'gain', 'other', force)) continue;
    p.life += n;
    emit(state, 'public', { k: 'life', seat: src.controller, delta: n, cause: 'gain' });
  }
  return dealt;
}
