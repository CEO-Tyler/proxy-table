import { ITEM_ENTRIES } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { RoomBacks } from './backs.js';

const peer = () => {
  const got: unknown[] = [];
  return { got, send: (m: unknown) => void got.push(m) };
};
const back = ITEM_ENTRIES.find((i) => i.category === 'back')!.id;

describe('card backs in a room', () => {
  it('tells everyone a seat’s back, and a newcomer what is already there', () => {
    const [ann, bob, late] = [peer(), peer(), peer()];
    const peers = new Map([[0, ann], [1, bob]]);
    const backs = new RoomBacks(peers, new Set());
    backs.receive(0, ann, { id: back });
    expect(bob.got).toEqual([{ t: 'seatBack', seat: 0, id: back }]);
    backs.welcome(late);
    expect(late.got).toEqual([{ t: 'seatBack', seat: 0, id: back }]);
  });

  it('passes on nothing but a card back, and moves seats down with their players', () => {
    const [ann, bob] = [peer(), peer()];
    const backs = new RoomBacks(new Map([[0, ann], [1, bob]]), new Set());
    backs.receive(0, ann, { id: '<svg onload=alert(1)>' });
    expect(bob.got).toEqual([{ t: 'seatBack', seat: 0, id: null }]);
    backs.receive(1, bob, { id: back });
    backs.removeSeat(0);
    const late = peer();
    backs.welcome(late);
    expect(late.got).toEqual([{ t: 'seatBack', seat: 0, id: back }]);
  });
});
