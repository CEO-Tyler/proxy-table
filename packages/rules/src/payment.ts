// The automatic payment planner (docs section 2.5; CR 601.2g-h).
//
// STUB. Stage 1 item C owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (PaymentModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { PaymentModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const planPayment: PaymentModule['planPayment'] = () => notImplemented('payment.planPayment', 'C');
