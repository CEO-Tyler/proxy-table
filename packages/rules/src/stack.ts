// Resolving and removing stack objects (CR 405, 608, 701.6).
//
// STUB. Stage 1 item B owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (StackModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { StackModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const resolveTop: StackModule['resolveTop'] = () => notImplemented('stack.resolveTop', 'B');
export const removeFromStack: StackModule['removeFromStack'] = () => notImplemented('stack.removeFromStack', 'B');
