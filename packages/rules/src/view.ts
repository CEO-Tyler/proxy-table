// The per-seat projection: the engine's only exit for information.
//
// STUB. Stage 1 item A owns this file and replaces every body below. The names and
// signatures are the contract in contracts.ts (ViewModule): other modules call them, so keep
// them; add whatever else the module needs.
import type { ViewModule } from './contracts.js';
import { notImplemented } from './contracts.js';

export const viewFor: ViewModule['viewFor'] = () => notImplemented('view.viewFor', 'A');
