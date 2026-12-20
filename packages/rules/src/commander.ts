// Commander rules: setup, tax, identity, deck warnings (CR 903, 702.124).
//
// STUB. Stage 1 item E owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (CommanderModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { CommanderModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const setup: CommanderModule['setup'] = () => notImplemented('commander.setup', 'E');
export const tax: CommanderModule['tax'] = () => notImplemented('commander.tax', 'E');
export const identity: CommanderModule['identity'] = () => notImplemented('commander.identity', 'E');
export const checkDeck: CommanderModule['checkDeck'] = () => notImplemented('commander.checkDeck', 'E');
