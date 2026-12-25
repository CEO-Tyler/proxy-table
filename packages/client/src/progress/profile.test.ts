import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { freshProfile, noStats } from '@proxytable/shared';
import { PRICE, ITEMS } from '../store/catalog.js';
import { buy, coins, owns } from '../store/wallet.js';
import { closeProfile, openProfile, parseBackup, payGame, profile, profileState, replaceProfile, resetLocal, saved, type GameResultMsg, type ProfileBacking } from './profile.js';

function disk(text: string | null = null) {
  const file = { text, writes: 0 };
  const backing: ProfileBacking = {
    read: async () => file.text,
    write: async (next) => {
      file.text = next;
      file.writes += 1;
    },
  };
  return { file, backing };
}

const result = (gameId: string): GameResultMsg => ({ t: 'gameResult', gameId, stats: noStats(), won: true, draw: false, players: 2, place: 1, deck: null, table: [], seconds: 0 });
const cheap = ITEMS.find((i) => i.category === 'border' && i.rarity === 'common')!;

beforeEach(() => resetLocal());
afterEach(() => closeProfile());

describe('the profile on this computer', () => {
  it('starts fresh without a file, and saves every change', async () => {
    const { file, backing } = disk();
    await openProfile(backing);
    expect(profile()).toEqual(freshProfile());
    expect(profileState()).toMatchObject({ test: false, problem: null });
    expect(file.writes).toBe(0);
    payGame(result('a'));
    await saved();
    expect(JSON.parse(file.text!)).toEqual(profile());
  });

  it('writes each paid game into the match history', async () => {
    const { file, backing } = disk();
    await openProfile(backing);
    const table = [
      { name: 'Ann', deck: 'Invented Leader', life: 12, won: true, you: true },
      { name: 'Bo', deck: '', life: 0, won: false, you: false },
    ];
    const before = Date.now();
    const receipt = payGame({ ...result('a'), table, seconds: 754, stats: { ...noStats(), damage: 9 } })!;
    payGame({ ...result('a'), table, seconds: 754 });
    payGame({ ...result('b'), won: false, place: 2 });
    payGame({ ...result('c'), won: false, draw: true });
    await saved();
    const { matches } = profile();
    expect(matches.map((m) => [m.id, m.outcome])).toEqual([['a', 'win'], ['b', 'loss'], ['c', 'draw']]);
    expect(matches[0]).toMatchObject({ seconds: 754, table, players: 2, place: 1, xp: receipt.totalXp, rolls: receipt.rolls, score: receipt.score, stats: { damage: 9 } });
    expect(matches[0]!.at).toBeGreaterThanOrEqual(before);
    expect(JSON.parse(file.text!).matches).toEqual(matches);
  });

  it('pays and records a result from a server that sends no table or duration', async () => {
    await openProfile(disk().backing);
    const { table: _t, seconds: _s, ...old } = result('a');
    expect(payGame(old as GameResultMsg)).not.toBeNull();
    expect(profile().matches[0]).toMatchObject({ id: 'a', table: [], seconds: 0 });
  });

  it('pays a game once, also after a restart', async () => {
    const { file, backing } = disk();
    await openProfile(backing);
    expect(payGame(result('a'))?.rolls).toBe(100);
    expect(payGame(result('a'))).toBeNull();
    await saved();
    closeProfile();
    await openProfile(disk(file.text).backing);
    expect(payGame(result('a'))).toBeNull();
    expect(coins()).toBe(100);
    expect(profile().games).toBe(1);
  });

  it('never writes over a file it cannot read', async () => {
    for (const bad of ['', '{"level": 3, "rol', 'null', '[]', '{}']) {
      const { file, backing } = disk(bad);
      await openProfile(backing);
      expect(profileState().problem).toMatch(/could not be read/);
      payGame(result('a'));
      await saved();
      expect(file).toEqual({ text: bad, writes: 0 });
    }
    const locked = disk('x');
    await openProfile({ ...locked.backing, read: () => Promise.reject(new Error('locked')) });
    payGame(result('b'));
    await saved();
    expect(locked.file.writes).toBe(0);
  });

  it('keeps the profile when a write fails, and writes it all at the next change', async () => {
    const { file, backing } = disk();
    let broken = true;
    await openProfile({ read: backing.read, write: (text) => (broken ? Promise.reject(new Error('full')) : backing.write(text)) });
    payGame(result('a'));
    await saved();
    expect(profileState().problem).toMatch(/could not be saved/);
    expect(coins()).toBe(100);
    broken = false;
    payGame(result('b'));
    await saved();
    expect(profileState().problem).toBeNull();
    expect(JSON.parse(file.text!).paidGames).toEqual(['a', 'b']);
  });

  it('does not let writes overlap', async () => {
    let busy = 0;
    let most = 0;
    await openProfile({
      read: async () => null,
      write: async () => {
        most = Math.max(most, ++busy);
        await Promise.resolve();
        busy -= 1;
      },
    });
    payGame(result('a'));
    payGame(result('b'));
    await saved();
    expect(most).toBe(1);
  });

  it('buys with no server, and leaves the test profile alone', async () => {
    const { file, backing } = disk(JSON.stringify({ ...freshProfile(), rolls: PRICE[cheap.rarity]! }));
    await openProfile(backing);
    expect(await buy(cheap.id)).toBe('bought');
    await saved();
    expect(JSON.parse(file.text!)).toMatchObject({ rolls: 0, owned: [cheap.id] });
    closeProfile();
    expect(owns(cheap.id)).toBe(false);
  });

  it('takes a backup, and refuses what is not one without touching the profile', async () => {
    const { file, backing } = disk();
    await openProfile(backing);
    payGame(result('a'));
    const copy = JSON.stringify(profile());
    for (const junk of ['', 'hello', '{}', '[1]', '{"level": 2}', '{"name": "deck", "cards": []}']) expect(parseBackup(junk)).toBeNull();
    expect(JSON.stringify(profile())).toBe(copy);
    replaceProfile(freshProfile());
    replaceProfile(parseBackup(copy)!);
    await saved();
    expect(coins()).toBe(100);
    expect(JSON.parse(file.text!)).toEqual(JSON.parse(copy));
  });
});
