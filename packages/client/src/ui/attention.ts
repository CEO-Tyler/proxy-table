// Getting the player back when the table needs them. On the manual table that is when it becomes
// their turn; in a rules game, when the game waits on them (the class the rules feature puts on the
// viewer's area for the gold outline, `r-waiting`). Their own turn starting already has its sound
// (audio/events.ts, "Your turn starts"); being needed on someone else's turn plays a softer chime.
// While the tab is in the background the title flashes "Your move — <room>" until it is looked at
// again, or until the table no longer needs them. Nothing here is sent anywhere.
import type { PlayerView } from '@proxytable/shared';
import { audio } from '../audio/engine.js';
import type { SlotId } from '../audio/slots.js';
import { registerTableFeature, type TableFeature, type TableParts } from './tableFeatures.js';
import type { Ui } from './uiTypes.js';

/** The class the rules feature sets on a seat's area while the game waits on that player. */
export const WAITING_CLASS = 'r-waiting';
const FLASH_MS = 1000;

/** The parts of `document` used here. */
export interface PageLike {
  title: string;
  hidden?: boolean;
  hasFocus?(): boolean;
  addEventListener(type: string, fn: () => void): void;
  removeEventListener(type: string, fn: () => void): void;
}

export interface AttentionDeps {
  page: PageLike;
  /** Where focus comes back (`window`). */
  window?: { addEventListener?(type: string, fn: () => void): void; removeEventListener?(type: string, fn: () => void): void };
  play(slots: SlotId[]): void;
}

/** Whether the viewer is looking at another tab or window. */
export function inBackground(page: PageLike): boolean {
  return page.hidden === true || (typeof page.hasFocus === 'function' && !page.hasFocus());
}

/** Whether the table needs the viewer: their turn on the manual table, the game waiting on them in a rules game. */
export function needsViewer(view: PlayerView, own: { classList: { contains(name: string): boolean } }, rules: boolean): boolean {
  if (!view.started || !view.turn) return false;
  return rules ? own.classList.contains(WAITING_CLASS) : view.turn.activeSeat === view.seat;
}

/** Alternates the page title with a message until stopped, then puts the title back. */
export class TitleFlash {
  private timer: ReturnType<typeof setInterval> | undefined;
  private base: string | null = null;
  private message = '';

  constructor(
    private readonly page: Pick<PageLike, 'title'>,
    private readonly period = FLASH_MS,
  ) {}

  get flashing(): boolean {
    return this.base !== null;
  }

  start(message: string): void {
    this.message = message;
    if (this.base !== null) return;
    this.base = this.page.title;
    this.page.title = message;
    this.timer = setInterval(() => {
      this.page.title = this.page.title === this.message ? (this.base ?? '') : this.message;
    }, this.period);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    if (this.base !== null) this.page.title = this.base;
    this.base = null;
  }
}

export function createAttention(parts: Pick<TableParts, 'own' | 'side'>, ui: Ui, deps: AttentionDeps): TableFeature {
  const flash = new TitleFlash(deps.page);
  let needed = false;
  const room = (): string => {
    const title = parts.side.querySelector?.('.room-title')?.textContent?.trim();
    return title ? title : 'Proxy Table';
  };
  const back = (): void => {
    if (!inBackground(deps.page)) flash.stop();
  };
  deps.page.addEventListener('visibilitychange', back);
  deps.window?.addEventListener?.('focus', back);

  return {
    update(view, previous) {
      const rules = ui.rules !== undefined;
      // Someone watching a rules game sees a player's seat as their own: the game never needs them.
      const now = ui.rules?.spectator !== true && ui.pov === undefined && needsViewer(view, parts.own, rules);
      // The first drawing of a table (a reload, a rejoin) is not news.
      const rose = now && !needed && previous !== null;
      needed = now;
      if (!now) return flash.stop();
      if (!rose) return;
      const theirTurn = view.turn !== null && view.turn.activeSeat !== view.seat;
      // Their own turn starting already rings (audio/events.ts); being needed on another's turn chimes.
      if (rules && theirTurn) deps.play(['needsYou']);
      if (inBackground(deps.page)) flash.start(`Your move — ${room()}`);
    },
    destroy() {
      flash.stop();
      deps.page.removeEventListener('visibilitychange', back);
      deps.window?.removeEventListener?.('focus', back);
    },
  };
}

registerTableFeature((parts, ui) => {
  if (typeof document === 'undefined') return {};
  return createAttention(parts, ui, {
    page: document as unknown as PageLike,
    window: typeof window === 'undefined' ? undefined : window,
    play: (slots) => audio().play(slots),
  });
});
