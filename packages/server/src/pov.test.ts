// Watching from a player's side: their hand only with their permission, and only to the watcher who
// follows them; and the card they point at, never one the watcher may not see.
import { describe, expect, it } from 'vitest';
import type { AnyServerMsg } from '@proxytable/shared';
import { act, namedDeck, registry, sit, spectate } from './testkit.js';

type Pov = Extract<AnyServerMsg, { t: 'pov' }>;

function table() {
  const room = registry().reg.create('ABCD')!;
  const ann = sit(room, 'Ann');
  const bob = sit(room, 'Bob');
  act(room, ann, namedDeck('ann'));
  act(room, bob, namedDeck('bob'));
  act(room, ann, { t: 'start' });
  const watcher = spectate(room);
  const last = (): Pov | undefined => watcher.of('pov').at(-1);
  return { room, ann, bob, watcher, last };
}

describe('following a player', () => {
  it('shows no hand until that player allows it', () => {
    const { room, ann, watcher, last } = table();
    room.pov.follow(watcher, 0);
    expect(last()).toMatchObject({ seat: 0, shared: false, hand: [] });
    expect(JSON.stringify(watcher.got)).not.toContain('ann-card');
    room.pov.share(0, true);
    expect(last()!.shared).toBe(true);
    expect(last()!.hand.map((c) => c.ref!.name)).toEqual(ann.view().hand.map((c) => c.ref!.name));
    room.pov.share(0, false);
    expect(last()).toMatchObject({ shared: false, hand: [] });
  });

  it('keeps the hand up to date, and tells nobody else', () => {
    const { room, ann, bob, watcher, last } = table();
    room.pov.share(0, true);
    room.pov.follow(watcher, 0);
    const before = last()!.hand.length;
    act(room, ann, { t: 'draw', n: 1 });
    expect(last()!.hand).toHaveLength(before + 1);
    expect(bob.of('pov')).toEqual([]);
    expect(ann.of('pov')).toEqual([]);
  });

  it('follows one player at a time, and stops when asked', () => {
    const { room, ann, watcher, last } = table();
    room.pov.share(0, true);
    room.pov.follow(watcher, 1);
    expect(JSON.stringify(watcher.got)).not.toContain('ann-card');
    room.pov.follow(watcher, null);
    const count = watcher.of('pov').length;
    act(room, ann, { t: 'draw', n: 1 });
    expect(watcher.of('pov')).toHaveLength(count);
    expect(last()!.seat).toBe(1);
  });

  it('passes on what the player points at, but never a card the watcher may not see', () => {
    const { room, ann, watcher, last } = table();
    room.pov.follow(watcher, 0);
    const inHand = ann.view().hand[0]!.iid;
    room.pov.point(0, inHand);
    expect(last()!.pointing).toBeNull();
    const commander = ann.view().players[0]!.zones.command[0]!.iid;
    room.pov.point(0, commander);
    expect(last()!.pointing).toBe(commander);
    room.pov.share(0, true);
    room.pov.point(0, inHand);
    expect(last()!.pointing).toBe(inHand);
    room.pov.point(0, 'nonsense');
    expect(last()!.pointing).toBeNull();
  });

  it('does not let a newcomer on the seat inherit the permission', () => {
    const { room, ann, watcher, last } = table();
    room.pov.share(0, true);
    room.pov.follow(watcher, 0);
    const again = { send: () => {}, evict: () => {} };
    room.attach(0, again);
    room.broadcast();
    expect(last()).toMatchObject({ shared: false, hand: [] });
    void ann;
  });
});
