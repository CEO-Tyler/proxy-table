// Casting spells, activating abilities, playing lands, cancelling (CR 601, 602, 116, 305, 734).
//
// STUB. Stage 1 item B owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (CastingModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { CastingModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const startCast: CastingModule['startCast'] = () => notImplemented('casting.startCast', 'B');
export const startActivate: CastingModule['startActivate'] = () => notImplemented('casting.startActivate', 'B');
export const continueCast: CastingModule['continueCast'] = () => notImplemented('casting.continueCast', 'B');
export const playLand: CastingModule['playLand'] = () => notImplemented('casting.playLand', 'B');
export const canCancel: CastingModule['canCancel'] = () => notImplemented('casting.canCancel', 'B');
export const checkAnswer: CastingModule['checkAnswer'] = () => notImplemented('casting.checkAnswer', 'B');
