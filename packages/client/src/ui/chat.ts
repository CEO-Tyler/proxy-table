// Game log and chat. The input box is built once, so typing survives every state update.
import { LIMITS } from '@proxytable/shared';
import { h } from './dom.js';
import type { Ui } from './uiTypes.js';
import { compactLog } from './rules/logLines.js';
import { isChatLine } from './viewModel.js';
import { lastSendWent, noteSend } from '../net/serverBus.js';
import { added, announce, emotePicker, logContent, matchLine } from '../store/match.js';

/** One row of the manual table's log: a line (shown once with a count when repeated) or a turn divider. */
export type LogEntry = { kind: 'line'; text: string; count: number } | { kind: 'turn'; text: string };

const TURN_PASSED = /^.+ passes the turn(?:\.| for .+, who is disconnected\.) Turn (\d+): (.+)$/;
const GAME_STARTS = /^The game starts\. (.+) goes first\.$/;

/**
 * The manual table's log as shown: the same line said again and again in a row is shown once with
 * a count ("Dan taps Island ×3"), and a divider names each new turn and whose it is.
 */
export function groupLog(lines: readonly string[]): LogEntry[] {
  const out: LogEntry[] = [];
  for (const text of lines) {
    const last = out.at(-1);
    if (last?.kind === 'line' && last.text === text) {
      last.count += 1;
      continue;
    }
    out.push({ kind: 'line', text, count: 1 });
    const passed = TURN_PASSED.exec(text);
    const started = GAME_STARTS.exec(text);
    if (passed) out.push({ kind: 'turn', text: `Turn ${passed[1]} · ${passed[2]}` });
    else if (started) out.push({ kind: 'turn', text: `Turn 1 · ${started[1]}` });
  }
  return out;
}

/** The text a log entry shows. */
export function logText(entry: LogEntry): string {
  return entry.kind === 'line' && entry.count > 1 ? `${entry.text} ×${entry.count}` : entry.text;
}

export class ChatPanel {
  readonly element: HTMLElement;
  private readonly list = h('div.log');
  private readonly notices = h('div.notices');
  private readonly input = h('input.chat-input', { type: 'text', placeholder: 'Say something…', maxLength: LIMITS.maxChat });
  private shown: readonly string[] = [];
  /** Rules rooms: show every step and mana line (otherwise one heading per turn). */
  private everyStep = false;
  private shownSteps = false;
  /** False until the first log arrives, so joining a game does not replay its emotes. */
  private heard = false;
  /** Lets go of what listens beyond the panel. */
  readonly destroy: () => void;
  private readonly stepsBox = h('input', { type: 'checkbox' });
  private readonly stepsToggle = h('label.log-steps', { title: 'Show a line for every step of every turn and every land tapped for mana' }, this.stepsBox, ' Every step');

  constructor(private readonly ui: () => Ui) {
    const picker = emotePicker((text) => this.ui().send({ t: 'chat', text }));
    this.destroy = picker.dispose;
    const form = h('form.chat-form', null, this.input, picker, h('button.btn.small', { type: 'submit' }, 'Send'));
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
    this.element = h('section.chat', null, h('div.panel-head', null, h('span.panel-title', null, 'Table log'), this.stepsToggle), this.list, this.notices, form);
  }

  render(): void {
    const { log, players, settings } = this.ui().view;
    const names = players.map((p) => p.name);
    const rules = settings.mode === 'rules';
    this.stepsToggle.hidden = !rules;
    this.list.classList.toggle('manual', !rules);
    if (this.shownSteps === this.everyStep && log.length === this.shown.length && log.every((line, i) => line === this.shown[i])) return;
    if (this.heard) {
      for (const line of added(this.shown, log)) {
        const code = isChatLine(line, names) ? matchLine(line) : null;
        if (code) announce(code);
      }
    }
    this.heard = true;
    const said = (text: string): HTMLElement | string => {
      const code = isChatLine(text, names) ? matchLine(text) : null;
      return code ? logContent(code) : text;
    };
    const atBottom = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 24;
    if (rules) {
      const entries = compactLog(log, this.everyStep);
      this.list.replaceChildren(
        ...entries.map((e) =>
          e.kind === 'turn' ? h('div.log-line.log-turn', null, e.text) : h('div.log-line', { class: e.kind === 'detail' ? 'log-detail' : isChatLine(e.text, names) ? 'said' : '' }, said(e.text)),
        ),
      );
    } else {
      this.list.replaceChildren(
        ...groupLog(log).map((e) =>
          e.kind === 'turn'
            ? h('div.log-line.log-turn', { role: 'separator' }, e.text)
            : h('div.log-line', { class: isChatLine(e.text, names) ? 'said' : '', title: e.count > 1 ? `${e.count} times in a row` : '' }, matchLine(e.text) ? said(e.text) : logText(e)),
        ),
      );
    }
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
