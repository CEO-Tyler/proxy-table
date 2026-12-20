// The public API behind index.ts: new game, apply an action, what a seat can do (docs section 2.1).
//
// STUB. Stage 1 item B owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (EngineModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { EngineModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const newGame: EngineModule['newGame'] = () => notImplemented('engine.newGame', 'B');
export const apply: EngineModule['apply'] = () => notImplemented('engine.apply', 'B');
export const legalActions: EngineModule['legalActions'] = () => notImplemented('engine.legalActions', 'B');
export const defaultAnswer: EngineModule['defaultAnswer'] = () => notImplemented('engine.defaultAnswer', 'B');
export const waitingOn: EngineModule['waitingOn'] = () => notImplemented('engine.waitingOn', 'B');
