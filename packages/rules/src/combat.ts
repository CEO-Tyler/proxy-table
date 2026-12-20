// Combat (CR 506-511, 802) with the Stage 1 keywords.
//
// Stage 1 item D. Commander games use the attack multiple players option (CR 802): every
// opponent is a defending player, and each attacker chooses a player or a planeswalker one of
// them controls. Keyword behaviour comes from the data in keywords.ts, never from ifs here.
//
// Task flow (each runner is resumable: a prompt pushes the task back with stage + 1):
//   declareAttackers  stage 0 asks the active player, stage 1 declares (CR 508.1).
//   declareBlockers   asks each defending player in APNAP order, one prompt at a time, recording
//                     each player's blocks as they are answered (CR 509.1, 802.4).
//   combatDamage      'assign' walks every creature that deals damage this step, attackers first
//                     and then blockers by controller in APNAP order (CR 510.1, 802.5); it asks
//                     'assignDamage' only where there is a real choice and keeps the assignments
//                     made so far in memo.plan. Then all damage is dealt at once (CR 510.2).
// Destruction is not done here: lethal damage and deathtouch are left for sba.ts (CR 704.5g-h).
import { ask, makePrompt, takeAnswers } from './agenda.js';
import { allChars } from './characteristics.js';
import type { AnswerChecker, CombatModule } from './contracts.js';
import { emit } from './events.js';
import {
  cantAttack, damageSteps, evasionAllows, hasDeathtouch, hasLifelink, hasTrample, ignoresSummoningSickness, minBlockers, tapsToAttack,
} from './keywords.js';
import type { CardLibrary } from './library.js';
import type { Answer, AnswerOf, AttackOption, BlockOption, Prompt, PromptBodyOf } from './prompts.js';
import type { CombatAttacker, CombatState, Derived, GameState, Json, ObjId, Seat, Target, TaskOf } from './state.js';
import {
  apnapOrder, countersOn, findObject, getObject, hasType, isCommander, isPlaying, isSummoningSick, opponentsOf, sameTarget,
} from './state.js';

// ---------------------------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------------------------

/**
 * The key, in GameObject.chosen of an attacking creature, that marks it as attacking nothing:
 * the planeswalker it attacked was removed from combat (CR 506.4c). Its value is the seat that
 * was the defending player, which CombatAttacker.target then names, because target cannot be
 * null. Such a creature can still be blocked by that player, but deals no combat damage when
 * unblocked (CR 510.1b) and none to that player with trample (CR 702.19f).
 */
export const ATTACKING_NOTHING = 'combat.attackingNothing';

/** A fresh combat (CR 506.1), for turn.ts at the beginning of combat or for the first combat task. */
export function emptyCombat(): CombatState {
  return { attackers: [], blockers: [], attackersDeclared: false, blockersDeclared: false, firstStrikeStep: false, dealtFirstStrike: [] };
}

function ensureCombat(state: GameState): CombatState {
  if (!state.turn.combat) state.turn.combat = emptyCombat();
  return state.turn.combat;
}

/** The battlefield's characteristics by id, computed once for a decision. */
type Board = Record<ObjId, Derived>;
function board(state: GameState, lib: CardLibrary): Board {
  const out: Board = {};
  for (const d of allChars(state, lib, 'battlefield')) out[d.id] = d;
  return out;
}
const at = (b: Board, id: ObjId): Derived | undefined => (Object.hasOwn(b, id) ? b[id] : undefined);

/** Only a creature can attack or block, and not a battle (CR 506.3, 508.1a, 509.1a). */
const isCombatCreature = (d: Derived): boolean => hasType(d, 'creature') && !hasType(d, 'battle');
const powerOf = (d: Derived): number => Math.max(0, d.power ?? 0);
const nameOf = (b: Board, id: ObjId): string => at(b, id)?.name ?? 'That creature';

function attackingNothing(state: GameState, id: ObjId): boolean {
  const obj = findObject(state, id);
  return obj !== undefined && Object.hasOwn(obj.chosen, ATTACKING_NOTHING);
}

function clearAttackingNothing(state: GameState, id: ObjId): void {
  const obj = findObject(state, id);
  if (obj && Object.hasOwn(obj.chosen, ATTACKING_NOTHING)) delete obj.chosen[ATTACKING_NOTHING];
}

/**
 * The defending player of an attacker (CR 506.2, 802.2a): the player it attacks or the
 * controller of the planeswalker it attacks. null when that planeswalker is gone.
 */
export function defenderOf(state: GameState, attacker: CombatAttacker): Seat | null {
  if ('player' in attacker.target) return attacker.target.player;
  return findObject(state, attacker.target.obj)?.controller ?? null;
}

/** Defending players being attacked, in APNAP order (CR 802.4). */
export function defendingPlayers(state: GameState): Seat[] {
  const combat = state.turn.combat;
  if (!combat) return [];
  const attacked = new Set<Seat>();
  for (const a of combat.attackers) {
    const seat = defenderOf(state, a);
    if (seat !== null) attacked.add(seat);
  }
  return apnapOrder(state).filter((s) => attacked.has(s) && s !== state.turn.active);
}

/** Whether what an attacker attacks can still be dealt its combat damage (CR 506.4c, 510.1b, 800.4a). */
function liveTarget(state: GameState, b: Board, attacker: CombatAttacker): Target | null {
  if (attackingNothing(state, attacker.id)) return null;
  const t = attacker.target;
  if ('player' in t) return isPlaying(state, t.player) ? t : null;
  const pw = at(b, t.obj);
  const me = at(b, attacker.id);
  if (!pw || !hasType(pw, 'planeswalker') || (me && pw.controller === me.controller)) return null;
  return t;
}

// ---------------------------------------------------------------------------------------------
// Declare attackers (CR 508.1, 802.3)
// ---------------------------------------------------------------------------------------------

export const attackOptions: CombatModule['attackOptions'] = (state, lib) => {
  const active = state.turn.active;
  if (!isPlaying(state, active)) return [];
  const b = board(state, lib);
  const ids = state.zones.battlefield;
  // CR 802.2, 508.1b: every opponent, and every planeswalker an opponent controls.
  const targets: Target[] = [];
  for (const seat of opponentsOf(state, active)) {
    targets.push({ player: seat });
    for (const id of ids) {
      const d = at(b, id);
      if (d && d.controller === seat && hasType(d, 'planeswalker')) targets.push({ obj: id });
    }
  }
  if (targets.length === 0) return [];
  const already = new Set(state.turn.combat?.attackers.map((a) => a.id) ?? []);
  const options: AttackOption[] = [];
  for (const id of ids) {
    const d = at(b, id);
    if (!d || d.controller !== active || !isCombatCreature(d) || d.tapped || already.has(id)) continue;
    if (cantAttack(d.keywords)) continue;                                                        // CR 702.3b
    if (isSummoningSick(state, getObject(state, id)) && !ignoresSummoningSickness(d.keywords)) continue;   // CR 302.6, 702.10b
    options.push({ id, targets: targets.map((t) => ({ ...t })) });
  }
  return options;
};

/** Why an attack declaration is illegal, or null (CR 508.1a-d). */
function attackersProblem(state: GameState, lib: CardLibrary, body: PromptBodyOf<'attackers'>, answer: AnswerOf<'attackers'>): string | null {
  const b = board(state, lib);
  const now = attackOptions(state, lib);
  const seen = new Set<ObjId>();
  for (const { id, target } of answer.attacks) {
    const name = nameOf(b, id);
    if (seen.has(id)) return name + ' can attack only once.';
    seen.add(id);
    const offered = body.options.find((o) => o.id === id);
    const able = now.find((o) => o.id === id);
    if (!offered || !able) return name + " can't attack now: it must be an untapped creature you have controlled since your turn began (or have haste), without defender.";
    if (!offered.targets.some((t) => sameTarget(t, target)) || !able.targets.some((t) => sameTarget(t, target))) {
      return name + ' can attack only an opponent or a planeswalker an opponent controls.';
    }
  }
  for (const id of body.must) {
    if (now.some((o) => o.id === id) && !seen.has(id)) return nameOf(b, id) + ' attacks this combat if able.';   // CR 508.1d
  }
  return null;
}

function askAttackers(state: GameState, lib: CardLibrary, task: TaskOf<'declareAttackers'>): void {
  const combat = ensureCombat(state);
  if (combat.attackersDeclared) return;
  // A mark left from an earlier combat means nothing now.
  for (const id of state.zones.battlefield) if (!combat.attackers.some((a) => a.id === id)) clearAttackingNothing(state, id);
  const options = attackOptions(state, lib);
  if (options.length === 0) {
    combat.attackersDeclared = true;   // no possible attacker: none is declared
    return;
  }
  const must: ObjId[] = [];
  const prompt = makePrompt(state, {
    seat: state.turn.active,
    title: 'declaring attackers',
    body: { k: 'attackers', options, must },
    default: { k: 'attackers', attacks: [] },
  });
  ask(state, prompt, { k: 'declareAttackers', stage: task.stage + 1, memo: {} });
}

export const declareAttackers: CombatModule['declareAttackers'] = (state, lib, task) => {
  if (task.stage === 0) {
    askAttackers(state, lib, task);
    return;
  }
  const { prompts, answers } = takeAnswers(state);
  const prompt = prompts[0];
  const answer = answers[0];
  if (!prompt || prompt.body.k !== 'attackers' || answer?.k !== 'attackers') throw new Error('declareAttackers: expected an attackers answer');
  if (attackersProblem(state, lib, prompt.body, answer) !== null) {
    // Checked when it was answered; the board changed since (a fix). Ask again.
    askAttackers(state, lib, { ...task, stage: 0 });
    return;
  }
  const combat = ensureCombat(state);
  const b = board(state, lib);
  // CR 508.1f: tap the chosen creatures, except those with vigilance (702.20b).
  for (const { id } of answer.attacks) {
    const obj = getObject(state, id);
    if (tapsToAttack(at(b, id)?.keywords ?? []) && !obj.status.tapped) {
      obj.status.tapped = true;
      emit(state, 'public', { k: 'tap', obj: id });
    }
  }
  // CR 508.1k: they become attacking creatures.
  for (const { id, target } of answer.attacks) {
    clearAttackingNothing(state, id);
    combat.attackers.push({ id, target: { ...target }, blockedBy: [], blocked: false });
    emit(state, 'public', { k: 'attack', obj: id, target: { ...target } });
  }
  combat.attackersDeclared = true;
};

// ---------------------------------------------------------------------------------------------
// Declare blockers (CR 509.1, 802.4)
// ---------------------------------------------------------------------------------------------

/** How many attackers one creature may block at once. Stage 1 has nothing that raises it. */
const MAX_BLOCKS = 1;

export const blockOptions: CombatModule['blockOptions'] = (state, lib, defender) => {
  const combat = state.turn.combat;
  if (!combat || !isPlaying(state, defender)) return [];
  const b = board(state, lib);
  // CR 802.4a: only creatures attacking this player or their planeswalkers.
  const attackers = combat.attackers.filter((a) => at(b, a.id) !== undefined && defenderOf(state, a) === defender);
  if (attackers.length === 0) return [];
  const blocking = new Set(combat.blockers.map((x) => x.id));
  const blockers = state.zones.battlefield.filter((id) => {
    const d = at(b, id);
    return d !== undefined && d.controller === defender && isCombatCreature(d) && !d.tapped && !blocking.has(id) && !combat.attackers.some((a) => a.id === id);
  });
  const options: BlockOption[] = blockers.map((id) => ({
    id,
    canBlock: attackers
      .filter((a) => evasionAllows((at(b, a.id) as Derived).keywords, (at(b, id) as Derived).keywords))   // CR 509.1b, 702.9b, 702.17b
      .map((a) => a.id),
    maxBlocks: MAX_BLOCKS,
  }));
  // CR 702.111b: an attacker that too few of these creatures could block can't be blocked by them at all.
  for (const a of attackers) {
    const could = options.filter((o) => o.canBlock.includes(a.id)).length;
    if (could < minBlockers((at(b, a.id) as Derived).keywords)) {
      for (const o of options) o.canBlock = o.canBlock.filter((x) => x !== a.id);
    }
  }
  return options.filter((o) => o.canBlock.length > 0);
};

/** Why one defending player's block declaration is illegal, or null (CR 509.1a-c, 802.4b). */
function blockersProblem(state: GameState, lib: CardLibrary, seat: Seat, body: PromptBodyOf<'blockers'>, answer: AnswerOf<'blockers'>): string | null {
  const b = board(state, lib);
  const now = blockOptions(state, lib, seat);
  const seen = new Set<ObjId>();
  const count: Record<ObjId, number> = {};
  for (const { id, attackers } of answer.blocks) {
    const name = nameOf(b, id);
    if (seen.has(id)) return name + ' is listed twice.';
    seen.add(id);
    const offered = body.options.find((o) => o.id === id);
    const able = now.find((o) => o.id === id);
    if (!offered || !able) return name + " can't block: it must be an untapped creature you control.";
    if (attackers.length === 0) return name + ' must block a creature, or be left out.';
    if (attackers.length > Math.min(offered.maxBlocks, able.maxBlocks)) return name + " can't block more than " + offered.maxBlocks + (offered.maxBlocks === 1 ? ' creature.' : ' creatures.');
    if (new Set(attackers).size !== attackers.length) return name + ' blocks the same creature twice.';
    for (const a of attackers) {
      if (!offered.canBlock.includes(a) || !able.canBlock.includes(a)) {
        const why = at(b, a)?.keywords.includes('flying') ? ' (it has flying: only creatures with flying or reach can block it)' : '';
        return name + " can't block " + nameOf(b, a) + why + '.';
      }
      count[a] = (count[a] ?? 0) + 1;
    }
  }
  // CR 702.111b, 802.4b: counted among this player's blockers only.
  for (const [a, n] of Object.entries(count)) {
    const need = minBlockers(at(b, a)?.keywords ?? []);
    if (n < need) return nameOf(b, a) + " has menace: it can't be blocked except by " + need + ' or more creatures.';
  }
  return null;
}

/** Records one defending player's blocks (CR 509.1g-h). */
function recordBlocks(state: GameState, blocks: AnswerOf<'blockers'>['blocks']): void {
  const combat = ensureCombat(state);
  for (const { id, attackers } of blocks) {
    combat.blockers.push({ id, blocking: [...attackers] });
    for (const a of attackers) {
      const att = combat.attackers.find((x) => x.id === a);
      if (!att) continue;
      att.blockedBy.push(id);
      att.blocked = true;
      emit(state, 'public', { k: 'block', obj: id, attacker: a });
    }
  }
}

export const declareBlockers: CombatModule['declareBlockers'] = (state, lib, task) => {
  const combat = ensureCombat(state);
  let remaining: Seat[];
  if (task.stage === 0) {
    // turn.ts may name the defenders or leave the list empty for this module to work out.
    remaining = task.defenders.length > 0 ? apnapOrder(state).filter((s) => task.defenders.includes(s)) : defendingPlayers(state);
  } else {
    const { prompts, answers } = takeAnswers(state);
    const prompt = prompts[0];
    const answer = answers[0];
    if (!prompt || prompt.body.k !== 'blockers' || answer?.k !== 'blockers') throw new Error('declareBlockers: expected a blockers answer');
    remaining = [...task.defenders];
    if (blockersProblem(state, lib, prompt.seat, prompt.body, answer) !== null) remaining.unshift(prompt.seat);   // the board changed (a fix): ask again
    else recordBlocks(state, answer.blocks);
  }
  while (remaining.length > 0) {
    const seat = remaining.shift() as Seat;
    const options = blockOptions(state, lib, seat);
    if (options.length === 0) continue;
    const prompt = makePrompt(state, {
      seat,
      title: 'declaring blockers',
      body: { k: 'blockers', options },
      default: { k: 'blockers', blocks: [] },
    });
    ask(state, prompt, { k: 'declareBlockers', defenders: remaining, stage: task.stage + 1, memo: {} });
    return;
  }
  combat.blockersDeclared = true;
};

// ---------------------------------------------------------------------------------------------
// Combat damage (CR 510, 702.2, 702.4, 702.7, 702.15, 702.19, 903.10a)
// ---------------------------------------------------------------------------------------------

/** One creature's combat damage assignment: amounts[i] to to[i]. Kept in the task memo, so plain JSON. */
export interface Assignment { src: ObjId; to: Target[]; amounts: number[] }

export const needsFirstStrikeStep: CombatModule['needsFirstStrikeStep'] = (state, lib) => {
  const combat = state.turn.combat;
  if (!combat) return false;
  const b = board(state, lib);
  const ids = [...combat.attackers.map((a) => a.id), ...combat.blockers.map((x) => x.id)];
  return ids.some((id) => damageSteps(at(b, id)?.keywords ?? []).first);   // CR 510.4
};

/** Whether a creature assigns combat damage in this step (CR 510.4, 702.4b-d, 702.7b-c). */
function dealsThisStep(combat: CombatState, d: Derived, firstStrike: boolean): boolean {
  const steps = damageSteps(d.keywords);
  if (firstStrike) return steps.first;
  if (!combat.firstStrikeStep) return true;
  return !combat.dealtFirstStrike.includes(d.id) || (steps.first && steps.regular);
}

/** The creatures that deal combat damage this step: attackers, then blockers by controller in APNAP order (CR 510.1, 802.5). */
function damageSources(state: GameState, b: Board, combat: CombatState, firstStrike: boolean): ObjId[] {
  const attackers = combat.attackers.map((a) => a.id);
  const order = apnapOrder(state);
  const rank = (seat: Seat): number => (order.includes(seat) ? order.indexOf(seat) : order.length);
  const blockers = combat.blockers
    .map((x, i) => ({ id: x.id, i, seat: at(b, x.id)?.controller ?? -1 }))
    .sort((p, q) => rank(p.seat) - rank(q.seat) || p.i - q.i)
    .map((x) => x.id);
  return [...attackers, ...blockers].filter((id) => {
    const d = at(b, id);
    return d !== undefined && dealsThisStep(combat, d, firstStrike);
  });
}

const targetKey = (t: Target): string => ('obj' in t ? 'o:' + t.obj : 'p:' + t.player);

/** Damage already assigned this step to each recipient by earlier assignments, and whether any of it has deathtouch. */
type Pending = Record<string, { n: number; deathtouch: boolean }>;
function pendingOf(b: Board, plan: readonly Assignment[]): Pending {
  const pending: Pending = {};
  for (const a of plan) {
    const dt = hasDeathtouch(at(b, a.src)?.keywords ?? []);
    a.to.forEach((t, i) => {
      const key = targetKey(t);
      const p = pending[key] ?? (pending[key] = { n: 0, deathtouch: false });
      p.n += a.amounts[i] ?? 0;
      if (dt && (a.amounts[i] ?? 0) > 0) p.deathtouch = true;
    });
  }
  return pending;
}

/**
 * Lethal damage still needed by a creature recipient from this source: its toughness less the
 * damage marked and the damage already assigned this step (CR 702.19b); 1 from a source with
 * deathtouch (CR 702.2c); 0 once deathtouch damage is already assigned to it.
 */
function lethalFor(state: GameState, b: Board, pending: Pending, source: Derived, recipient: ObjId): number {
  const d = at(b, recipient);
  if (!d) return 0;
  const p = pending[targetKey({ obj: recipient })];
  if (p?.deathtouch) return 0;
  const left = Math.max(0, (d.toughness ?? 0) - getObject(state, recipient).damage - (p?.n ?? 0));
  return hasDeathtouch(source.keywords) ? Math.min(1, left) : left;
}

/** What a recipient that is not a blocker still "needs": a planeswalker's loyalty left, 0 for a player. */
function lethalForTarget(b: Board, pending: Pending, t: Target): number {
  if (!('obj' in t)) return 0;
  return Math.max(0, (at(b, t.obj)?.loyalty ?? 0) - (pending[targetKey(t)]?.n ?? 0));
}

/** Lethal damage to each blocker in order, then the rest to the trample target or else the last blocker. */
function defaultAmounts(total: number, lethal: readonly number[], blockers: number, tramples: boolean): number[] {
  const amounts = lethal.map(() => 0);
  let left = total;
  for (let i = 0; i < blockers; i++) {
    const n = Math.min(left, lethal[i] ?? 0);
    amounts[i] = n;
    left -= n;
  }
  if (left > 0) {
    const last = tramples ? lethal.length - 1 : blockers - 1;
    amounts[last] = (amounts[last] ?? 0) + left;
  }
  return amounts;
}

/** A creature's assignment this step: the default, and the prompt body when its controller has a real choice. null: it assigns nothing. */
function planFor(
  state: GameState, b: Board, combat: CombatState, pending: Pending, src: ObjId,
): { assignment: Assignment; body: PromptBodyOf<'assignDamage'> | null } | null {
  const d = at(b, src);
  if (!d) return null;
  const total = powerOf(d);
  if (total <= 0) return null;   // CR 510.1a
  const attacker = combat.attackers.find((a) => a.id === src);
  let blockers: ObjId[];
  let target: Target | null = null;
  if (attacker) {
    target = liveTarget(state, b, attacker);
    if (!attacker.blocked) {
      // CR 510.1b: all of it to what it attacks, if anything.
      return target ? { assignment: { src, to: [target], amounts: [total] }, body: null } : null;
    }
    blockers = attacker.blockedBy.filter((id) => at(b, id) !== undefined && combat.blockers.some((x) => x.id === id && x.blocking.includes(src)));
    if (!hasTrample(d.keywords)) target = null;
    if (blockers.length === 0) {
      // CR 510.1c: no damage; CR 702.19d: with trample, all of it to what it attacks.
      return target ? { assignment: { src, to: [target], amounts: [total] }, body: null } : null;
    }
  } else {
    const blocker = combat.blockers.find((x) => x.id === src);
    if (!blocker) return null;
    // CR 510.1d: to the creatures it blocks that are still attacking.
    blockers = blocker.blocking.filter((id) => at(b, id) !== undefined && combat.attackers.some((a) => a.id === id));
    if (blockers.length === 0) return null;
  }
  const recipients: Target[] = blockers.map((id) => ({ obj: id }));
  const lethal = blockers.map((id) => lethalFor(state, b, pending, d, id));
  if (target) {
    recipients.push({ ...target });
    lethal.push(lethalForTarget(b, pending, target));
  }
  const amounts = defaultAmounts(total, lethal, blockers.length, target !== null);
  const assignment: Assignment = { src, to: recipients, amounts };
  const lethalSum = lethal.slice(0, blockers.length).reduce((x, y) => x + y, 0);
  const choice = blockers.length >= 2 || (target !== null && total > lethalSum);
  return { assignment, body: choice ? { k: 'assignDamage', source: src, total, recipients, lethal, trample: target !== null } : null };
}

/** Why a damage assignment is illegal, or null (CR 510.1c-d, 702.19b). */
function assignProblem(body: PromptBodyOf<'assignDamage'>, answer: AnswerOf<'assignDamage'>): string | null {
  const sum = answer.amounts.reduce((x, y) => x + y, 0);
  if (sum !== body.total) return 'Assign exactly ' + body.total + ' damage (' + sum + ' assigned).';
  if (body.trample) {
    const last = body.recipients.length - 1;
    const short = body.lethal.slice(0, last).some((need, i) => (answer.amounts[i] ?? 0) < need);
    if ((answer.amounts[last] ?? 0) > 0 && short) return 'With trample, each blocker must be assigned lethal damage before any goes past it.';
  }
  return null;
}

/** Deals every assignment at once (CR 510.2, 120.3): one simultaneous damage event. */
function dealAll(state: GameState, lib: CardLibrary, plan: readonly Assignment[]): void {
  // Characteristics as damage is dealt; nothing changes them until the event is over.
  const b = board(state, lib);
  const hits: { src: Derived; to: Target; n: number }[] = [];
  const combat = state.turn.combat;
  const inCombat = (id: ObjId): boolean => combat !== null && (combat.attackers.some((x) => x.id === id) || combat.blockers.some((x) => x.id === id));
  for (const a of plan) {
    const src = at(b, a.src);
    if (!src || !inCombat(a.src)) continue;
    a.to.forEach((to, i) => {
      const n = a.amounts[i] ?? 0;
      if (n <= 0) return;   // CR 120.8
      if ('player' in to) {
        if (isPlaying(state, to.player)) hits.push({ src, to, n });
        return;
      }
      const r = at(b, to.obj);
      if (r && (hasType(r, 'creature') || hasType(r, 'planeswalker'))) hits.push({ src, to, n });   // CR 120.1a
    });
  }
  const dealt: Record<ObjId, number> = {};
  for (const { src, to, n } of hits) {
    dealt[src.id] = (dealt[src.id] ?? 0) + n;
    if ('player' in to) {
      const p = state.players[to.player];
      if (!p) continue;
      const srcObj = getObject(state, src.id);
      const card = isCommander(state, srcObj) ? srcObj.card : null;
      p.life -= n;   // CR 120.3a
      if (card !== null) p.commanderDamage[card] = (p.commanderDamage[card] ?? 0) + n;   // CR 903.10a
      emit(state, 'public', { k: 'damage', src: src.id, to: { player: to.player }, n, combat: true, commander: card });
      emit(state, 'public', { k: 'life', seat: to.player, delta: -n, cause: 'damage' });
      continue;
    }
    const obj = getObject(state, to.obj);
    const r = at(b, to.obj) as Derived;
    if (hasType(r, 'creature')) {
      obj.damage += n;   // CR 120.3e
      if (hasDeathtouch(src.keywords)) obj.deathtouched = true;   // CR 702.2b, for sba.ts
    }
    emit(state, 'public', { k: 'damage', src: src.id, to: { obj: to.obj }, n, combat: true, commander: null });
    if (hasType(r, 'planeswalker')) {
      // CR 120.3c: that many loyalty counters are removed.
      const removed = Math.min(n, countersOn(obj, 'loyalty'));
      if (removed > 0) {
        const left = countersOn(obj, 'loyalty') - removed;
        if (left > 0) obj.counters.loyalty = left;
        else delete obj.counters.loyalty;
        emit(state, 'public', { k: 'counters', on: { obj: to.obj }, kind: 'loyalty', delta: -removed });
      }
    }
  }
  // CR 702.15b, 702.15e: each lifelink source is its own life gain.
  for (const a of plan) {
    const src = at(b, a.src);
    const n = dealt[a.src] ?? 0;
    if (!src || n <= 0 || !hasLifelink(src.keywords)) continue;
    const p = state.players[src.controller];
    if (!p || !isPlaying(state, src.controller)) continue;
    p.life += n;
    emit(state, 'public', { k: 'life', seat: src.controller, delta: n, cause: 'gain' });
    dealt[a.src] = 0;
  }
}

const planOf = (memo: Record<string, Json>): Assignment[] => (Array.isArray(memo.plan) ? (memo.plan as unknown as Assignment[]) : []);

export const dealCombatDamage: CombatModule['dealCombatDamage'] = (state, lib, task) => {
  const combat = state.turn.combat;
  if (!combat) return;
  const plan = planOf(task.memo).map((a) => ({ src: a.src, to: a.to.map((t) => ({ ...t })), amounts: [...a.amounts] }));
  if (task.stage === 0 && task.firstStrike) {
    // CR 510.4: who has first strike or double strike as this step begins.
    const b0 = board(state, lib);
    combat.firstStrikeStep = true;
    combat.dealtFirstStrike = damageSources(state, b0, combat, true);
  }
  if (task.stage > 0 && state.pending) {
    const { prompts, answers } = takeAnswers(state);
    const prompt = prompts[0];
    const answer = answers[0];
    if (!prompt || prompt.body.k !== 'assignDamage' || answer?.k !== 'assignDamage') throw new Error('combatDamage: expected an assignDamage answer');
    const use = assignProblem(prompt.body, answer) === null ? answer : (prompt.default as AnswerOf<'assignDamage'>);
    plan.push({ src: prompt.body.source, to: prompt.body.recipients.map((t) => ({ ...t })), amounts: [...use.amounts] });
  }
  const b = board(state, lib);
  const done = new Set(plan.map((a) => a.src));
  for (const src of damageSources(state, b, combat, task.firstStrike)) {
    if (done.has(src)) continue;
    const next = planFor(state, b, combat, pendingOf(b, plan), src);
    if (!next) continue;
    if (next.body && task.phase === 'assign') {
      const prompt = makePrompt(state, {
        seat: (at(b, src) as Derived).controller,
        for: src,
        title: 'assigning combat damage',
        body: next.body,
        default: { k: 'assignDamage', amounts: next.assignment.amounts },
      });
      ask(state, prompt, {
        k: 'combatDamage', firstStrike: task.firstStrike, phase: 'assign', stage: task.stage + 1,
        memo: { plan: plan as unknown as Json },
      });
      return;
    }
    plan.push(next.assignment);
    done.add(src);
  }
  dealAll(state, lib, plan);
};

// ---------------------------------------------------------------------------------------------
// Leaving combat, dispatch, answer checks
// ---------------------------------------------------------------------------------------------

export const removeFromCombat: CombatModule['removeFromCombat'] = (state, obj) => {
  const combat = state.turn.combat;
  if (!combat) return;
  // CR 506.4: it stops being an attacking, blocking, blocked or unblocked creature.
  if (combat.attackers.some((a) => a.id === obj)) {
    combat.attackers = combat.attackers.filter((a) => a.id !== obj);
    for (const x of combat.blockers) x.blocking = x.blocking.filter((id) => id !== obj);
    clearAttackingNothing(state, obj);
  }
  if (combat.blockers.some((x) => x.id === obj)) {
    combat.blockers = combat.blockers.filter((x) => x.id !== obj);
    // CR 509.1h: an attacker stays blocked when its blockers leave.
    for (const a of combat.attackers) a.blockedBy = a.blockedBy.filter((id) => id !== obj);
  }
  combat.dealtFirstStrike = combat.dealtFirstStrike.filter((id) => id !== obj);
  // CR 506.4c: a planeswalker removed from combat leaves its attackers attacking nothing.
  for (const a of combat.attackers) {
    if (!('obj' in a.target) || a.target.obj !== obj) continue;
    const seat = findObject(state, obj)?.controller ?? opponentsOf(state, state.turn.active)[0] ?? state.turn.active;
    a.target = { player: seat };
    const attacker = findObject(state, a.id);
    if (attacker) attacker.chosen[ATTACKING_NOTHING] = seat;
  }
};

export const runTask: CombatModule['runTask'] = (state, lib, task) => {
  switch (task.k) {
    case 'declareAttackers': return declareAttackers(state, lib, task);
    case 'declareBlockers': return declareBlockers(state, lib, task);
    case 'combatDamage': return dealCombatDamage(state, lib, task);
  }
};

export const checkAnswer: AnswerChecker = (state: GameState, lib: CardLibrary, prompt: Prompt, answer: Answer) => {
  const body = prompt.body;
  if (body.k !== answer.k) return 'That is not an answer to this question.';
  switch (body.k) {
    case 'attackers': return attackersProblem(state, lib, body, answer as AnswerOf<'attackers'>);
    case 'blockers': return blockersProblem(state, lib, prompt.seat, body, answer as AnswerOf<'blockers'>);
    case 'assignDamage': return assignProblem(body, answer as AnswerOf<'assignDamage'>);
    default: return null;
  }
};
