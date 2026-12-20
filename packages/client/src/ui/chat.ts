// Game log and chat. The input box is built once, so typing survives every state update.
import { LIMITS } from '@proxytable/shared';
import { h } from './dom.js';
import type { Ui } from './uiTypes.js';
import { isChatLine } from './viewModel.js';
import { lastSendWent, noteSend } from '../net/serverBus.js';

export class ChatPanel {
  readonly element: HTMLElement;
  private readonly list = h('div.log');
  private readonly notices = h('div.notices');
  private readonly input = h('input.chat-input', { type: 'text', placeholder: 'Say something…', maxLength: LIMITS.maxChat });
  private shown: readonly string[] = [];

  constructor(private readonly ui: () => Ui) {
    const form = h('form.chat-form', null, this.input, h('button.btn.small', { type: 'submit' }, 'Send'));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.input.value.trim();
      if (!text) return;
      noteSend(true); // a sender that does not report (the demo) counts as sent
      this.ui().send({ t: 'chat', text: text.slice(0, LIMITS.maxChat) });
      // Not connected: the message did not go, so it stays in the box to be sent again (an error is shown).
      if (lastSendWent()) this.input.value = '';
    });
    this.element = h('section.chat', null, h('div.panel-head', null, h('span.panel-title', null, 'Log and chat')), this.list, this.notices, form);
  }

  render(): void {
    const { log, players } = this.ui().view;
    const names = players.map((p) => p.name);
    if (log.length === this.shown.length && log.every((line, i) => line === this.shown[i])) return;
    const atBottom = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 24;
    this.list.replaceChildren(...log.map((line) => h('div.log-line', { class: isChatLine(line, names) ? 'said' : '' }, line)));
    this.shown = [...log];
    if (atBottom || this.shown.length <= 1) this.list.scrollTop = this.list.scrollHeight;
  }

  /** Shows a server error briefly under the log (it is not part of view.log). */
  notice(text: string): void {
    const line = h('div.log-line.error', { role: 'alert' }, text);
    this.notices.append(line);
    setTimeout(() => line.remove(), 8000);
  }
}
