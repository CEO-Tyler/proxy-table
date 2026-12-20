// Game log and chat. The input box is built once, so typing survives every state update.
import { LIMITS } from '@proxytable/shared';
import { h } from './dom.js';
import type { Ui } from './uiTypes.js';
import { compactLog } from './rules/logLines.js';
import { isChatLine } from './viewModel.js';
import { lastSendWent, noteSend } from '../net/serverBus.js';

export class ChatPanel {
  readonly element: HTMLElement;
  private readonly list = h('div.log');
  private readonly notices = h('div.notices');
  private readonly input = h('input.chat-input', { type: 'text', placeholder: 'Say something…', maxLength: LIMITS.maxChat });
  private shown: readonly string[] = [];
  /** Rules rooms: show every step and mana line (otherwise one heading per turn). */
  private everyStep = false;
  private shownSteps = false;
  private readonly stepsBox = h('input', { type: 'checkbox' });
  private readonly stepsToggle = h('label.log-steps', { title: 'Show a line for every step of every turn and every land tapped for mana' }, this.stepsBox, ' Every step');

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
    this.stepsBox.addEventListener('change', () => {
      this.everyStep = this.stepsBox.checked;
      this.render();
    });
    this.stepsToggle.hidden = true;
    this.element = h('section.chat', null, h('div.panel-head', null, h('span.panel-title', null, 'Log and chat'), this.stepsToggle), this.list, this.notices, form);
  }

  render(): void {
    const { log, players, settings } = this.ui().view;
    const names = players.map((p) => p.name);
    const rules = settings.mode === 'rules';
    this.stepsToggle.hidden = !rules;
    if (this.shownSteps === this.everyStep && log.length === this.shown.length && log.every((line, i) => line === this.shown[i])) return;
    const atBottom = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 24;
    const entries = rules ? compactLog(log, this.everyStep) : log.map((text) => ({ text, kind: 'line' as const }));
    this.list.replaceChildren(
      ...entries.map((e) =>
        e.kind === 'turn' ? h('div.log-line.log-turn', null, e.text) : h('div.log-line', { class: e.kind === 'detail' ? 'log-detail' : isChatLine(e.text, names) ? 'said' : '' }, e.text),
      ),
    );
    this.shown = [...log];
    this.shownSteps = this.everyStep;
    if (atBottom || this.shown.length <= 1) this.list.scrollTop = this.list.scrollHeight;
  }

  /** Shows a server error briefly under the log (it is not part of view.log). */
  notice(text: string): void {
    const line = h('div.log-line.error', { role: 'alert' }, text);
    this.notices.append(line);
    setTimeout(() => line.remove(), 8000);
  }
}
