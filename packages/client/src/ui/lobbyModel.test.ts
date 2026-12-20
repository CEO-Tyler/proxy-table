import type { CardRef, DeckList, PlayerSummary, PlayerView } from '@proxytable/shared';
import { describe, expect, it } from 'vitest';
import { DeckLoadError, type IndexCard } from '../data/cardIndex.js';
import {
  commanderChoices,
  deckChoice,
  deckProblem,
  isRoomCode,
  randomRoomCode,
  roomCodeInput,
  seatRows,
  heldDeckNotice,
  selectDeck,
  settleDeck,
  shareHint,
  startState,
  statusMessage,
  summarizeDeck,
  type DeckSelection,
} from './lobbyModel.js';

const card = (name: string, typeLine: string, text = ''): IndexCard =>
  ({ name, typeLine, mainType: typeLine.split(' ').pop() ?? '', text, isCustom: true }) as IndexCard;

const CARDS = [
  card('Jace', 'Legendary Planeswalker — Jace'),
  card('Captain', 'Legendary Creature — Soldier'),
  card('Odd Land', 'Legendary Land'),
  card('Speaker', 'Artifact', 'Speaker can be your commander.'),
  card('Bear', 'Creature — Bear'),
  card('Plains', 'Basic Land — Plains'),
];
const index = { findCard: (ref: CardRef) => CARDS.find((c) => c.name === ref.name) };

type Line = [string, number, 'main' | 'side' | 'commander' | 'tokens'];
const deck = (lines: Line[], extra: Partial<DeckList> = {}): DeckList => ({
  name: 'My Deck',
  format: 'commander',
  entries: lines.map(([name, count, zone]) => ({ name, count, zone, set: 'S', num: '7' })),
  ...extra,
});
const ref = (name: string): CardRef => ({ name, set: 'S', num: '7' });

describe('summarizeDeck', () => {
  const summary = summarizeDeck(
    'My Deck.cod',
    deck([
      ['Bear', 2, 'main'],
      ['Jace', 1, 'commander'],
      ['Plains', 3, 'main'],
      ['Spirit', 1, 'tokens'],
      ['Sideboard Card', 1, 'side'],
    ]),
    index,
  );

  it('lists one ref per copy of the main and commander zones only', () => {
    expect(summary.cards).toEqual([ref('Bear'), ref('Bear'), ref('Jace'), ref('Plains'), ref('Plains'), ref('Plains')]);
  });

  it('sends only name, set and number', () => {
    for (const c of summary.cards) expect(Object.keys(c).sort()).toEqual(['name', 'num', 'set']);
  });

  it('takes the commanders from the commander zone', () => {
    expect(summary.commanderZone).toEqual([ref('Jace')]);
    expect(summary.name).toBe('My Deck');
    expect(summary.file).toBe('My Deck.cod');
  });

  it('prefills nothing when there is no commander zone', () => {
    expect(summarizeDeck('d.cod', deck([['Bear', 1, 'main']]), index).commanderZone).toEqual([]);
  });

  it('keeps cards this player does not have, and names them', () => {
    const s = summarizeDeck('d.cod', deck([['Mystery', 2, 'main'], ['Bear', 1, 'main']]), index);
    expect(s.cards).toHaveLength(3);
    expect(s.missing).toEqual(['Mystery']);
  });

  it('refuses a deck with nothing to play', () => {
    expect(() => summarizeDeck('d.cod', deck([]), index)).toThrow(DeckLoadError);
    expect(() => summarizeDeck('d.cod', deck([['Bird', 1, 'tokens'], ['Bear', 1, 'side']]), index)).toThrow(/no cards/i);
  });

  it('refuses more cards than the server takes', () => {
    expect(() => summarizeDeck('d.cod', deck([['Plains', 401, 'main']]), index)).toThrow(/400/);
    expect(() => summarizeDeck('d.cod', deck([['Plains', 1_000_000_000, 'main']]), index)).toThrow(/400/);
    expect(summarizeDeck('d.cod', deck([['Plains', 400, 'main']]), index).cards).toHaveLength(400);
  });
});

describe('commander choices', () => {
  const summary = summarizeDeck(
    'd.cod',
    deck(
      [
        ['Bear', 1, 'main'],
        ['Plains', 9, 'main'],
        ['Speaker', 1, 'main'],
        ['Odd Land', 1, 'main'],
        ['Captain', 1, 'main'],
        ['Jace', 1, 'main'],
      ],
      { bannerCard: 'Bear' },
    ),
    index,
  );

  it('offers every distinct card: the banner card and legends first, the rest after', () => {
    const { likely, rest } = commanderChoices(summary, []);
    expect(likely.map((c) => c.name)).toEqual(['Bear', 'Captain', 'Jace', 'Speaker']);
    expect(rest.map((c) => c.name)).toEqual(['Odd Land', 'Plains']);
  });

  it('leaves out what is already chosen', () => {
    const { likely } = commanderChoices(summary, [ref('Captain')]);
    expect(likely.map((c) => c.name)).toEqual(['Bear', 'Jace', 'Speaker']);
  });

  it('builds what is sent: the whole deck plus the chosen commanders', () => {
    expect(deckChoice(summary, [ref('Captain')])).toEqual({ cards: summary.cards, commanders: [ref('Captain')] });
    expect(deckChoice(summary, []).commanders).toEqual([]);
  });

  it('drops a commander that is not in the deck and keeps at most four', () => {
    const many = [ref('Nope'), ref('Captain'), ref('Jace'), ref('Bear'), ref('Speaker'), ref('Odd Land')];
    expect(deckChoice(summary, many).commanders.map((c) => c.name)).toEqual(['Captain', 'Jace', 'Bear', 'Speaker']);
  });
});

describe('room codes', () => {
  it('keeps what can be in a code and upper-cases it', () => {
    expect(roomCodeInput('ab1c-dEfg')).toBe('ABCD');
    expect(roomCodeInput('  q ')).toBe('Q');
  });

  it('accepts exactly four letters', () => {
    expect(['ABCD', 'abcd'].map(isRoomCode)).toEqual([true, true]);
    expect(['ABC', 'ABCDE', 'AB1D', ''].map(isRoomCode)).toEqual([false, false, false, false]);
  });

  it('generates four letters from the random source', () => {
    let n = 0;
    expect(randomRoomCode(() => n++)).toBe('ABCD');
    expect(randomRoomCode((max) => max - 1)).toBe('ZZZZ');
    for (let i = 0; i < 50; i++) expect(randomRoomCode()).toMatch(/^[A-Z]{4}$/);
  });
});

describe('the waiting room', () => {
  const player = (seat: number, name: string, hasDeck: boolean, connected = true): PlayerSummary =>
    ({ seat, name, hasDeck, connected }) as PlayerSummary;
  const view = (players: PlayerSummary[], seat = 0): PlayerView => ({ seat, started: false, players }) as PlayerView;

  it('lists who is seated, who is you, who is here and who has a deck', () => {
    expect(seatRows(view([player(0, 'Ann', true), player(1, 'Bob', false, false)], 1))).toEqual([
      { seat: 0, name: 'Ann', you: false, note: 'Deck ready', ready: true, offline: false },
      { seat: 1, name: 'Bob', you: true, note: 'Choosing a deck · disconnected', ready: false, offline: true },
    ]);
  });

  it('can start once everyone seated has a deck', () => {
    expect(startState(view([player(0, 'Ann', true), player(1, 'Bob', true)]))).toEqual({ canStart: true, text: 'Everyone is ready.' });
  });

  it('names who it is waiting for', () => {
    expect(startState(view([player(0, 'Ann', true), player(1, 'Bob', false), player(2, 'Cat', false)]))).toEqual({
      canStart: false,
      text: 'Waiting for a deck from Bob, Cat.',
    });
  });

  it('names disconnected seats and says they will be dealt in', () => {
    expect(startState(view([player(0, 'Ann', true), player(1, 'Bob', true, false)]))).toEqual({
      canStart: true,
      text: 'Bob is disconnected and will be dealt in if the game starts now.',
    });
    expect(startState(view([player(0, 'Ann', true), player(1, 'Bob', true, false), player(2, 'Cat', true, false)])).text).toBe(
      'Bob, Cat are disconnected and will be dealt in if the game starts now.',
    );
  });

  it('says a disconnected seat without a deck frees up by itself', () => {
    expect(startState(view([player(0, 'Ann', true), player(1, 'Bob', false, false)]))).toEqual({
      canStart: false,
      text: 'Waiting for a deck from Bob. Bob is disconnected; the seat frees up shortly if they do not return.',
    });
    expect(startState(view([player(0, 'Ann', false), player(1, 'Bob', true, false)])).text).toBe(
      'Waiting for a deck from Ann. Bob is disconnected and will be dealt in if the game starts now.',
    );
  });

  it('says so when the seat has a deck the picker cannot show', () => {
    const shown = {} as DeckSelection;
    expect(heldDeckNotice(view([player(0, 'Ann', true)]), null)).toBe(
      'Your seat still has the deck you chose earlier, which could not be read again here. It will be played unless you choose another.',
    );
    expect(heldDeckNotice(view([player(0, 'Ann', true)]), shown)).toBeNull();
    expect(heldDeckNotice(view([player(0, 'Ann', false)]), null)).toBeNull();
  });

  it('allows a solo test but says nobody can join afterwards', () => {
    const solo = startState(view([player(0, 'Ann', true)]));
    expect(solo.canStart).toBe(true);
    expect(solo.text).toMatch(/only one here/i);
  });
});

describe('the share hint', () => {
  it('gives the address the player used and the code', () => {
    expect(shareHint({ origin: 'http://192.168.1.66:8787', hostname: '192.168.1.66' }, 'ABCD')).toBe(
      'Friends open http://192.168.1.66:8787 and join room ABCD.',
    );
  });

  it('warns that a localhost address only works on this computer', () => {
    for (const hostname of ['localhost', '127.0.0.1', '[::1]']) {
      const hint = shareHint({ origin: `http://${hostname}:8787`, hostname }, 'ABCD');
      expect(hint).toContain('On your network');
      expect(hint).toContain('ABCD');
      expect(hint).not.toContain(`http://${hostname}`);
    }
  });
});

describe('connection status text', () => {
  it('is empty when all is well', () => {
    expect(statusMessage({ state: 'joined' })).toBeNull();
    expect(statusMessage({ state: 'closed' })).toBeNull();
  });

  it('explains every other state', () => {
    expect(statusMessage({ state: 'connecting' })).toBe('Connecting to the server…');
    expect(statusMessage({ state: 'waiting', delayMs: 4000, code: 1006 })).toBe('No connection to the server. Trying again in 4 s.');
    expect(statusMessage({ state: 'waiting', delayMs: 5000, code: 1008 })).toBe(
      'The server closed the connection (too much traffic). Trying again in 5 s.',
    );
    expect(statusMessage({ state: 'waiting', delayMs: 500, code: 1001 })).toBe('The server is shutting down. Trying again in 1 s.');
    expect(statusMessage({ state: 'taken-over' })).toBe(
      'This seat was opened in another tab or window, so this one has stopped. Nothing is lost.',
    );
    expect(statusMessage({ state: 'refused', text: 'The room is full.' })).toBe('The room is full.');
  });
});

describe('selectDeck', () => {
  const list = deck([
    ['Bear', 1, 'main'],
    ['Captain', 1, 'main'],
    ['Jace', 1, 'commander'],
  ]);
  const source = { ...index, loadDeck: async () => list };

  it('starts with the commanders of the Commander zone', async () => {
    const selection = await selectDeck(source, 'My Deck.cod');
    expect(selection.file).toBe('My Deck.cod');
    expect(selection.commanders).toEqual([ref('Jace')]);
  });

  it('keeps the commanders the player had chosen, including none', async () => {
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

  it('stays, with the reason shown, when the new one cannot be used', () => {
    expect(settleDeck(alpha, new Error('The deck "Beta" has no cards to play.'))).toEqual({
      selection: alpha,
      problem: 'The deck "Beta" has no cards to play. Still using "Alpha".',
      changed: false,
    });
  });

  it('stays when the player clears the choice', () => {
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
    for (const error of [new DOMException('x', 'NotReadableError'), new DOMException('y', 'NotFoundError'), new TypeError('boom'), 'odd']) {
      const text = deckProblem(error);
      expect(text).toBe('That deck file cannot be read any more. Choose your Cockatrice folder again (reload this page, then choose the folder), then pick the deck.');
    }
  });
});
