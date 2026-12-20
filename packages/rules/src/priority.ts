// The driver loop and priority (CR 117, 704.3, 603.3, 731).
//
// STUB. Stage 1 item B owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (PriorityModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { PriorityModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const advance: PriorityModule['advance'] = () => notImplemented('priority.advance', 'B');
export const pass: PriorityModule['pass'] = () => notImplemented('priority.pass', 'B');
export const givePriority: PriorityModule['givePriority'] = () => notImplemented('priority.givePriority', 'B');
export const runTask: PriorityModule['runTask'] = () => notImplemented('priority.runTask', 'B');
