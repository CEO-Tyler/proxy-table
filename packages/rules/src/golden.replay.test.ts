// Golden replay: one seeded four-player game of 300 actions, played by the random table of
// testing/player.ts with fixes mixed in. After each action the readable record notes the action,
// whether it was accepted, the public log lines, how many events each seat was sent and a hash
// of every seat's view (and a spectator's); every 50 actions it writes out the whole table as
// each seat sees it. Any change to any of it fails the file snapshot. When a change is meant,
// read the diff, then update with: npx vitest run packages/rules/src/golden.replay.test.ts -u
import { describe, expect, it } from 'vitest';
import { canonicalJson, hashState, hashString } from './clone.js';
import type { ObjectView, SeatView, StackItemView } from './contracts.js';
import { apply } from './engine.js';
import type { GameEvent } from './events.js';
import { describe as logLine } from './log.js';
import type { Seat } from './state.js';
import { Dice, MEDDLING, randomMove } from './testing/player.js';
import { newTable, stockDecks } from './testing/table.js';
import { viewFor } from './view.js';

const SEED = 20261220;
const ACTIONS = 300;
const CHECKPOINT = 50;
const NAMES = ['Ash', 'Bog', 'Dawn', 'Elm'];
const VIEWERS: (Seat | null)[] = [0, 1, 2, 3, null];

const short = (value: unknown, max = 160): string => {
  const text = JSON.stringify(value);
  return text.length > max ? text.slice(0, max - 20) + '... (' + text.length + ' chars)' : text;
};

function card(o: ObjectView): string {
  if (!o.def || !o.rules) return '(face down)';
  const r = o.rules;
  const marks = [
    r.pt ? r.pt.join('/') : '', o.tapped ? 'tapped' : '', r.sick ? 'sick' : '', r.damage > 0 ? r.damage + ' damage' : '',
    r.attacking ? 'attacking ' + ('player' in r.attacking ? NAMES[r.attacking.player] : 'a planeswalker') : '', r.blocking.length > 0 ? 'blocking' : '',
    ...Object.entries(o.counters).map(([k, n]) => n + ' ' + k), ...r.keywords,
    o.controller !== o.owner ? 'owned by ' + NAMES[o.owner] : '',
  ].filter((m) => m !== '');
  return o.def.name + (marks.length > 0 ? ' [' + marks.join(', ') + ']' : '');
}
const stackItem = (s: StackItemView): string => NAMES[s.controller] + ': ' + (s.source?.name ?? s.kind) + (s.text ? ' "' + s.text.slice(0, 60) + '"' : '');
const list = (items: string[]): string => (items.length > 0 ? items.join('; ') : '-');

/** The whole table as one viewer sees it. */
function table(view: SeatView): string[] {
  const out: string[] = [];
  const t = view.turn;
  out.push('  turn ' + t.number + ' (' + NAMES[t.active] + '), ' + t.step + ', priority ' + (t.priority === null ? 'nobody' : NAMES[t.priority])
    + '; waiting on ' + list(view.waiting.map((w) => NAMES[w.seat] + ' ' + w.what)));
  out.push('  stack (top first): ' + list(view.stack.map(stackItem)));
  for (const p of view.players) {
    out.push('  ' + NAMES[p.seat] + ': ' + p.status + ', life ' + p.life + ', hand ' + p.handCount + ', library ' + p.libraryCount
      + ', pool ' + list(p.pool.map((m) => m.type)) + ', commander damage ' + short(p.commanderDamage, 80));
    out.push('    battlefield: ' + list(view.battlefield.filter((o) => o.controller === p.seat).map(card)));
    out.push('    graveyard: ' + list((view.graveyards[p.seat] ?? []).map(card)));
    out.push('    command: ' + list(view.command.filter((o) => o.owner === p.seat).map(card)) + '; exile: ' + list(view.exile.filter((o) => o.owner === p.seat).map(card)));
  }
  out.push('  my hand: ' + list(view.hand.map(card)) + '; shown to me: ' + list(view.revealed.map(card)));
  out.push('  my prompt: ' + (view.myPrompt ? view.myPrompt.title + ' ' + short(view.myPrompt.body, 200) : '-'));
  out.push('  my actions: ' + list(view.myActions.map((h) => h.label)));
  return out;
}

describe('golden replay', () => {
  it('a seeded game of ' + ACTIONS + ' actions is recorded exactly as before', async () => {
    const t = newTable(stockDecks(4), SEED);
    const dice = new Dice(SEED, 7);
    const lines: string[] = [];
    let accepted = 0;
    for (let n = 1; n <= ACTIONS; n++) {
      const move = randomMove(t, dice, MEDDLING);
      if (move === null) {
        lines.push('the game is over');
        break;
      }
      const r = apply(t.state, t.lib, move.seat, move.action, t.state.v);
      lines.push('#' + String(n).padStart(3, '0') + ' ' + NAMES[move.seat] + ' ' + short(move.action) + (r.ok ? (r.final ? ' -> ok, final' : ' -> ok') : ' -> refused: ' + r.reason));
      if (!r.ok) continue;
      t.state = r.state;
      accepted += 1;
      for (const ev of r.events) {
        const line = ev.vis === 'public' ? logLine(t.state, t.lib, ev, NAMES) : null;
        if (line !== null) lines.push('     | ' + line);
      }
      const sent = (v: Seat | null): GameEvent[] => r.events.filter((ev) => ev.vis === 'public' || (v !== null && ev.vis.includes(v)));
      lines.push('     events ' + VIEWERS.map((v) => sent(v).length).join('/') + ', seq ' + t.state.eventSeq
        + '; views ' + VIEWERS.map((v) => hashString(canonicalJson(viewFor(t.state, t.lib, v)))).join(' '));
      if (accepted % CHECKPOINT === 0) {
        lines.push('', '==== after ' + accepted + ' accepted actions: state ' + hashState(t.state) + ' ====');
        for (const v of VIEWERS) lines.push(v === null ? 'a spectator sees' : NAMES[v] + ' sees', ...table(viewFor(t.state, t.lib, v)));
        lines.push('');
      }
    }
    lines.push('', 'final state ' + hashState(t.state) + ', v ' + t.state.v + ', turn ' + t.state.turn.number);
    await expect(lines.join('\n') + '\n').toMatchFileSnapshot('./__snapshots__/golden.txt');
  });
});
