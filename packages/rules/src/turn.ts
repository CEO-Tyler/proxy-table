// Turn structure and turn-based actions (CR 500-514, 703, 103.8).
//
// STUB. Stage 1 item B owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (TurnModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { TurnModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const stepTurnBasedActions: TurnModule['stepTurnBasedActions'] = () => notImplemented('turn.stepTurnBasedActions', 'B');
export const nextStep: TurnModule['nextStep'] = () => notImplemented('turn.nextStep', 'B');
export const runTask: TurnModule['runTask'] = () => notImplemented('turn.runTask', 'B');
