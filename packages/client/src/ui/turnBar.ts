// The turn bar: whose turn it is, the phase track, next phase and pass turn, plus table tools
// (dice, coin, tokens, undo).
import { PHASES } from '@proxytable/shared';
import { h } from './dom.js';
import type { Ui } from './uiTypes.js';
import { nextPhase, PHASE_LABEL, playerName } from './viewModel.js';

export function renderTurnBar(ui: Ui, el: HTMLElement): void {
  const { view } = ui;
  const turn = view.turn;
  const left: HTMLElement[] = [];

  if (turn === null) {
    left.push(h('span.turn-who', null, view.started ? 'Starting…' : 'Waiting to start'));
    left.push(
      h('button.btn.accent', { type: 'button', title: 'Start once every player has chosen a deck', onclick: () => ui.send({ t: 'start' }) }, 'Start game'),
    );
  } else {
    const active = view.players.find((p) => p.seat === turn.activeSeat);
    const mine = turn.activeSeat === view.seat;
    const canPass = mine || active?.connected === false;
    left.push(
      h('span.turn-num', null, `Turn ${turn.number}`),
      h('span.turn-who', { class: mine ? 'me' : '' }, mine ? 'Your turn' : `${playerName(view, turn.activeSeat)}'s turn`),
    );
    const track = h('div.phases');
    for (const phase of PHASES) {
      track.append(
        h(
          'button.phase',
          {
            type: 'button',
            class: phase === turn.phase ? 'current' : '',
            disabled: !mine,
            title: mine ? `Go to ${PHASE_LABEL[phase]}` : 'Only the active player changes the phase',
            onclick: () => ui.send({ t: 'phase', phase }),
          },
          PHASE_LABEL[phase],
        ),
      );
    }
    left.push(track);
    const next = nextPhase(turn.phase);
    left.push(
      h(
        'button.btn',
        { type: 'button', disabled: !mine || next === null, title: 'Next phase', onclick: () => next && ui.send({ t: 'phase', phase: next }) },
        'Next ▸',
      ),
      h(
        'button.btn.accent',
        {
          type: 'button',
          disabled: !canPass,
          title: mine ? 'End your turn' : canPass ? `${active?.name ?? 'The active player'} is disconnected: pass for them` : 'Only the active player can pass',
          onclick: () => {
            if (!mine && !window.confirm(`Pass the turn for ${active?.name ?? 'the active player'}?`)) return;
            ui.send({ t: 'passTurn' });
          },
        },
        'Pass turn',
      ),
    );
  }

  const tools = h(
    'div.tools',
    null,
    h('button.btn.ghost', { type: 'button', title: 'Roll a six-sided die', onclick: () => ui.send({ t: 'die', sides: 6 }) }, 'd6'),
    h('button.btn.ghost', { type: 'button', title: 'Roll a twenty-sided die', onclick: () => ui.send({ t: 'die', sides: 20 }) }, 'd20'),
    h('button.btn.ghost', { type: 'button', title: 'Flip a coin (1 or 2)', onclick: () => ui.send({ t: 'die', sides: 2 }) }, 'Coin'),
    h('button.btn.ghost', { type: 'button', title: 'Create a token', disabled: !view.started, onclick: () => ui.openTokenPicker() }, 'Token…'),
    h('button.btn.ghost', { type: 'button', title: 'Undo your last action (only before anyone else acts)', onclick: () => ui.send({ t: 'undo' }) }, 'Undo'),
  );
  el.replaceChildren(h('div.turn-left', null, ...left), tools);
}
