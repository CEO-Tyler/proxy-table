// Manual corrections (docs/RULES-ENGINE.md section 5.4).
//
// STUB. Stage 1 item A owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (FixModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { FixModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const applyFix: FixModule['applyFix'] = () => notImplemented('fix.applyFix', 'A');
export const fixFor: FixModule['fixFor'] = () => notImplemented('fix.fixFor', 'A');
