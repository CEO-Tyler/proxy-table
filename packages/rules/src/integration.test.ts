// Points settled when the modules first ran together (contracts.ts, "Decisions made at
// integration"), each checked against the real modules.
import { describe, expect, it } from 'vitest';
import { chars, controlledBy, controllerOf } from './characteristics.js';
import { emit } from './events.js';
import type { EventOf } from './events.js';
import { tapForMana } from './ir.js';
import type { ContinuousEffect, Seat } from './state.js';
import { makeCombat, makeMoveRequest, stamp } from './state.js';
import { driver, everyoneStopsEverywhere } from './testing/harness.js';
import type { Scenario } from './testing/scenario.js';
import { artifact, basic, creature, expectInvariants, placed, scenario, token, tokenDefOf } from './testing/scenario.js';
import * as triggers from './triggers.js';
import * as turn from './turn.js';
import { viewFor } from './view.js';
import * as zones from './zones.js';

const rock = artifact('Humming Stone', '{2}', { abilities: [tapForMana('C')] });
const ox = creature('Plough Ox', '{2}{G}', 2, 4);
const cub = creature('Den Cub', '{G}', 1, 1);

function steal(sc: Scenario, name: string, to: Seat, duration: ContinuousEffect['duration'] = 'permanent'): void {
  sc.state.effects.push({
    id: 'steal-' + name, layer: '2', timestamp: stamp(sc.state), source: null, controller: to, affected: { locked: [sc.id(name)] },
    modify: { k: 'control', to }, cda: false, duration, createdTurn: sc.state.turn.number, origin: 'resolved',
  });
}

describe('who controls a permanent is read after layer 2 (CR 108.4, 613.1b)', () => {
  it('a borrowed mana rock taps for its new controller, not its old one, and the views say whose it is', () => {
    const sc = scenario({ players: 2, battlefield: [[rock], []] });
    steal(sc, 'Humming Stone', 1);
    const id = sc.id('Humming Stone');
    expect(sc.find('Humming Stone').controller).toBe(0);
    expect(controllerOf(sc.state, sc.lib, sc.find('Humming Stone'))).toBe(1);
    expect(controlledBy(sc.state, sc.lib, 1).map((o) => o.id)).toStrictEqual([id]);
    expect(controlledBy(sc.state, sc.lib, 0)).toStrictEqual([]);
    expect(viewFor(sc.state, sc.lib, 0).battlefield.find((o) => o.id === id)?.controller).toBe(1);
    const d = driver(sc);
    expect(d.refuse(0, { t: 'manaAbility', obj: id, ability: 0, choice: null })).toBe('You do not control that.');
    sc.state.turn.priority = 1;
    d.act(1, { t: 'manaAbility', obj: id, ability: 0, choice: null });
    expect(sc.state.players[1]?.pool.map((m) => m.type)).toStrictEqual(['C']);
  });

  it('the untap step untaps what the active player controls now (CR 502.3)', () => {
    const sc = scenario({ players: 2, battlefield: [[placed(rock, { tapped: true }), placed(ox, { tapped: true })], []], libraries: [[cub, cub, cub], [cub, cub, cub]], turn: { active: 1, step: 'end', priority: 1 } });
    steal(sc, 'Humming Stone', 1);
    const d = driver(sc);
    d.run((s) => s.turn.active === 0 && s.turn.step === 'main1', 50);
    // Seat 0's own untap step: the ox untaps, the stone seat 1 controls does not.
    expect(sc.find('Plough Ox').status.tapped).toBe(false);
    expect(sc.find('Humming Stone').status.tapped).toBe(true);
  });

  it('when a control effect ends the permanent leaves combat and is summoning sick again (CR 506.4, 302.6)', () => {
    const sc = scenario({ players: 2, battlefield: [[], [ox]], turn: { step: 'declareAttackers' } });
    steal(sc, 'Plough Ox', 0, 'untilEOT');
    const id = sc.id('Plough Ox');
    sc.state.turn.combat = { ...makeCombat(), attackers: [{ id, target: { player: 1 }, defender: 1, blocked: false, blockedBy: [] }] };
    sc.find('Plough Ox').controlSinceTurn = 0;
    turn.expire(sc.state, (dur) => dur === 'untilEOT');
    expect(sc.state.turn.combat?.attackers).toStrictEqual([]);
    expect(sc.find('Plough Ox').controlSinceTurn).toBe(sc.state.turn.number);
    expect(chars(sc.state, sc.lib, id).controller).toBe(1);
    expectInvariants(sc.state, sc.lib);
  });
});

describe('zone events of one simultaneous move share a batch number', () => {
  it('moveObjects gives one batch; separate moves give different ones', () => {
    const sc = scenario({ players: 2, battlefield: [[ox, cub, rock], []] });
    const zoneEvents = (): EventOf<'zone'>[] => sc.state.events.map((ev) => ev.e).filter((e): e is EventOf<'zone'> => e.k === 'zone');
    zones.moveObjects(sc.state, sc.lib, [makeMoveRequest(sc.id('Plough Ox'), 'graveyard', 'destroy'), makeMoveRequest(sc.id('Den Cub'), 'graveyard', 'destroy')]);
    zones.moveObject(sc.state, sc.lib, makeMoveRequest(sc.id('Humming Stone'), 'graveyard', 'destroy'));
    const [a, b, c] = zoneEvents();
    expect(a?.batch).toBe(b?.batch);
    expect(c?.batch).not.toBe(a?.batch);
  });
});

describe('tokens and the objects of players who left cease to exist wherever they go (CR 111.7, 800.4a)', () => {
  it('a token leaving the battlefield for any zone is gone, with a zone event that has no new object', () => {
    for (const to of ['graveyard', 'hand', 'library', 'exile', 'command', 'stack'] as const) {
      const sc = scenario({ players: 2 });
      const [id] = zones.createToken(sc.state, sc.lib, tokenDefOf(token('Sprite', 1, 1)), 0, { n: 1, tapped: false, attacking: null });
      const r = zones.moveObject(sc.state, sc.lib, makeMoveRequest(id!, to, 'effect'));
      expect(r, to).toMatchObject({ k: 'moved', obj: null });
      expect(Object.values(sc.state.objects).filter((o) => o.kind === 'token'), to).toStrictEqual([]);
      expectInvariants(sc.state, sc.lib);
    }
  });

  it('an attacking token that is destroyed is out of combat before it is deleted', () => {
    const sc = scenario({ players: 2, turn: { step: 'declareBlockers' } });
    const [id] = zones.createToken(sc.state, sc.lib, tokenDefOf(token('Sprite', 1, 1)), 0, { n: 1, tapped: false, attacking: null });
    sc.state.turn.combat = { ...makeCombat(), attackers: [{ id: id!, target: { player: 1 }, defender: 1, blocked: false, blockedBy: [] }] };
    zones.moveObject(sc.state, sc.lib, makeMoveRequest(id!, 'graveyard', 'destroy'));
    expect(sc.state.turn.combat?.attackers).toStrictEqual([]);
    expectInvariants(sc.state, sc.lib);
  });

  it("a card owned by a player who left is deleted when it moves, from any zone", () => {
    const sc = scenario({ players: 3, battlefield: [[], [placed(ox, { controller: 0 })], []], graveyards: [[], [cub], []] });
    sc.state.players[1]!.status = 'left';
    sc.state.players[1]!.lossReason = 'conceded';
    for (const name of ['Plough Ox', 'Den Cub']) {
      expect(zones.moveObject(sc.state, sc.lib, makeMoveRequest(sc.id(name), 'exile', 'left'))).toMatchObject({ obj: null });
    }
    expect(Object.values(sc.state.objects).filter((o) => o.owner === 1)).toStrictEqual([]);
  });
});

describe('delayed triggers and the event history (CR 603.7a)', () => {
  it('a delayed trigger does not see an event from before it was made', () => {
    const sc = scenario({ players: 2 });
    emit(sc.state, 'public', { k: 'step', step: 'end', turn: sc.state.turn.number, active: 0 });
    sc.state.delayed.push({
      id: 'd1', created: sc.state.eventSeq, controller: 0, source: null, bindings: {}, duration: 'permanent', confidence: 'none', effect: { steps: [] },
      when: { ev: 'step', step: 'end' }, once: true, text: 'At the beginning of the next end step, something.',
    });
    expect(triggers.collect(sc.state, sc.lib)).toBe(0);
    emit(sc.state, 'public', { k: 'step', step: 'end', turn: sc.state.turn.number + 1, active: 1 });
    expect(triggers.collect(sc.state, sc.lib)).toBe(1);
  });
});

describe('characteristic-defining effects apply first in their layer (CR 613.3)', () => {
  it('a later-stamped CDA still loses to an ordinary set effect in 7b; colour CDAs go before colour changes', () => {
    const sc = scenario({ players: 2, battlefield: [[cub], []] });
    const id = sc.id('Den Cub');
    const base = { source: null, controller: 0 as Seat, affected: { locked: [id] }, duration: 'permanent' as const, createdTurn: 1, origin: 'resolved' as const };
    sc.state.effects.push(
      { ...base, id: 'set', layer: '7b', timestamp: 1, cda: false, modify: { k: 'setPT', power: 5, toughness: 5 } },
      { ...base, id: 'cda', layer: '7b', timestamp: 9, cda: true, modify: { k: 'setPT', power: 0, toughness: 0 } },
      { ...base, id: 'paint', layer: '5', timestamp: 2, cda: false, modify: { k: 'setColors', colors: ['U'] } },
      { ...base, id: 'born', layer: '5', timestamp: 8, cda: true, modify: { k: 'setColors', colors: ['R'] } },
    );
    const d = chars(sc.state, sc.lib, id);
    expect([d.power, d.toughness]).toStrictEqual([5, 5]);
    expect(d.colors).toStrictEqual(['U']);
  });
});

describe('a seat with its own spell on top is not passed for (CR 117.3c)', () => {
  it('the caster keeps priority after casting, even with no stops set; one pass each then resolves it', () => {
    const sc = scenario({ players: 3, hands: [[cub], [], []], battlefield: [[basic('Forest')], [], []] });
    const d = driver(sc);
    d.act(0, { t: 'cast', obj: sc.id('Den Cub'), face: 'front' });
    d.answerDefault(0);
    expect(sc.state.zones.stack).toHaveLength(1);
    expect(sc.state.turn.priority).toBe(0);
    everyoneStopsEverywhere(sc.state);
    const events = d.passAll((s) => s.zones.stack.length === 0);
    expect(sc.find('Den Cub').zone).toBe('battlefield');
    expect(events.filter((e) => e.e.k === 'pass')).toHaveLength(3);
  });
});
