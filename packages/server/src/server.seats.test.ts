// Joining a room over websockets: refusals, a second tab, reconnects, leaving, and foreign seat keys.
import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { boot, connect, deck, seated, startedPair } from './testkit.js';

describe('joining a room', () => {
  it('refuses bad room codes and join fields without creating a room, and keeps the socket', async () => {
    const server = await boot();
    const c = await connect(server);
    for (const room of ['ab1d', 'abcde', 'abc', '', '   ', 'AB D', 'ÄBCD', 'ıııı', 123, null, undefined, ['ABCD'], { toString: 'ABCD' }]) {
      expect(await c.join(room, 'Ann')).toMatchObject({ t: 'error', text: expect.stringMatching(/room code/i) });
    }
    expect(await c.join('ABCD', 'Ann', 42)).toMatchObject({ t: 'error' });
    expect(await c.join('ABCD', 'Ann', 'x'.repeat(500))).toMatchObject({ t: 'error' });
    expect(server.roomCount()).toBe(0);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    expect(await c.join(' abcd ', 'Ann')).toMatchObject({ t: 'seat', seat: 0 }); // spaces around a code are forgiven
    expect(server.roomCount()).toBe(1);
  });

  it('answers a message before join, a join to a full room and a second join with an error alone', async () => {
    const server = await boot();
    const c = await connect(server);
    c.send({ t: 'draw', n: 1 });
    await c.until(() => c.msgs.length === 1, 'an error');
    expect(c.msgs[0]).toMatchObject({ t: 'error', text: expect.stringMatching(/join/i) });
    for (let i = 0; i < 4; i++) await seated(server, 'FULL', `P${i}`);
    expect(await c.join('FULL', 'Late')).toMatchObject({ t: 'error', text: expect.stringMatching(/full/i) });
    expect(c.msgs.some((m) => m.t === 'seat' || m.t === 'state')).toBe(false);
    expect(c.ws.readyState).toBe(WebSocket.OPEN);
    expect(await c.join('FREE', 'Late')).toMatchObject({ t: 'seat', seat: 0 });
    const mark = c.msgs.length;
    expect(await c.join('WXYZ', 'Late')).toEqual({ t: 'error', text: 'Already seated.' });
    expect(c.errorsSince(mark)).toEqual(['Already seated.']);
    expect(server.roomCount()).toBe(2);
  });
});

describe('seats and reconnects', () => {
  it('a join with a seat key that is already connected takes the seat and closes the old socket (4001)', async () => {
    const server = await boot();
    const old = await seated(server, 'ROOM', 'Ann');
    const other = await seated(server, 'ROOM', 'Bob');
    const fresh = await connect(server);
    expect(await fresh.join('ROOM', 'Ann again', old.seatKey)).toMatchObject({ t: 'seat', seat: 0, seatKey: old.seatKey });
    expect((await old.closed()).code).toBe(4001);
    expect(old.msgs.at(-1)).toMatchObject({ t: 'error', text: expect.stringMatching(/another connection/i) });

    // The old socket closing does not mark the seat disconnected, and only the new one drives it.
    await fresh.sync(other);
    expect(other.view.players[0]).toMatchObject({ name: 'Ann again', connected: true });
    expect(other.of('state').every((m) => m.view.players[0]!.connected)).toBe(true);
    expect(fresh.view.seat).toBe(0);
  });

  it('keeps a dropped player\'s seat and cards for their key or their name, and shows nobody else their hand', async () => {
    const server = await boot();
    const { a, b } = await startedPair(server);
    a.send({ t: 'draw', n: 2 });
    await a.until(() => a.view.hand.length === 9, 'a hand of 9');
    const [handA, handB, turn] = [a.view.hand, b.view.hand, a.view.turn];
    a.send({ t: 'leave' }); // in a started game the seat is kept
    a.ws.close();
    await b.until(() => b.view.players[0]!.connected === false, 'Ann shown as disconnected');
    expect(b.hasLog(/Ann disconnected/)).toBe(true);
    expect(b.view.started).toBe(true);

    const back = await connect(server);
    expect(await back.join('abcd', 'Ann', a.seatKey)).toMatchObject({ t: 'seat', seat: 0, seatKey: a.seatKey });
    expect(back.view.hand).toEqual(handA);
    expect(back.view.turn).toEqual(turn);
    expect(back.view.players.map((p) => p.connected)).toEqual([true, true]);
    await b.until(() => b.view.players[0]!.connected, 'Ann shown as connected again');
    expect(b.hasLog(/Ann reconnected/)).toBe(true);

    // A closed tab, back from a new browser by name: the same seat with a new key.
    b.ws.terminate();
    await back.until(() => back.view.players[1]!.connected === false, 'Bob to be gone');
    const mark = back.frames.length;
    const c = await connect(server);
    expect(await c.join('ABCD', ' bob ')).toMatchObject({ t: 'seat', seat: 1 });
    expect(c.seatKey).not.toBe(b.seatKey);
    expect(c.view.hand).toEqual(handB);
    await back.until(() => back.view.players[1]!.connected && back.hasLog("Bob's seat was rejoined from a new browser"), 'Bob back');
    expect(back.frames.slice(mark).join('')).not.toContain('BRAVO-card-');
    expect(c.frames.join('')).not.toContain('ALPHA-card-');

    // The replaced key, and a stranger's, get nothing.
    const d = await connect(server);
    expect(await d.join('ABCD', 'Bob', b.seatKey)).toMatchObject({ t: 'error', text: expect.stringMatching(/still connected/i) });
    expect(await d.join('ABCD', 'Cy', 'not-a-seat-key')).toMatchObject({ t: 'error', text: expect.stringMatching(/started/i) });
    expect(d.of('state')).toEqual([]);
  });

  it('frees the seat of a player who leaves the lobby (1000); the others move down and drive their own', async () => {
    const server = await boot();
    const a = await seated(server, 'ROOM', 'Ann');
    const b = await seated(server, 'ROOM', 'Bob');
    const c = await seated(server, 'ROOM', 'Cy');
    b.send({ t: 'leave' });
    expect((await b.closed()).code).toBe(1000);
    await a.until(() => a.view.players.length === 2, 'two players');
    expect(a.view.players.map((p) => [p.seat, p.name, p.connected])).toEqual([
      [0, 'Ann', true],
      [1, 'Cy', true],
    ]);
    await c.until(() => c.view.seat === 1, 'the new seat number');
    c.send(deck('CHARLIE'));
    await a.until(() => a.view.players[1]!.hasDeck, "Cy's deck");
    expect(a.view.players[0]!.hasDeck).toBe(false);
    // Bob can come back, as a new player.
    const back = await connect(server);
    expect(await back.join('ROOM', 'Bob', b.seatKey)).toMatchObject({ t: 'seat', seat: 2 });
    expect(back.seatKey).not.toBe(b.seatKey);
  });

  it('a seat key from another room opens nothing of the seat it belongs to', async () => {
    const server = await boot();
    const { a } = await startedPair(server, 'GAME');
    const other = await seated(server, 'OTHR', 'Cy');
    // Into a started game: refused, and no state at all.
    const intruder = await connect(server);
    expect(await intruder.join('GAME', 'Cy', other.seatKey)).toMatchObject({ t: 'error', text: expect.stringMatching(/started/i) });
    expect(intruder.of('state')).toEqual([]);
    // Into a lobby: just a new seat with a new key; Ann's seat, hand and key stay hers.
    const stray = await connect(server);
    expect(await stray.join('OTHR', 'Ann', a.seatKey)).toMatchObject({ t: 'seat', seat: 1 });
    expect(stray.seatKey).not.toBe(a.seatKey);
    expect(stray.view.hand).toEqual([]);
    expect(stray.frames.join('')).not.toContain('ALPHA-card-');
    await a.sync();
    expect(a.view.players[0]!.connected).toBe(true);
  });
});
