// Mana pools and mana abilities (CR 106, 605).
//
// STUB. Stage 1 item C owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (ManaModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { ManaModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const activateManaAbility: ManaModule['activateManaAbility'] = () => notImplemented('mana.activateManaAbility', 'C');
export const manaSources: ManaModule['manaSources'] = () => notImplemented('mana.manaSources', 'C');
export const addMana: ManaModule['addMana'] = () => notImplemented('mana.addMana', 'C');
export const emptyPools: ManaModule['emptyPools'] = () => notImplemented('mana.emptyPools', 'C');
