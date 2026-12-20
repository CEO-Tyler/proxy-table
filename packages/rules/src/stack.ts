// Resolving and removing stack objects (CR 405, 608, 701.6).
//
// Stage 1 has no effect executors (they are Stage 4, effects/*.ts), so the only things that
// resolve by themselves are objects with nothing to carry out: permanent spells, and spells and
// abilities whose effect is empty. Everything else becomes the 'resolveByHand' prompt of docs
// section 2.6: the controller does what the text says with fixes, then answers Done.
import { ask, makePrompt, pushTask, takeAnswer } from './agenda.js';
import { abandonCast, isLegalTarget, effectSteps, isPermanentSpell, targetReqs } from './casting.js';
import { chars } from './characteristics.js';
import type { StackModule } from './contracts.js';
import { emit } from './events.js';
import type { CardLibrary } from './library.js';
import { givePriority } from './priority.js';
import type { GameObject, GameState, MoveCause, ObjId, TaskOf } from './state.js';
import { findObject, getObject, makeMoveRequest, stackTop } from './state.js';
import * as zones from './zones.js';

export const resolveTop: StackModule['resolveTop'] = (state, lib, t) => {
  // The object is remembered by id: while a prompt waits, a fix may add to or take from the stack.
  const id = t.phase === 'check' ? stackTop(state)?.id : typeof t.memo.obj === 'string' ? t.memo.obj : undefined;
  const obj = id === undefined ? undefined : findObject(state, id);
  const go = (phase: TaskOf<'resolveTop'>['phase']): void => {
    pushTask(state, { ...t, phase, stage: 0, memo: { ...t.memo, obj: id ?? null } });
  };

  if (t.phase !== 'check' && t.stage > 0) {
    // A prompt of this task was answered; take the answer even when the object is gone.
    if (t.phase === 'confirm') {
      const apply = takeAnswer(state, 'confirmReading').apply;
      if (obj && obj.zone === 'stack') return go(apply ? 'effects' : 'byHand');
    } else {
      takeAnswer(state, 'resolveByHand');
      if (obj && obj.zone === 'stack') return go('finish');
    }
  }
  if (!obj || obj.zone !== 'stack' || obj.stack === null) {
    // It left the stack some other way (a fix, its controller leaving): nothing resolves.
    givePriority(state, state.turn.active);
    return;
  }
  const st = obj.stack;

  switch (t.phase) {
    case 'check': {
      // CR 608.2b: with targets, at least one must still be legal.
      if (allTargetsIllegal(state, lib, obj)) {
        removeFromStack(state, lib, obj.id, 'fizzled', 'graveyard');
        givePriority(state, state.turn.active);
        return;
      }
      const steps = effectSteps(state, lib, obj);
      // No executor exists for any instruction yet, so "can do it by itself" means "nothing to do".
      // A triggered item without an ability (PendingTrigger.builtin: a rule-made trigger) would
      // be carried out by triggers.ts; Stage 1 has none, so one put there by hand is resolved by hand.
      const noAbility = st.kind !== 'spell' && st.ability === null;
      const automatic = st.kind !== 'manual' && !noAbility && st.confidence !== 'none' && steps.length === 0;
      if (!automatic) return go('byHand');
      if (st.confidence === 'partial' && !state.settings.trustPartial) return go('confirm');
      return go('effects');
    }
    case 'confirm': {
      const prompt = makePrompt(state, {
        seat: obj.controller,
        for: obj.id,
        title: 'checking how a card was read',
        body: { k: 'confirmReading', obj: obj.id, explained: st.text },
        default: { k: 'confirmReading', apply: true },
      });
      ask(state, prompt, { ...t, stage: 1 });
      return;
    }
    case 'byHand': {
      const prompt = makePrompt(state, {
        seat: obj.controller,
        for: obj.id,
        title: 'resolving by hand',
        body: { k: 'resolveByHand', obj: obj.id, text: st.text },
        default: { k: 'resolveByHand', done: true },
      });
      ask(state, prompt, { ...t, stage: 1 });
      return;
    }
    case 'effects':
      // CR 608.2c-m: the instructions, in order. Stage 4 runs the executors here.
      return go('finish');
    case 'finish':
      leaveStackResolved(state, lib, obj);
      // CR 117.3b: the active player receives priority after a spell or ability resolves.
      givePriority(state, state.turn.active);
      return;
  }
};

/** CR 608.2b: the object has targets and every one of them is now illegal. */
function allTargetsIllegal(state: GameState, lib: CardLibrary, obj: GameObject): boolean {
  const st = obj.stack;
  if (!st) return false;
  const reqs = targetReqs(effectSteps(state, lib, obj), st.modes);
  let any = false;
  for (let i = 0; i < st.targets.length; i++) {
    for (const target of st.targets[i] ?? []) {
      any = true;
      if (isLegalTarget(state, lib, obj, reqs[i] ?? null, target)) return false;
    }
  }
  return any;
}

/** The last part of resolving (CR 608.2n, 608.3): where the object goes. */
function leaveStackResolved(state: GameState, lib: CardLibrary, obj: GameObject): void {
  const id = obj.id;
  if (obj.kind === 'ability') {
    // CR 608.2n: an ability is removed from the stack and ceases to exist (zones deletes it whatever the zone named).
    zones.moveObject(state, lib, makeMoveRequest(id, 'graveyard', 'resolve'));
  } else if (isPermanentSpell(chars(state, lib, id))) {
    // CR 608.3: a permanent spell enters the battlefield under its controller's control.
    zones.moveObject(state, lib, makeMoveRequest(id, 'battlefield', 'resolve', { controller: obj.controller }));
  } else {
    // CR 608.2n: an instant or sorcery is put into its owner's graveyard.
    zones.moveObject(state, lib, makeMoveRequest(id, 'graveyard', 'resolve'));
  }
  emit(state, 'public', { k: 'resolve', obj: id });
}

export const removeFromStack: StackModule['removeFromStack'] = (state, lib, id, how, to) => {
  const obj = getObject(state, id);
  if (obj.zone !== 'stack') throw new Error('removeFromStack: ' + id + ' is in ' + obj.zone + ', not on the stack');
  forget(state, id);
  // CR 701.6a: a countered spell is put into its owner's graveyard; CR 608.2b the same for one
  // with no legal target. An ability just ceases to exist (zones sees to that).
  const cause: MoveCause = how === 'countered' ? 'countered' : how === 'fix' ? 'fix' : 'effect';
  zones.moveObject(state, lib, makeMoveRequest(id, to, cause));
  if (how !== 'fix') emit(state, 'public', { k: how, obj: id });
};

/** Drops the work still queued for a stack object that is being taken away while it is cast. */
function forget(state: GameState, id: ObjId): void {
  if (state.casting?.obj === id) abandonCast(state);
}
