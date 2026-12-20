import { describe, expect, it } from 'vitest';
import { started, drain, me, handCard, findByName } from './testkit.js';

describe('hidden information', () => {
  it('never sends seat 0\'s hand, library or face-down identities to seat 1', () => {
    const { game } = started();
    // Seat 0 plays one card face-down via move, flips another face-down after playing it.
    const a = handCard(game, 0, 0);
    game.applyMessage(0, { t: 'move', iid: a.iid, to: 'battlefield', faceDown: true });
    const b = handCard(game, 0, 0);
    game.applyMessage(0, { t: 'move', iid: b.iid, to: 'battlefield' });
    const bOnField = findByName(game, 0, b.ref!.name)!;
    game.applyMessage(0, { t: 'faceDown', iid: bOnField.iid, down: true });
    game.applyMessage(0, { t: 'mulligan' });
    game.applyMessage(0, { t: 'move', iid: handCard(game, 0).iid, to: 'library', index: -1 });
    game.applyMessage(0, { t: 'draw', n: 3 });
    // The face-down card b was public for a moment; its id must have changed when it flipped.
    const field1 = me(game.viewFor(1), 0).zones.battlefield;
    expect(field1).toHaveLength(2);
    expect(field1.every((c) => c.ref === null && c.faceDown)).toBe(true);
    expect(field1.map((c) => c.iid)).not.toContain(bOnField.iid);

    const leak = JSON.stringify(game.viewFor(1));
    const logs = JSON.stringify(drain(game, 1));
    // The only seat-0 deck card name seat 1 may ever see is b's, logged while it was face-up.
    const seen = [...(leak.match(/P0-Card-\d+/g) ?? []), ...(logs.match(/P0-Card-\d+/g) ?? [])];
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((n) => n === b.ref!.name)).toBe(true);

    // Seat 0 sees its own hand and its own face-down cards' identities.
    const own = JSON.stringify(game.viewFor(0));
    for (const c of game.viewFor(0).hand) expect(own).toContain(c.ref!.name);
    expect(me(game.viewFor(0)).zones.battlefield.every((c) => c.ref !== null)).toBe(true);
  });
});
