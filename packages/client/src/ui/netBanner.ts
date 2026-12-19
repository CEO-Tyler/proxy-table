// The strip across the top that says what is wrong with the connection, over the lobby or the table.
// It lives outside the app root, so the table redrawing never touches it.
import type { ConnectionStatus } from '../net/connection.js';
import { h, setText } from './dom.js';
import { statusMessage } from './lobbyModel.js';

export interface NetBanner {
  show(status: ConnectionStatus): void;
  hide(): void;
}

const ACTIONS: Partial<Record<ConnectionStatus['state'], string>> = {
  waiting: 'Retry now',
  'taken-over': 'Use this tab instead',
  refused: 'Try again',
};

export function createNetBanner(parent: HTMLElement, actions: { retry(): void; leave(): void }): NetBanner {
  const text = h('span.net-text');
  const retry = h('button.btn.accent.small', { type: 'button', onclick: () => actions.retry() });
  const leave = h('button.btn.small', { type: 'button', onclick: () => actions.leave() }, 'Leave');
  const element = h('div.net-banner', { role: 'status', hidden: true }, text, retry, leave);
  parent.append(element);
  return {
    show(status) {
      const message = statusMessage(status);
      element.hidden = message === null;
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
