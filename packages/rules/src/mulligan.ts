// Mulligans (CR 103.5).
//
// STUB. Stage 1 item E owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (MulliganModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { MulliganModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const runTask: MulliganModule['runTask'] = () => notImplemented('mulligan.runTask', 'E');
export const cardsToBottom: MulliganModule['cardsToBottom'] = () => notImplemented('mulligan.cardsToBottom', 'E');
export const checkAnswer: MulliganModule['checkAnswer'] = () => notImplemented('mulligan.checkAnswer', 'E');
