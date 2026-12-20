// Zone changes: the only code that edits state.zones (CR 400-408, 400.7, 111.8, 903.9b).
//
// STUB. Stage 1 item A owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (ZonesModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { ZonesModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const moveObject: ZonesModule['moveObject'] = () => notImplemented('zones.moveObject', 'A');
export const moveObjects: ZonesModule['moveObjects'] = () => notImplemented('zones.moveObjects', 'A');
export const createToken: ZonesModule['createToken'] = () => notImplemented('zones.createToken', 'A');
export const createStackAbility: ZonesModule['createStackAbility'] = () => notImplemented('zones.createStackAbility', 'A');
export const draw: ZonesModule['draw'] = () => notImplemented('zones.draw', 'A');
export const shuffleLibrary: ZonesModule['shuffleLibrary'] = () => notImplemented('zones.shuffleLibrary', 'A');
export const runTask: ZonesModule['runTask'] = () => notImplemented('zones.runTask', 'A');
