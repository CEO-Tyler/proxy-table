// Registers the custom playmats: the room messages, the table drawing and the settings section.
import './playmat.css';
import { defaultStore } from '../data/kvStore.js';
import { onServerMessage } from '../net/serverBus.js';
import { registerSettingsSection } from '../ui/settingsDialog.js';
import { registerTableFeature } from '../ui/tableFeatures.js';
import { createPlaymatFeature } from './feature.js';
import { playmatSection } from './settings.js';
import { createPlaymatStore } from './store.js';
import { createPlaymatSync } from './sync.js';

const store = createPlaymatStore(defaultStore());
const sync = createPlaymatSync(store);
onServerMessage(sync.onServerMessage);
registerTableFeature((parts, ui) => createPlaymatFeature(parts, store, sync, () => ui.rules?.spectator === true || ui.pov !== undefined));
registerSettingsSection(playmatSection(store));
