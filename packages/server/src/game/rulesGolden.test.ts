// Golden replay of a rules room: a scripted three-seat game through Game (the room's state machine)
// with seeded randomness, from the lobby (card data, decks, the override file, settings) through
// mulligans and about a dozen turns of default moves, with a refusal and its "Do it anyway" fix, a
// stale version, undo, a draw fix, an away player answered for and a concession. After each step
// the record notes the message, what every seat's outbox received, and a hash of every standing
// message (state, rulesSummary, rulesReport, rulesView) per seat and for a spectator; every 60 steps
// it dumps the spectator's view in full. A change in any of it fails the file snapshot: update it
// (vitest -u) only on purpose, after reading the diff, as for game/golden.test.ts.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { SeatView } from '@proxytable/rules';
import { defaultMove, lastView, rulesCards, rulesDeck, rulesGame } from './rules/testkit.js';

const NAMES = ['Ann', 'Bob', 'Cat'];
const CHECKPOINT = 60;
const digest = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 16);
const short = (text: string): string => (text.length > 300 ? text.slice(0, 200) + '... (' + text.length + ' chars, ' + digest(text) + ')' : text);

class Driver {
  readonly game = rulesGame(20261220);
  readonly lines: string[] = [];
  readonly standing: unknown[][] = [[], [], []];
  steps = 0;

  constructor() {
    for (const n of NAMES) this.game.join(n);
  }

  view(seat: number): SeatView {
    return lastView(this.game.standing(seat))!;
  }

  msg(seat: number, m: unknown, note = ''): void {
    this.game.applyMessage(seat, m as never);
    this.record('msg ' + seat + ' ' + short(JSON.stringify(m)) + note);
  }

  record(action: string): void {
    this.steps += 1;
    this.lines.push('#' + String(this.steps).padStart(3, '0') + ' ' + action);
    const bySeats = new Map<string, number[]>();
    for (let seat = 0; seat < NAMES.length; seat++) {
      const out = this.game.takeAllMessages(seat).map((m) => short(JSON.stringify(m)));
      if (out.length) bySeats.set(out.join(' | '), [...(bySeats.get(out.join(' | ')) ?? []), seat]);
    }
    for (const [out, seats] of bySeats) this.lines.push('  out ' + seats.join(',') + ': ' + out);
    const spectator = this.game.takeSpectatorMessages();
    if (spectator.length) this.lines.push('  spectator: ' + spectator.map((m) => short(JSON.stringify(m))).join(' | '));
    const hashes = [0, 1, 2, null].map((seat) => {
      const msgs = [{ t: 'state', view: seat === null ? this.game.spectatorView() : this.game.viewFor(seat) }, ...this.game.standing(seat)];
      return msgs.map((m) => m.t.replace('rules', '').slice(0, 4) + ':' + digest(JSON.stringify(m))).join(',');
    });
    this.lines.push('  standing ' + hashes.join(' / '));
    if (this.steps % CHECKPOINT === 0) {
      const spectator = lastView(this.game.standing(null));
      if (spectator) this.lines.push('  spectator view ' + JSON.stringify(spectator));
    }
  }

  /**
   * The move of the seat the game waits on, as a simple client would make it: attack with
   * everything it may, play a land, cast the first spell it is offered, else the default.
   */
  next(): number {
    const seat = this.view(0).waiting[0]?.seat ?? 0;
    const view = this.view(seat);
    const p = view.myPrompt;
    const offered = (t: string) => view.myActions.find((h) => h.action.t === t)?.action;
    const move =
      p?.body.k === 'attackers'
        ? { t: 'answer', prompt: p.id, answer: { k: 'attackers', attacks: p.body.options.flatMap((o) => (o.targets[0] ? [{ id: o.id, target: o.targets[0] }] : [])) } }
        : (!p && (offered('playLand') ?? offered('cast'))) || defaultMove(view);
    this.msg(seat, { t: 'rules', action: move, v: view.v });
    return seat;
  }
}

function script(d: Driver): void {
  // ---- lobby
  d.msg(0, { t: 'start' });
  d.msg(1, { t: 'settings', absentSeconds: 30, turnTimerSeconds: 0 });
  d.msg(2, { t: 'settings', absentSeconds: -1 });
  for (let s = 0; s < 3; s++) d.msg(s, { t: 'rulesCards', cards: rulesCards('S' + s), reset: true });
  d.msg(1, { t: 'rulesCards', cards: [{ name: '' }] });
  d.msg(0, rulesDeck('S1'));
  for (let s = 0; s < 3; s++) d.msg(s, rulesDeck('S' + s));
  d.msg(1, { t: 'rulesOverrides', file: { version: 1 } });
  d.msg(0, { t: 'rulesOverrides', file: { version: 1, cards: { S0U000: { lines: { '1': { manual: true } } } }, keywords: { Gloomstep: 'Flying' } } });
  d.msg(0, { t: 'rulesOverrides', file: { version: 3 } });
  d.msg(0, { t: 'rules', action: { t: 'pass' }, v: 0 });
  d.msg(0, { t: 'undo' });
  d.msg(0, { t: 'start' });
  d.msg(1, { t: 'start' });
  d.msg(1, { t: 'draw', n: 1 });

  // ---- mulligans: the first to decide takes one; everyone else keeps
  const first = d.view(0).waiting[0]!.seat;
  const prompt = d.view(first).myPrompt!;
  d.msg(first, { t: 'rules', action: { t: 'answer', prompt: prompt.id, answer: { k: 'mulligan', keep: false } }, v: d.view(first).v });
  while (d.view(0).stage === 'mulligan') d.next();

  // ---- the first main phase: a refusal and its fix, a stale v, undo
  while (!(d.view(0).turn.step === 'main1' && d.view(0).turn.priority === d.view(0).turn.active)) d.next();
  const active = d.view(0).turn.active;
  const other = (active + 1) % 3;
  const land = (seat: number) => d.view(seat).hand.find((o) => o.def?.name.includes('L'));
  const theirs = land(other);
  if (theirs) {
    d.msg(other, { t: 'rules', action: { t: 'playLand', obj: theirs.id, face: 'front' }, v: d.view(other).v });
    d.msg(other, { t: 'rules', action: { t: 'fix', op: { op: 'move', obj: theirs.id, to: 'battlefield', pos: 'top', controller: null, tapped: false } }, v: d.view(other).v });
  }
  d.msg(active, { t: 'rules', action: { t: 'pass' }, v: d.view(active).v - 1 });
  const mine = land(active);
  if (mine) {
    d.msg(active, { t: 'rules', action: { t: 'playLand', obj: mine.id, face: 'front' }, v: d.view(active).v });
    d.msg(other, { t: 'undo' });
    d.msg(active, { t: 'undo' });
    d.msg(active, { t: 'undo' });
    d.msg(active, { t: 'rules', action: { t: 'playLand', obj: mine.id, face: 'front' }, v: d.view(active).v });
  }
  d.msg(active, { t: 'rules', action: { t: 'fix', op: { op: 'draw', seat: active, n: 1 } }, v: d.view(active).v });
  d.msg(active, { t: 'undo' });

  // ---- turns of default moves; an away player answered for; a concession
  while (d.view(0).turn.number < 6) d.next();
  const away = d.view(0).waiting[0]!.seat;
  d.game.disconnect(away);
  d.record('disconnect ' + away);
  d.msg((away + 1) % 3, { t: 'rulesActFor', seat: away });
  d.game.join(NAMES[away]!, 'key-' + (away + 1));
  d.record('reconnect ' + away);
  while (d.view(0).turn.number < 9) d.next();
  d.record('leave 2 => ' + d.game.leaveForGood(2));
  while (d.view(0).turn.number < 12 && d.view(0).stage !== 'over') d.next();
  d.msg(0, { t: 'chat', text: 'good game' });
}

describe('rules golden replay', () => {
  it('replays the scripted rules room exactly as recorded', async () => {
    const d = new Driver();
    script(d);
    expect(d.steps).toBeGreaterThanOrEqual(150);
    await expect(d.lines.join('\n') + '\n').toMatchFileSnapshot('./__snapshots__/rulesGolden.txt');
  });
});
