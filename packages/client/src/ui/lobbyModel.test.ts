import type { CardRef, DeckList, PlayerView } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { DeckLoadError } from '../data/cardIndex.js';
import { indexCard, lookup, makeView, playerSummary } from '../testing/tableKit.js';
import {
  commanderChoices, deckChoice, deckProblem, heldDeckNotice, isRoomCode, randomRoomCode, roomCodeInput, seatRows, selectDeck, settleDeck, shareHint,
  startState, statusMessage, summarizeDeck, type DeckSelection,
} from './lobbyModel.js';

const index = lookup([
  indexCard('Jace', 'Legendary Planeswalker — Jace'),
  indexCard('Captain', 'Legendary Creature — Soldier'),
  indexCard('Odd Land', 'Legendary Land'),
  indexCard('Speaker', 'Artifact', '', 'Speaker can be your commander.'),
  indexCard('Bear', 'Creature — Bear'),
  indexCard('Plains', 'Basic Land — Plains'),
]);

type Line = [string, number, 'main' | 'side' | 'commander' | 'tokens'];
const deck = (lines: Line[], extra: Partial<DeckList> = {}): DeckList => ({
  name: 'My Deck',
  format: 'commander',
  entries: lines.map(([name, count, zone]) => ({ name, count, zone, set: 'S', num: '7' })),
  ...extra,
});
const ref = (name: string): CardRef => ({ name, set: 'S', num: '7' });
const summarize = (lines: Line[], extra?: Partial<DeckList>) => summarizeDeck('d.cod', deck(lines, extra), index);

describe('summarizeDeck', () => {
  it('lists one ref (name, set, number) per copy of the main and commander zones only', () => {
    const s = summarizeDeck('My Deck.cod', deck([['Bear', 2, 'main'], ['Jace', 1, 'commander'], ['Plains', 3, 'main'], ['Spirit', 1, 'tokens'], ['Other', 1, 'side']]), index);
    expect(s.cards).toEqual([ref('Bear'), ref('Bear'), ref('Jace'), ref('Plains'), ref('Plains'), ref('Plains')]);
    expect(Object.keys(s.cards[0]!).sort()).toEqual(['name', 'num', 'set']);
    expect([s.commanderZone, s.name, s.file]).toEqual([[ref('Jace')], 'My Deck', 'My Deck.cod']);
    expect(summarize([['Bear', 1, 'main']]).commanderZone).toEqual([]);
  });

  it('keeps cards this player does not have, and names them', () => {
    const s = summarize([['Mystery', 2, 'main'], ['Bear', 1, 'main']]);
    expect([s.cards.length, s.missing]).toEqual([3, ['Mystery']]);
  });

  it('refuses a deck with nothing to play, or more cards than the server takes', () => {
    expect(() => summarize([])).toThrow(DeckLoadError);
    expect(() => summarize([['Bird', 1, 'tokens'], ['Bear', 1, 'side']])).toThrow(/no cards/i);
    expect(() => summarize([['Plains', 401, 'main']])).toThrow(/400/);
    expect(() => summarize([['Plains', 1_000_000_000, 'main']])).toThrow(/400/);
    expect(summarize([['Plains', 400, 'main']]).cards).toHaveLength(400);
  });
});

describe('commander choices', () => {
  const summary = summarize([['Bear', 1, 'main'], ['Plains', 9, 'main'], ['Speaker', 1, 'main'], ['Odd Land', 1, 'main'], ['Captain', 1, 'main'], ['Jace', 1, 'main']], { bannerCard: 'Bear' });
  const names = (cards: { name: string }[]) => cards.map((c) => c.name);

  it('offers every distinct card: the banner card and legends first, the rest after, less what is chosen', () => {
    const { likely, rest } = commanderChoices(summary, []);
    expect([names(likely), names(rest)]).toEqual([['Bear', 'Captain', 'Jace', 'Speaker'], ['Odd Land', 'Plains']]);
    expect(names(commanderChoices(summary, [ref('Captain')]).likely)).toEqual(['Bear', 'Jace', 'Speaker']);
  });

  it('sends the whole deck plus the chosen commanders: only those in the deck, at most four', () => {
    expect(deckChoice(summary, [ref('Captain')])).toEqual({ cards: summary.cards, commanders: [ref('Captain')] });
    expect(deckChoice(summary, []).commanders).toEqual([]);
    const many = ['Nope', 'Captain', 'Jace', 'Bear', 'Speaker', 'Odd Land'].map(ref);
    expect(names(deckChoice(summary, many).commanders)).toEqual(['Captain', 'Jace', 'Bear', 'Speaker']);
  });
});

describe('room codes', () => {
  it('keeps what can be in a code and upper-cases it', () => {
    expect([roomCodeInput('ab1c-dEfg'), roomCodeInput('  q ')]).toEqual(['ABCD', 'Q']);
  });

  it('accepts exactly four letters', () => {
    expect(['ABCD', 'abcd', 'ABC', 'ABCDE', 'AB1D', ''].map(isRoomCode)).toEqual([true, true, false, false, false, false]);
  });

  it('generates four letters from the random source', () => {
    let n = 0;
    expect(randomRoomCode(() => n++)).toBe('ABCD');
    expect(randomRoomCode((max) => max - 1)).toBe('ZZZZ');
    for (let i = 0; i < 50; i++) expect(randomRoomCode()).toMatch(/^[A-Z]{4}$/);
  });
});

describe('the waiting room', () => {
  /** Seats given as [name, hasDeck, connected = true]; the viewer sits at `seat`. */
  const room = (seats: [string, boolean, boolean?][], seat = 0): PlayerView =>
    makeView({ seat, started: false, players: seats.map(([name, hasDeck, connected = true], i) => playerSummary(i, {}, { name, hasDeck, connected })) });
  const offline = ' is disconnected and will be dealt in if the game starts now.';

  it('lists who is seated, who is you, who is here and who has a deck', () => {
    expect(seatRows(room([['Ann', true], ['Bob', false, false]], 1))).toEqual([
      { seat: 0, name: 'Ann', you: false, note: 'Deck ready', ready: true, offline: false },
      { seat: 1, name: 'Bob', you: true, note: 'Choosing a deck · disconnected', ready: false, offline: true },
    ]);
  });

  it.each([
    ['can start once everyone seated has a deck', [['Ann', true], ['Bob', true]], true, 'Everyone is ready.'],
    ['names who it is waiting for', [['Ann', true], ['Bob', false], ['Cat', false]], false, 'Waiting for a deck from Bob, Cat.'],
    ['names a disconnected seat as dealt in', [['Ann', true], ['Bob', true, false]], true, `Bob${offline}`],
    ['names several disconnected seats', [['Ann', true], ['Bob', true, false], ['Cat', true, false]], true, `Bob, Cat are${offline.slice(3)}`],
    ['says a disconnected seat without a deck frees up', [['Ann', true], ['Bob', false, false]], false, 'Waiting for a deck from Bob. Bob is disconnected; the seat frees up shortly if they do not return.'],
    ['says both when a deck and a connection are missing', [['Ann', false], ['Bob', true, false]], false, `Waiting for a deck from Ann. Bob${offline}`],
  ] as [string, [string, boolean, boolean?][], boolean, string][])('start state: %s', (_, seats, canStart, text) => {
    expect(startState(room(seats))).toEqual({ canStart, text });
  });

  it('allows a solo test but says nobody can join afterwards', () => {
    const solo = startState(room([['Ann', true]]));
    expect(solo.canStart).toBe(true);
    expect(solo.text).toMatch(/only one here/i);
  });

  it('says so when the seat has a deck the picker cannot show', () => {
    const held = room([['Ann', true]]);
    expect(heldDeckNotice(held, null)).toMatch(/^Your seat still has the deck you chose earlier, which could not be read again here\./);
    expect(heldDeckNotice(held, {} as DeckSelection)).toBeNull();
    expect(heldDeckNotice(room([['Ann', false]]), null)).toBeNull();
  });
});

describe('the share hint', () => {
  it('gives the address the player used and the code', () => {
    expect(shareHint({ origin: 'http://192.168.1.66:8787', hostname: '192.168.1.66' }, 'ABCD')).toBe('Friends open http://192.168.1.66:8787 and join room ABCD.');
  });

  it.each(['localhost', '127.0.0.1', '[::1]'])('warns that %s only works on this computer', (hostname) => {
    const hint = shareHint({ origin: `http://${hostname}:8787`, hostname }, 'ABCD');
    expect(hint).toContain('On your network');
    expect(hint).toContain('ABCD');
    expect(hint).not.toContain(`http://${hostname}`);
  });
});

describe('connection status text', () => {
  it.each([
    [{ state: 'joined' }, null],
    [{ state: 'closed' }, null],
    [{ state: 'connecting' }, 'Connecting to the server…'],
    [{ state: 'waiting', delayMs: 4000, code: 1006 }, 'No connection to the server. Trying again in 4 s.'],
    [{ state: 'waiting', delayMs: 5000, code: 1008 }, 'The server closed the connection (too much traffic). Trying again in 5 s.'],
    [{ state: 'waiting', delayMs: 500, code: 1001 }, 'The server is shutting down. Trying again in 1 s.'],
    [{ state: 'taken-over' }, 'This seat was opened in another tab or window, so this one has stopped. Nothing is lost.'],
    [{ state: 'refused', text: 'The room is full.' }, 'The room is full.'],
  ] as const)('%j', (status, message) => {
    expect(statusMessage(status)).toBe(message);
  });
});

describe('selectDeck', () => {
  const source = { ...index, loadDeck: async () => deck([['Bear', 1, 'main'], ['Captain', 1, 'main'], ['Jace', 1, 'commander']]) };

  it('starts with the commanders of the Commander zone, and keeps those the player had chosen, including none', async () => {
    const first = await selectDeck(source, 'My Deck.cod');
    expect([first.file, first.commanders]).toEqual(['My Deck.cod', [ref('Jace')]]);
    expect((await selectDeck(source, 'd.cod', [ref('Captain')])).commanders).toEqual([ref('Captain')]);
    expect((await selectDeck(source, 'd.cod', [])).commanders).toEqual([]);
  });

  it('drops a remembered commander the deck no longer has', async () => {
    expect((await selectDeck(source, 'd.cod', [ref('Gone')])).commanders).toEqual([]);
  });
});

describe('the deck in force on a picker', () => {
  const alpha = { file: 'a.cod', summary: { name: 'Alpha' }, commanders: [] } as unknown as DeckSelection;
  const beta = { file: 'b.cod', summary: { name: 'Beta' }, commanders: [] } as unknown as DeckSelection;

  it('becomes the one just read', () => {
    expect(settleDeck(null, alpha)).toEqual({ selection: alpha, problem: null, changed: true });
    expect(settleDeck(alpha, beta)).toEqual({ selection: beta, problem: null, changed: true });
  });

  it('stays, with the reason shown, when the new one cannot be used or the choice is cleared', () => {
    expect(settleDeck(alpha, new Error('The deck "Beta" has no cards to play.'))).toEqual({
      selection: alpha,
      problem: 'The deck "Beta" has no cards to play. Still using "Alpha".',
      changed: false,
    });
    expect(settleDeck(alpha, null)).toEqual({ selection: alpha, problem: 'A deck is needed. Still using "Alpha".', changed: false });
  });

  it('is nothing when there was nothing to fall back on', () => {
    expect(settleDeck(null, new Error('Broken.'))).toEqual({ selection: null, problem: 'Broken.', changed: false });
    expect(settleDeck(null, null)).toEqual({ selection: null, problem: null, changed: false });
  });
});

describe('deckProblem', () => {
  it('keeps the words of a deck that cannot be played', () => {
    expect(deckProblem(new DeckLoadError('The deck "X" has no cards.'))).toBe('The deck "X" has no cards.');
  });

  it('turns anything else into plain words, with no raw error in them', () => {
    const plain = 'That deck file cannot be read any more. Choose your Cockatrice folder again (reload this page, then choose the folder), then pick the deck.';
    for (const error of [new DOMException('x', 'NotReadableError'), new DOMException('y', 'NotFoundError'), new TypeError('boom'), 'odd']) {
      expect(deckProblem(error)).toBe(plain);
    }
  });
});
