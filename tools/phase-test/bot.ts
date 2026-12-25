// A deliberately simple computer opponent: keeps its hand, plays a land, casts whatever it can,
// attacks with everything and otherwise takes the game's suggested answer.
import { apply, defaultAnswer, legalActions, type Action, type CardLibrary, type GameState, type Seat, type Target } from '@proxytable/rules';

export interface Bot {
  /** Spells not to try again this turn (they could not be paid for or aimed). */
  tried: Set<string>;
  turn: number;
}
export const newBot = (): Bot => ({ tried: new Set(), turn: 0 });

/** One thing the bot does now, or null when the game is not waiting for it. */
export function botStep(state: GameState, lib: CardLibrary, seat: Seat, bot: Bot): GameState | null {
  if (bot.turn !== state.turn.number) {
    bot.turn = state.turn.number;
    bot.tried.clear();
  }
  const send = (action: Action): GameState | null => {
    const r = apply(state, lib, seat, action, state.v);
    return r.ok ? r.state : null;
  };

  const prompt = state.pending?.prompts.find((p) => p.seat === seat);
  if (prompt) {
    const body = prompt.body;
    if (body.k === 'attackers') {
      const attacks = body.options.flatMap((o) => (o.targets[0] ? [{ id: o.id, target: o.targets[0] as Target }] : []));
      const all = send({ t: 'answer', prompt: prompt.id, answer: { k: 'attackers', attacks } });
      if (all) return all;
    }
    if (body.k === 'pay' && body.plan === null && !body.declaring) return send({ t: 'cancel' });
  }
  const fallback = defaultAnswer(state, lib, seat);
  if (prompt) return fallback ? send(fallback) : null;
  if (state.turn.priority !== seat || state.pending !== null) return null;

  const offers = legalActions(state, lib, seat).map((h) => h.action);
  const land = offers.find((a) => a.t === 'playLand');
  if (land) return send(land);
  for (const a of offers) {
    if (a.t !== 'cast' || bot.tried.has(a.obj)) continue;
    bot.tried.add(a.obj);
    const next = send(a);
    if (next) return next;
  }
  return send({ t: 'pass' });
}
