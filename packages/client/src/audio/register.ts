// Hooks the sounds into the table, the server messages and the Settings window.
import { onServerMessage } from '../net/serverBus.js';
import { registerSettingsSection } from '../ui/settingsDialog.js';
import { registerTableFeature } from '../ui/tableFeatures.js';
import { audio } from './engine.js';
import { coalesce, diffEvents } from './events.js';
import { renderAudioSettings } from './settingsSection.js';

const GESTURES = ['pointerdown', 'keydown'] as const;

/** Unlocks audio on the first click or key press, wherever in the app that is. */
function unlockOnGesture(): void {
  if (typeof document === 'undefined') return;
  const unlock = (): void => {
    // Stays until audio is really running: resuming takes a moment.
    if (!audio().unlock()) return;
    for (const type of GESTURES) document.removeEventListener(type, unlock, true);
  };
  for (const type of GESTURES) document.addEventListener(type, unlock, true);
}

unlockOnGesture();

registerSettingsSection({ id: 'audio', title: 'Sound', order: 10, render: (body) => renderAudioSettings(body, audio()) });

registerTableFeature((_parts, ui) => {
  const off = onServerMessage((m) => {
    if (m.t === 'cue' && m.cue === 'attack' && m.to === ui.view.seat) audio().play(['attacked']);
  });
  return {
    update(view, previous) {
      audio().play(coalesce(diffEvents(previous, view, { index: ui.index, overrides: ui.overrides })));
    },
    destroy: off,
  };
});
