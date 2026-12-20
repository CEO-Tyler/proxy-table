// Combat (CR 506-511, 802) with the Stage 1 keywords.
//
// STUB. Stage 1 item D owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (CombatModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { CombatModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const declareAttackers: CombatModule['declareAttackers'] = () => notImplemented('combat.declareAttackers', 'D');
export const declareBlockers: CombatModule['declareBlockers'] = () => notImplemented('combat.declareBlockers', 'D');
export const dealCombatDamage: CombatModule['dealCombatDamage'] = () => notImplemented('combat.dealCombatDamage', 'D');
export const attackOptions: CombatModule['attackOptions'] = () => notImplemented('combat.attackOptions', 'D');
export const blockOptions: CombatModule['blockOptions'] = () => notImplemented('combat.blockOptions', 'D');
export const needsFirstStrikeStep: CombatModule['needsFirstStrikeStep'] = () => notImplemented('combat.needsFirstStrikeStep', 'D');
export const removeFromCombat: CombatModule['removeFromCombat'] = () => notImplemented('combat.removeFromCombat', 'D');
export const runTask: CombatModule['runTask'] = () => notImplemented('combat.runTask', 'D');
export const checkAnswer: CombatModule['checkAnswer'] = () => notImplemented('combat.checkAnswer', 'D');
