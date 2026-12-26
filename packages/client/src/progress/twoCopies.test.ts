import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { freshProfile, noStats } from '@proxytable/shared';
import { ITEMS, PRICE } from '../store/catalog.js';
import type { GameResultMsg, ProfileBacking } from './profile.js';

type Copy = typeof import('./profile.js');
const result = (gameId: string): GameResultMsg => ({ t: 'gameResult', gameId, stats: noStats(), won: true, draw: false, players: 2, place: 1, deck: null, table: [], seconds: 0 });
const theme = ITEMS.find((i) => i.category === 'theme' && i.rarity === 'common')!.id;
const emotes = ITEMS.filter((i) => i.category === 'emote').map((i) => i.id);

let file: { text: string | null };
let changed: (() => void)[];
/** One open copy of the app: its own memory, the same saved profile. */
async function open(watch = false): Promise<Copy> {
  vi.resetModules();
  const copy = await import('./profile.js');
  const backing: ProfileBacking = { read: async () => file.text, write: async (text) => void (file.text = text) };
  if (watch) backing.watch = (fn) => void changed.push(fn);
  await copy.openProfile(backing);
  return copy;
}
const onDisk = () => JSON.parse(file.text!);

beforeEach(() => {
  file = { text: JSON.stringify({ ...freshProfile(), rolls: PRICE.common!, owned: [theme, ...emotes.slice(0, 2)] }) };
  changed = [];
});
afterEach(() => vi.resetModules());

describe('two open copies of the app', () => {
  it('keep each other\'s rewards, match history and changes', async () => {
    const [a, b] = [await open(), await open()];
    b.payGame(result('b'));
    await b.saved();
    const { rolls } = onDisk();
    await a.act({ k: 'equip', item: theme });
    await a.saved();
    expect(onDisk()).toMatchObject({ rolls, paidGames: ['b'], games: 1, equipped: { theme: [theme] } });
    expect(onDisk().matches.map((m: { id: string }) => m.id)).toEqual(['b']);
    expect(a.profile()).toEqual(onDisk());
    a.payGame(result('a'));
    await a.saved();
    b.payGame(result('c'));
    await b.saved();
    expect(onDisk().paidGames).toEqual(['b', 'a', 'c']);
  });

  it('cannot spend the same Pizza Rolls twice', async () => {
    const [a, b] = [await open(), await open()];
    const [one, two] = ITEMS.filter((i) => i.category === 'border' && i.rarity === 'common').map((i) => i.id) as [string, string];
    await b.act({ k: 'buy', item: one });
    await b.saved();
    await a.act({ k: 'buy', item: two });
    await a.saved();
    expect(onDisk().rolls).toBe(0);
    expect(onDisk().owned).toContain(one);
    expect(onDisk().owned).not.toContain(two);
  });

  it('tell the player what became of a change once the other copy\'s work is counted', async () => {
    const [a, b] = [await open(), await open()];
    const [one, two] = ITEMS.filter((i) => i.category === 'border' && i.rarity === 'common').map((i) => i.id) as [string, string];
    expect(await b.act({ k: 'buy', item: one })).toMatchObject({ ok: true, bought: 'bought' });
    await b.saved();
    // Not the purchase this copy first made on the profile it had: that one did not stand.
    expect(await a.act({ k: 'buy', item: two })).toMatchObject({ ok: false, bought: 'short' });
    expect(a.profile().owned).not.toContain(two);
  });

  it('tell the player what a game paid on top of the other copy\'s, and nothing for one it has paid', async () => {
    const [a, b] = [await open(), await open()];
    b.payGame(result('b'));
    await b.saved();
    const receipt = (await a.payGameSaved(result('a')))!;
    expect(receipt).toMatchObject({ streak: 2, multiplier: 2 });
    expect(onDisk()).toMatchObject({ streak: 2, games: 2 });
    expect(onDisk().matches.at(-1)).toMatchObject({ id: 'a', xp: receipt.totalXp, rolls: receipt.rolls });
    expect(await b.payGameSaved(result('a'))).toBeNull();
    expect(onDisk().games).toBe(2);
  });

  it('never take a draft the player did not choose from', async () => {
    const [first, second] = [['chest-magic', 'chest-scrolls', 'chest-hoops'], ['chest-magic', 'chest-scrolls', 'chest-usa']];
    file.text = JSON.stringify({ ...freshProfile(), drafts: [first, second] });
    const [a, b] = [await open(), await open()];
    expect(await b.act({ k: 'pickDraft', index: 0, chest: 'chest-hoops' })).toMatchObject({ ok: true });
    await b.saved();
    // This copy still shows the first offer, which the other has used up.
    expect(await a.act({ k: 'pickDraft', index: 0, chest: 'chest-magic' })).toMatchObject({ ok: false });
    await a.saved();
    expect(onDisk()).toMatchObject({ drafts: [second], chests: ['chest-hoops'] });
    expect(a.profile()).toEqual(onDisk());
  });

  it('take the draft chosen from, wherever the other copy\'s work has left it', async () => {
    const [first, second] = [['chest-magic', 'chest-scrolls', 'chest-hoops'], ['chest-magic', 'chest-scrolls', 'chest-usa']];
    file.text = JSON.stringify({ ...freshProfile(), drafts: [first, second] });
    const [a, b] = [await open(), await open()];
    await b.act({ k: 'pickDraft', index: 0, chest: 'chest-hoops' });
    await b.saved();
    expect(await a.act({ k: 'pickDraft', index: 1, chest: 'chest-usa' })).toMatchObject({ ok: true });
    await a.saved();
    expect(onDisk()).toMatchObject({ drafts: [], chests: ['chest-hoops', 'chest-usa'] });
  });

  it('never take a second draft that only looks like the one chosen from', async () => {
    const same = ['chest-magic', 'chest-scrolls', 'chest-hoops'];
    // As the released version saved it: the offers have no ids yet.
    file.text = JSON.stringify({ ...freshProfile(), drafts: [same, same] });
    const [a, b] = [await open(), await open()];
    expect(await b.act({ k: 'pickDraft', index: 0, chest: 'chest-hoops' })).toMatchObject({ ok: true });
    await b.saved();
    // This copy chooses from the same offer, which is gone: the one like it is not taken instead.
    expect(await a.act({ k: 'pickDraft', index: 0, chest: 'chest-magic' })).toMatchObject({ ok: false });
    await a.saved();
    expect(onDisk()).toMatchObject({ drafts: [same], chests: ['chest-hoops'] });
    expect(a.profile()).toEqual(onDisk());
    // Chosen from again, now that it is the one shown, it is taken.
    expect(await a.act({ k: 'pickDraft', index: 0, chest: 'chest-magic' })).toMatchObject({ ok: true });
    await a.saved();
    expect(onDisk()).toMatchObject({ drafts: [], chests: ['chest-hoops', 'chest-magic'] });
    expect(onDisk()).not.toHaveProperty('draftIds');
  });

  it('agree when both put the same thing on', async () => {
    const [a, b] = [await open(), await open()];
    await b.act({ k: 'equip', item: theme });
    await b.saved();
    await a.act({ k: 'equip', item: theme });
    await a.saved();
    expect(onDisk().equipped.theme).toEqual([theme]);
  });

  it('show the newest saved profile when told to look, also over one that could not be read', async () => {
    const good = file.text!;
    file.text = '{"level": 3, "rol';
    const a = await open(true);
    expect(a.profileState().unreadable).toBe(true);
    file.text = good;
    changed.forEach((fn) => fn());
    await a.saved();
    expect(a.profileState()).toMatchObject({ unreadable: false, problem: null });
    expect(a.profile().owned).toContain(theme);
  });

  it('saves nothing, and says so, when the file cannot be read again before a write', async () => {
    const a = await open();
    const before = file.text;
    a.closeProfile();
    let reads = 0;
    await a.openProfile({ read: async () => (reads++ === 1 ? Promise.reject(new Error('in use')) : file.text), write: async (text) => void (file.text = text) });
    a.payGame(result('a'));
    await a.saved();
    expect(file.text).toBe(before);
    expect(a.profileState().problem).toMatch(/could not be saved/);
    await a.act({ k: 'equip', item: theme });
    await a.saved();
    expect(onDisk()).toMatchObject({ paidGames: ['a'], equipped: { theme: [theme] } });
  });

  it('a restored backup replaces what is saved, whoever saved last', async () => {
    const [a, b] = [await open(), await open()];
    b.payGame(result('b'));
    await b.saved();
    a.replaceProfile({ ...freshProfile(), rolls: 7 });
    await a.saved();
    expect(onDisk()).toMatchObject({ rolls: 7, paidGames: [] });
  });
});
