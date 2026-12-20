// Players leaving and the end of the game (CR 104, 800.4).
//
// STUB. Stage 1 item E owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (MultiplayerModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { MultiplayerModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const eliminate: MultiplayerModule['eliminate'] = () => notImplemented('multiplayer.eliminate', 'E');
export const concede: MultiplayerModule['concede'] = () => notImplemented('multiplayer.concede', 'E');
export const checkGameEnd: MultiplayerModule['checkGameEnd'] = () => notImplemented('multiplayer.checkGameEnd', 'E');
