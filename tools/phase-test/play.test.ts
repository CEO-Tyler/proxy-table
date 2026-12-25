// The test page's own pieces: a game starts from files' contents, the bot plays it, and a step
// chosen by hand stays put while the bot waits.
import { readdirSync, readFileSync } from 'node:fs';
import { apply, viewFor, seedFrom } from '@proxytable/rules';
import { describe, expect, it } from 'vitest';
import { botStep, newBot } from './bot.js';
import { practice, readDatabases, readDeck, sortFiles, startGame } from './cards.js';

describe('the phase test page', () => {
  it('reads a deck file', () => {
    const deck = readDeck('<cockatrice_deck version="1"><zone name="main"><card number="3" name="Practice Cub"/></zone><zone name="side"><card number="1" name="Forest"/></zone></cockatrice_deck>');
    expect(deck.cards).toHaveLength(3);
  });

  it('plays a whole game against itself, and holds a chosen step', () => {
    const { cards, deck } = practice();
    let { state, lib } = startGame(cards, deck, seedFrom([1, 2, 3, 4]));
    const bots = [newBot(), newBot()];
    let held = false;
    for (let i = 0; i < 2000 && state.result === null; i++) {
      if (!held && state.turn.number === 3 && state.turn.priority === 0 && state.pending === null) {
        const r = apply(state, lib, 0, { t: 'fix', op: { op: 'setStep', step: 'upkeep', active: null } }, state.v);
        if (!r.ok) throw new Error(r.reason);
        state = r.state;
        held = true;
        expect(botStep(state, lib, 1, bots[1]!)).toBeNull();
        expect(viewFor(state, lib, 0).turn).toMatchObject({ step: 'upkeep', held: 0 });
      }
      const next = botStep(state, lib, 0, bots[0]!) ?? botStep(state, lib, 1, bots[1]!);
      if (!next) throw new Error('nobody can move at turn ' + state.turn.number + ' ' + state.turn.step);
      state = next;
    }
    expect(held).toBe(true);
    expect(state.result).not.toBeNull();
  });
});

describe('the invented sample folder', () => {
  it('starts a game from its card files and decks', async () => {
    const root = new URL('../../packages/shared/fixtures/', import.meta.url);
    const names = (readdirSync(root, { recursive: true }) as string[]).map((n) => n.replace(/\\/g, '/')).filter((n) => /\.(xml|cod)$/.test(n));
    const files = names.map((n) => Object.assign(new File([readFileSync(new URL(n, root))], n.split('/').pop()!), {}));
    const { databases, decks } = sortFiles(files);
    const cards = await readDatabases(databases, () => {});
    expect(decks.length).toBeGreaterThan(0);
    for (const file of decks) {
      const deck = readDeck(await file.text());
      if (deck.cards.length < 7) continue;
      const { state, lib } = startGame(cards, deck, seedFrom([5, 6, 7, 8]));
      const bots = [newBot(), newBot()];
      let now = state;
      for (let i = 0; i < 600 && now.result === null; i++) {
        const next = botStep(now, lib, 0, bots[0]!) ?? botStep(now, lib, 1, bots[1]!);
        if (!next) throw new Error(file.name + ': nobody can move at turn ' + now.turn.number + ' ' + now.turn.step + ' ' + JSON.stringify(now.pending?.prompts.map((p) => p.body.k)));
        now = next;
      }
    }
  });
});
