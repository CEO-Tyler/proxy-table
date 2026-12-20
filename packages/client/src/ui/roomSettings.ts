// The room's game settings in the waiting room. The controls are built once and show the server's
// values; a change sends only the field the player touched.
import type { GameSettings } from '@proxytable/shared';
import { h, setChildren } from './dom.js';

/** The starting life totals offered; a room holding another value shows that one too. */
const STARTING_LIFE = [20, 30, 40];

type Flag = 'autoUntap' | 'autoDraw' | 'skipFirstDraw';

const FLAGS: readonly (readonly [Flag, string])[] = [
  ['autoUntap', 'Untap automatically at the start of a turn'],
  ['autoDraw', 'Draw automatically in the draw step'],
  ['skipFirstDraw', 'The first player skips the first draw'],
];

export interface RoomSettingsPanel {
  element: HTMLElement;
  /** `enabled` is false while there is no connection to send a change on. */
  update(settings: GameSettings, enabled: boolean): void;
}

export function createRoomSettings(onChange: (change: Partial<GameSettings>) => void): RoomSettingsPanel {
  const life = h('select.start-life');
  life.addEventListener('change', () => onChange({ startingLife: Number(life.value) }));
  const options = new Map<number, HTMLOptionElement>();
  const option = (n: number): HTMLOptionElement => {
    let found = options.get(n);
    if (!found) {
      found = h('option', { value: String(n) }, String(n));
      options.set(n, found);
    }
    return found;
  };
  const boxes = FLAGS.map(([key, label]) => {
    const input = h('input', { type: 'checkbox' });
    input.addEventListener('change', () => onChange({ [key]: input.checked }));
    return { key, input, row: h('label.check', null, input, label) };
  });
  const element = h(
    'div.room-settings',
    null,
    h('h3', null, 'Game settings'),
    h('label.life-row', null, h('span', null, 'Starting life'), life),
    ...boxes.map((box) => box.row),
    h('p.muted', null, 'Anyone here can change these until the game starts.'),
  );

  return {
    element,
    update(settings, enabled) {
      const values = [...new Set([...STARTING_LIFE, settings.startingLife])].sort((a, b) => a - b);
      setChildren(life, values.map(option));
      // Written only when different, so an update from someone else leaves an open list alone.
      if (life.value !== String(settings.startingLife)) life.value = String(settings.startingLife);
      life.disabled = !enabled;
      for (const { key, input } of boxes) {
        input.checked = settings[key];
        input.disabled = !enabled;
      }
    },
  };
}
