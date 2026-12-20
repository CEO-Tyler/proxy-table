// State-based actions (CR 704, 104.3).
//
// STUB. Stage 1 item E owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (SbaModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { SbaModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const performSBAs: SbaModule['performSBAs'] = () => notImplemented('sba.performSBAs', 'E');
export const runTask: SbaModule['runTask'] = () => notImplemented('sba.runTask', 'E');
