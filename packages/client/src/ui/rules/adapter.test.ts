// The view adapter: what the manual table's renderers get from an engine view.
import { describe, expect, it } from 'vitest';
import type { CardIndex } from '../../data/cardIndex.js';
import { obj, objRules, roomOf, rulesPlayer, seatView } from '../../testing/rulesKit.js';
import { adaptView, cardOf, deckRefs, withAttachmentsAfterHosts, withEngineCards } from './adapter.js';

const room = roomOf('Ann', 'Bob');

describe('cards the player\'s database does not have', () => {
  it('are drawn from what the engine reads, so a token made from card text is not "missing"', () => {
    const spirit = obj('t1', 'Dawn Spirit', {
      kind: 'token',
      rules: objRules('Dawn Spirit', { token: true, types: ['creature'], subtypes: ['spirit'], colors: ['W'], pt: [1, 1], basePt: [1, 1], abilities: [{ i: 0, text: 'Flying', conf: 'understood', usable: false }] }),
    });
    const base = { findCard: (ref: { name: string }) => (ref.name === 'Plains' ? ({ name: 'Plains' } as never) : undefined), byName: new Map() } as unknown as CardIndex;
    const index = withEngineCards(base, () => seatView({ battlefield: [spirit] }));
    expect(index.findCard({ name: 'Plains', set: '', num: '' })).toEqual({ name: 'Plains' });
    expect(index.findCard({ name: 'Dawn Spirit', set: '', num: '' })).toMatchObject({ name: 'Dawn Spirit', typeLine: 'Token Creature — Spirit', mainType: 'Creature', pt: '1/1', text: 'Flying', colors: ['W'], isToken: true });
    expect(index.findCard({ name: 'Nowhere Card', set: '', num: '' })).toBeUndefined();
    expect(index.byName).toBe(base.byName);
  });
});

describe('cardOf', () => {
  it.each([
    ['a known card', obj('o1', 'Dawn Recruit'), { iid: 'o1', ref: { name: 'Dawn Recruit', set: '', num: '' }, faceDown: false, tapped: false, token: false, commander: false }],
    ['a tapped card', obj('o2', 'Plains', { tapped: true }), { tapped: true }],
    ['a face-down card', obj('o3', 'Dawn Recruit', { faceDown: true }), { faceDown: true }],
    ['a card the viewer may not know', obj('o4', null), { ref: null, faceDown: true }],
    ['a token', obj('o5', 'Spirit', { kind: 'token' }), { token: true }],
    ['counters', obj('o6', 'Amber Idol', { counters: { charge: 2 } }), { counters: { charge: 2 } }],
    ['a commander', obj('o7', 'Captain Ilsa Vane', { rules: { commander: true } as never }), { commander: true }],
  ])('%s', (_what, o, expected) => {
    expect(cardOf(o)).toMatchObject(expected);
  });

  it('shows the commander tax as a counter in the command zone', () => {
    expect(cardOf(obj('c1', 'Captain Ilsa Vane', { zone: 'command', card: '0/captain ilsa vane' }), { tax: new Map([['0/captain ilsa vane', 4]]) }).counters).toEqual({ tax: 4 });
  });

  it('uses the printing of the viewer\'s own deck, and the name alone for others', () => {
    const refs = deckRefs(0, [{ name: 'Plains', set: 'DMO', num: '7' }]);
    expect(cardOf(obj('o1', 'Plains'), { refs }).ref).toEqual({ name: 'Plains', set: 'DMO', num: '7' });
    expect(cardOf(obj('o2', 'Plains', { owner: 1 }), { refs }).ref).toEqual({ name: 'Plains', set: '', num: '' });
  });
});

describe('adaptView', () => {
  const view = seatView({
    turn: { number: 0, active: 1, step: 'declareBlockers', priority: 0 },
    players: [
      rulesPlayer(0, { life: 37, poison: 2, handCount: 2, libraryCount: 80, commanderDamage: { '1/old rootmother': 5 } }),
      rulesPlayer(1, { life: 40, counters: { energy: 3 }, mulligans: 1 }),
    ],
    battlefield: [
      obj('aura', 'Spirit', { rules: { attachedTo: { obj: 'b1' } } as never }),
      obj('a1', 'Plains'),
      obj('b1', 'Grave Whisperer', { owner: 1 }),
      // A creature Ann controls that Bob owns: drawn on Ann's side.
      obj('stolen', 'Dawn Recruit', { owner: 1, controller: 0 }),
    ],
    graveyards: [[obj('g0', 'Island', { zone: 'graveyard' })], []],
    exile: [obj('x1', 'Ember Volley', { zone: 'exile', owner: 1 })],
    command: [obj('c1', 'Old Rootmother', { zone: 'command', owner: 1, card: '1/old rootmother' })],
    hand: [obj('h1', 'Forest', { zone: 'hand' }), obj('h2', 'Swamp', { zone: 'hand' })],
    revealed: [obj('top', 'Amber Idol', { zone: 'library' }), obj('rv', 'Gloom Tithe', { zone: 'hand', owner: 1 })],
  });
  const out = adaptView(room, view);
  const ann = out.players[0]!;
  const bob = out.players[1]!;

  it.each([
    ['seat', out.seat, 0],
    ['turn', out.turn, { activeSeat: 1, phase: 'Combat', number: 1 }],
    ['life', [ann.life, bob.life], [37, 40]],
    ['counters, poison and commander damage', [ann.counters, bob.counters], [{ poison: 2, 'cmdr:1': 5 }, { energy: 3 }]],
    ['hand and library counts', [ann.handCount, ann.libraryCount], [2, 80]],
    ['battlefield by controller, attachments after hosts', [ann.zones.battlefield.map((c) => c.iid), bob.zones.battlefield.map((c) => c.iid)], [['aura', 'a1', 'stolen'], ['b1']]],
    ['graveyard, exile and command by owner', [ann.zones.graveyard.map((c) => c.iid), bob.zones.exile.map((c) => c.iid), bob.zones.command.map((c) => c.iid)], [['g0'], ['x1'], ['c1']]],
    ['own hand', out.hand.map((c) => c.iid), ['h1', 'h2']],
    ['own library cards looked at', out.looking.map((c) => c.iid), ['top']],
    ['revealed cards', out.revealed.map((r) => [r.owner, r.card.iid]), [[1, 'rv']]],
    ['names and log from the room', [ann.name, out.log], ['Ann', room.log]],
    ['mulligans', bob.mulligans, 1],
  ])('%s', (_what, actual, expected) => {
    expect(actual).toEqual(expected);
  });

  it('draws a spectator\'s table from the first seat', () => {
    expect(adaptView(room, seatView({ viewer: null, hand: [] })).seat).toBe(0);
  });

  it('keeps every object when attachments loop (only a fix can make that)', () => {
    const loop = [obj('p', 'A', { rules: { attachedTo: { obj: 'q' } } as never }), obj('q', 'B', { rules: { attachedTo: { obj: 'p' } } as never })];
    expect(withAttachmentsAfterHosts(loop).map((o) => o.id).sort()).toEqual(['p', 'q']);
  });
});
