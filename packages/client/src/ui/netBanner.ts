// The strip across the top that says what is wrong with the connection, over the lobby or the table.
// It lives outside the app root, so the table redrawing never touches it.
import type { ConnectionStatus } from '../net/connection.js';
import { h, setText } from './dom.js';
import { statusMessage } from './lobbyModel.js';
import './lobby.css';

export interface NetBanner {
  show(status: ConnectionStatus): void;
  hide(): void;
}

const ACTIONS: Partial<Record<ConnectionStatus['state'], string>> = {
  waiting: 'Retry now',
  'taken-over': 'Use this tab instead',
  refused: 'Try again',
};

/** How the banner looks for each state: busy (trying), stopped (this tab gave way) or refused. */
const TONE: Partial<Record<ConnectionStatus['state'], string>> = {
  connecting: 'busy',
  waiting: 'busy',
  'taken-over': 'stopped',
  refused: 'refused',
};

export function createNetBanner(parent: HTMLElement, actions: { retry(): void; leave(): void }): NetBanner {
  const text = h('span.net-text');
  const retry = h('button.ptl-btn.primary.small', { type: 'button', onclick: () => actions.retry() });
  const leave = h('button.ptl-btn.ghost.small', { type: 'button', onclick: () => actions.leave() }, 'Leave');
  const element = h('div.net-banner.ptl-net', { role: 'status', hidden: true }, h('span.ptl-net-icon', { 'aria-hidden': 'true' }), text, retry, leave);
  parent.append(element);
  return {
    show(status) {
      const message = statusMessage(status);
      element.hidden = message === null;
      element.dataset.tone = TONE[status.state] ?? 'busy';
      setText(text, message ?? '');
      const label = ACTIONS[status.state];
      retry.hidden = label === undefined;
      setText(retry, label ?? '');
    },
    hide() {
      element.hidden = true;
    },
  };
}
