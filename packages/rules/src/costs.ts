// Costs and paying them (CR 118, 601.2f-h, 107.3).
//
// STUB. Stage 1 item C owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (CostsModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { CostsModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const totalCost: CostsModule['totalCost'] = () => notImplemented('costs.totalCost', 'C');
export const payCost: CostsModule['payCost'] = () => notImplemented('costs.payCost', 'C');
export const canPay: CostsModule['canPay'] = () => notImplemented('costs.canPay', 'C');
export const runTask: CostsModule['runTask'] = () => notImplemented('costs.runTask', 'C');
export const checkAnswer: CostsModule['checkAnswer'] = () => notImplemented('costs.checkAnswer', 'C');
