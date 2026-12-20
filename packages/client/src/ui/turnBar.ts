// The turn bar: whose turn it is, the phase track, next phase and pass turn, plus table tools
// (dice, coin, tokens, undo). Built once; a state update only changes text and what is greyed out,
// so a click is never lost to a redraw. Handlers read the view of the moment they are clicked.
import { PHASES, type PlayerView } from '@proxytable/shared';
import { h, setChildren, setText } from './dom.js';
import type { Ui } from './uiTypes.js';
import { nextPhase, PHASE_LABEL, playerName } from './viewModel.js';

function mayPass(view: PlayerView): boolean {
  const turn = view.turn;
  if (!turn) return false;
  return turn.activeSeat === view.seat || view.players.find((p) => p.seat === turn.activeSeat)?.connected === false;
}

export class TurnBar {
  readonly element = h('div.turnbar');
  private readonly left = h('div.turn-left');
  private readonly number = h('span.turn-num');
  private readonly who = h('span.turn-who');
  private readonly start: HTMLButtonElement;
  private readonly track = h('div.phases');
  private readonly phases: HTMLButtonElement[];
  private readonly next: HTMLButtonElement;
  private readonly pass: HTMLButtonElement;
  private readonly token: HTMLButtonElement;

  constructor(private readonly ui: () => Ui) {
    this.start = h(
      'button.btn.accent',
      { type: 'button', title: 'Start once every player has chosen a deck', onclick: () => this.ui().send({ t: 'start' }) },
      'Start game',
    );
    this.phases = PHASES.map((phase) =>
      h('button.phase', { type: 'button', onclick: () => this.ui().send({ t: 'phase', phase }) }, PHASE_LABEL[phase]),
    );
    this.track.append(...this.phases);
    this.next = h(
      'button.btn',
      {
        type: 'button',
        title: 'Next phase',
        onclick: () => {
          const turn = this.ui().view.turn;
          const phase = turn ? nextPhase(turn.phase) : null;
          if (phase) this.ui().send({ t: 'phase', phase });
        },
      },
      'Next ▸',
    );
    this.pass = h('button.btn.accent', { type: 'button', onclick: () => this.passTurn() }, 'Pass turn');

    const tool = (label: string, title: string, onclick: () => void): HTMLButtonElement =>
      h('button.btn.ghost', { type: 'button', title, onclick }, label);
    const die = (sides: number) => (): void => this.ui().send({ t: 'die', sides });
    this.token = tool('Token…', 'Create a token', () => this.ui().openTokenPicker());
    const tools = h(
      'div.tools',
      null,
      tool('d6', 'Roll a six-sided die', die(6)),
      tool('d20', 'Roll a twenty-sided die', die(20)),
      tool('Coin', 'Flip a coin (heads or tails)', die(2)),
      this.token,
      tool('Undo', 'Undo your last action, if nobody has acted since. Draws, looks, mills, reveals, shuffles and mulligans are final.', () => this.ui().send({ t: 'undo' })),
    );
    this.element.append(this.left, tools);
  }

  render(): void {
    const { view } = this.ui();
    const turn = view.turn;
    this.token.disabled = !view.started;
    if (turn === null) {
      setText(this.who, view.started ? 'Starting…' : 'Waiting to start');
      this.who.classList.remove('me');
      setChildren(this.left, [this.who, this.start]);
      return;
    }

    const mine = turn.activeSeat === view.seat;
    setText(this.number, `Turn ${turn.number}`);
    setText(this.who, mine ? 'Your turn' : `${playerName(view, turn.activeSeat)}'s turn`);
    this.who.classList.toggle('me', mine);
    PHASES.forEach((phase, i) => {
      const button = this.phases[i]!;
      button.classList.toggle('current', phase === turn.phase);
      button.disabled = !mine;
      button.title = mine ? `Go to ${PHASE_LABEL[phase]}` : 'Only the active player changes the phase';
    });
    this.next.disabled = !mine || nextPhase(turn.phase) === null;
    const can = mayPass(view);
    this.pass.disabled = !can;
    this.pass.title = mine
      ? 'End your turn'
      : can
        ? `${playerName(view, turn.activeSeat)} is disconnected: pass for them`
        : 'Only the active player can pass';
    setChildren(this.left, [this.number, this.who, this.track, this.next, this.pass]);
  }

  private passTurn(): void {
    const { view } = this.ui();
    if (!view.turn || !mayPass(view)) return;
    const name = playerName(view, view.turn.activeSeat);
    if (view.turn.activeSeat !== view.seat && !window.confirm(`Pass the turn for ${name}?`)) return;
    this.ui().send({ t: 'passTurn' });
  }
}
