// The rules game's turn bar: the turn and its steps, who has priority and whom the game waits for,
// the big Pass / OK button (Space), "pass until", stops, undo, the fix tool and conceding. Built
// once; a new view only changes text and what is greyed out, so a click is never lost to a redraw.
import { STEPS } from '@proxytable/rules';
import { h, setChildren, setText } from '../dom.js';
import { openSettings } from '../settingsDialog.js';
import type { Ui } from '../uiTypes.js';
import { openFixPanel } from './fixPanel.js';
import { STEP_LABEL, forYou, manaText, seatName } from './words.js';

export class RulesBar {
  readonly element = h('div.turnbar.rules-bar');
  private readonly turn = h('span.turn-num');
  private readonly who = h('span.turn-who');
  private readonly steps = h('div.r-steps');
  private readonly stepEls = STEPS.map((s) => h('span.r-step', { dataset: { step: s }, title: STEP_LABEL[s] }, STEP_LABEL[s]));
  private readonly status = h('div.r-status');
  private readonly primary: HTMLButtonElement;
  private readonly endTurn: HTMLButtonElement;
  private readonly untilChange: HTMLButtonElement;
  private readonly stopPassing: HTMLButtonElement;
  private readonly undo: HTMLButtonElement;
  private readonly fix: HTMLButtonElement;
  private readonly concede: HTMLButtonElement;
  /** Buttons a spectator cannot use. */
  private readonly playersOnly: HTMLButtonElement[] = [];

  constructor(private readonly ui: () => Ui) {
    this.steps.append(...this.stepEls);
    const rules = () => this.ui().rules!;
    this.primary = h('button.btn.accent.r-primary', { type: 'button', title: 'Space or Enter', onclick: () => void rules().primary({ el: this.primary }) }, 'Pass');
    this.endTurn = h(
      'button.btn.small',
      { type: 'button', title: 'Pass now and keep passing until this turn ends (you still stop if an opponent casts something)', onclick: () => void rules().passUntil('endOfTurn', { el: this.endTurn }) },
      'Pass to end of turn',
    );
    this.untilChange = h(
      'button.btn.small',
      { type: 'button', title: 'Pass now and keep passing until something happens that you can see', onclick: () => void rules().passUntil('change', { el: this.untilChange }) },
      'Pass until something happens',
    );
    this.stopPassing = h('button.btn.small', { type: 'button', title: 'Stop passing automatically', onclick: () => void rules().stopPassing() }, 'Stop passing');
    this.undo = h(
      'button.btn.small',
      { type: 'button', title: 'Undo your last action, if nobody has acted since. Draws, shuffles, reveals and mulligans are final.', onclick: () => void rules().undo() },
      'Undo',
    );
    this.fix = h('button.btn.small', { type: 'button', title: 'Put anything right by hand (logged for everyone)', onclick: () => void openFixPanel(rules()) }, 'Fix…');
    const tool = (label: string, title: string, onclick: () => void): HTMLButtonElement => {
      const b = h('button.btn.ghost.small', { type: 'button', title, onclick }, label);
      this.playersOnly.push(b);
      return b;
    };
    const die = (sides: number) => (): void => this.ui().send({ t: 'die', sides });
    this.concede = h('button.btn.ghost.small', {
      type: 'button',
      title: 'Leave this game (you lose)',
      onclick: () => {
        if (window.confirm('Concede this game? You lose and the others play on.')) void rules().act({ t: 'concede' });
      },
    }, 'Concede');
    const tools = h(
      'div.tools',
      null,
      this.endTurn,
      this.untilChange,
      this.stopPassing,
      tool('Stops…', 'When the game stops to let you act', () => openSettings()),
      this.undo,
      this.fix,
      this.concede,
      tool('d6', 'Roll a six-sided die', die(6)),
      tool('d20', 'Roll a twenty-sided die', die(20)),
      tool('Coin', 'Flip a coin', die(2)),
    );
    this.element.append(h('div.turn-left', null, this.turn, this.who, this.steps, this.status, this.primary), tools);
  }

  render(): void {
    const ui = this.ui();
    const rules = ui.rules;
    const view = rules?.view;
    if (!rules || !view) {
      setText(this.who, 'Starting…');
      return;
    }
    const names = rules.names;
    const me = rules.seat;
    const mine = view.turn.active === me;
    setText(this.turn, view.stage === 'mulligan' ? 'Mulligans' : 'Turn ' + view.turn.number);
    setText(this.who, mine ? 'Your turn' : seatName(names, view.turn.active) + "'s turn");
    this.who.classList.toggle('me', mine);
    this.stepEls.forEach((el, i) => el.classList.toggle('current', view.stage === 'playing' && STEPS[i] === view.turn.step));

    const parts: HTMLElement[] = [];
    if (view.result) {
      const text = view.result.draw || view.result.winners.length === 0 ? 'The game is a draw.' : view.result.winners.map((s) => seatName(names, s)).join(' and ') + ' won.';
      parts.push(h('span.r-result', null, 'Game over: ' + text));
    } else {
      const holder = view.turn.priority;
      if (holder !== null) parts.push(h('span.r-priority', { class: holder === me ? 'me' : '' }, holder === me ? 'You have priority' : seatName(names, holder) + ' has priority'));
      const offered = new Set<number>();
      for (const w of view.waiting) {
        if (!(w.seat === holder && w.what === 'has priority')) {
          parts.push(h('span.r-waiting', null, w.seat === me ? 'You: ' + forYou(w.what) : 'Waiting for ' + seatName(names, w.seat) + ': ' + w.what));
        }
        const away = ui.view.players.find((p) => p.seat === w.seat)?.connected === false;
        if (away && w.seat !== me && !rules.spectator && !offered.has(w.seat)) {
          offered.add(w.seat);
          parts.push(h('button.mini.accent', { type: 'button', title: 'They are disconnected: give their usual answer now', onclick: () => void rules.actFor(w.seat) }, 'Answer for ' + seatName(names, w.seat)));
        }
      }
    }
    const pool = me === null ? [] : (view.players[me]?.pool ?? []);
    if (pool.length > 0) parts.push(h('span.r-pool', { title: 'Your mana pool' }, 'Mana ' + manaText(pool.map((u) => u.type))));
    if (rules.spectator) parts.push(h('span.r-watch', null, 'You are watching'));
    setChildren(this.status, parts);

    const primary = rules.primaryAction();
    setText(this.primary, primary ? primary.label : 'Pass');
    this.primary.disabled = primary === null;
    this.primary.classList.toggle('ready', primary !== null);
    const stops = me === null ? null : view.players[me]?.stops;
    const passing = stops?.passUntil ?? null;
    const canPass = view.myActions.some((h) => h.action.t === 'pass');
    this.endTurn.disabled = rules.spectator || view.stage !== 'playing';
    this.untilChange.disabled = rules.spectator || view.stage !== 'playing';
    this.endTurn.hidden = passing !== null;
    this.untilChange.hidden = passing !== null;
    this.stopPassing.hidden = passing === null;
    setText(this.stopPassing, passing?.k === 'endOfTurn' ? 'Passing to end of turn: stop' : 'Passing until something happens: stop');
    this.endTurn.title = canPass ? 'Pass now and keep passing until this turn ends' : 'Keep passing until this turn ends';
    this.undo.hidden = !rules.undoable;
    this.fix.disabled = rules.spectator;
    for (const b of this.playersOnly) b.disabled = rules.spectator;
    // Once the game is over there is nothing to concede.
    this.concede.disabled = rules.spectator || view.result !== null || (view.viewer !== null && view.players[view.viewer]?.status !== 'playing');
  }
}
