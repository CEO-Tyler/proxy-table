// Triggered abilities: matching events, ordering, putting on the stack (CR 603). Stage 1: built-in rule triggers only.
//
// STUB. Stage 1 item E owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (TriggersModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { TriggersModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const collect: TriggersModule['collect'] = () => notImplemented('triggers.collect', 'E');
export const putPendingTriggers: TriggersModule['putPendingTriggers'] = () => notImplemented('triggers.putPendingTriggers', 'E');
export const runTask: TriggersModule['runTask'] = () => notImplemented('triggers.runTask', 'E');
