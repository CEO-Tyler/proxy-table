// Whether the engine carries out an effect or an ability entirely by itself (the confirm prompt,
// the coverage report).
import type { CostIR, EffectIR, StepIR } from '../ir.js';

/** A combat cost the engine pays itself: mana only (rules.ts payableByEngine, kept here so this file imports no engine module). */
const payableByEngine = (cost: CostIR): boolean => cost.parts.length === 0 && !cost.tap && !cost.untap && !(cost.mana ?? []).some((s) => s.kind === 'x');

/** For the confirm prompt and tests: whether every instruction of an effect has an executor (none is manual). */
export function fullyAutomatic(steps: readonly StepIR[]): boolean {
  const ok = (e: EffectIR | undefined): boolean => e === undefined || fullyAutomatic(e.steps);
  return steps.every((s) => {
    switch (s.op) {
      case 'manual': return false;
      case 'may': return ok(s.body) && ok(s.ifYouDo) && ok(s.whenYouDo) && ok(s.ifYouDont);
      case 'flip': return ok(s.win) && ok(s.lose);
      case 'modal': return s.modes.every((m) => ok(m));
      case 'delayed': return ok(s.body);
      case 'pay': case 'if': return ok(s.then) && ok(s.otherwise);
      default: return true;
    }
  });
}

/** The layers of power and toughness (CR 613.4): where a static ability a permanent is given is applied. */
const PT_LAYERS: readonly string[] = ['7a', '7b', '7c', '7d'];

/** Keywords the engine knows by name but does not carry out (the table does). */
const KEYWORDS_BY_HAND: readonly string[] = ['crew', 'cascade'];

/**
 * Whether the engine carries out the whole ability with no "resolve by hand" in it: it was
 * understood, every step has an executor, every cost can be paid by the engine, and a static or
 * replacement ability is one the engine applies itself.
 */
export function isAutomatic(a: import('../ir.js').AbilityIR): boolean {
  type AbilityIR = import('../ir.js').AbilityIR;
  if (a.conf !== 'understood') return false;
  const costOk = (c: CostIR | undefined): boolean => c === undefined || c.parts.every((p) => p.k !== 'unread');
  const nested = (abs: readonly AbilityIR[]): boolean => abs.every(isAutomatic);
  // A static ability a permanent is given, when it changes characteristics (CR 613.1), is applied
  // only if all of it works in layer 7 (layers.ts applyGranted); given one that changes types,
  // colours or abilities, the permanent says "check this". Rule changes are read as given.
  const given = (abs: readonly AbilityIR[]): boolean => nested(abs) && abs.every((x) => x.kind !== 'static' || x.mods.every((m) => 'rule' in m || PT_LAYERS.includes(m.layer)));
  const stepsOk = (steps: readonly StepIR[]): boolean => fullyAutomatic(steps) && steps.every((s) => {
    if (s.op === 'grant') return given(s.abilities);
    if (s.op === 'token') return nested(s.spec.abilities);
    if (s.op === 'may') return stepsOk(s.body.steps) && stepsOk(s.ifYouDo?.steps ?? []) && stepsOk(s.whenYouDo?.steps ?? []) && stepsOk(s.ifYouDont?.steps ?? []);
    if (s.op === 'flip') return stepsOk(s.win?.steps ?? []) && stepsOk(s.lose?.steps ?? []);
    if (s.op === 'modal') return s.modes.every((m) => stepsOk(m.steps));
    if (s.op === 'pay' || s.op === 'if') return (s.op === 'if' ? s.cond.c !== 'manual' : costOk(s.cost)) && stepsOk(s.then?.steps ?? []) && stepsOk(s.otherwise?.steps ?? []);
    if (s.op === 'delayed') return stepsOk(s.body.steps);
    if (s.op === 'addMana') return s.restriction?.k !== 'manual';
    if (s.op === 'combatRule') return !('cost' in s.rule) || payableByEngine(s.rule.cost);
    return true;
  });
  switch (a.kind) {
    case 'keyword': return !KEYWORDS_BY_HAND.includes(a.kw) && costOk(a.cost);
    case 'spell': return stepsOk(a.effect.steps);
    case 'activated': return costOk(a.cost) && a.cond?.c !== 'manual' && stepsOk(a.effect.steps);
    // "Whenever you cast a creature spell, it becomes ...": the spell and the permanent it becomes; the engine changes permanents only (effects/become.ts).
    case 'triggered': return a.ifCond?.c !== 'manual' && stepsOk(a.effect.steps) && !(a.when.ev === 'cast' && a.effect.steps[0]?.op === 'become' && a.effect.steps[0].what.t === 'it');
    case 'static':
      return a.cond?.c !== 'manual' && a.mods.every((m) => ('rule' in m
        ? m.rule.k !== 'manual' && m.rule.k !== 'castFrom' && !((m.rule.k === 'attackCost' || m.rule.k === 'blockCost') && !payableByEngine(m.rule.cost))
        : m.modify.k !== 'addAbilities' || given(m.modify.abilities)));
    case 'replacement': return ['entersTapped', 'entersWithCounters', 'moveInstead', 'prevent'].includes(a.rep.apply.k) && (a.rep.event === 'enter' || a.rep.event === 'zoneChange' || a.rep.event === 'damage');
    case 'deckRule': return true;
    default: return false;
  }
}
