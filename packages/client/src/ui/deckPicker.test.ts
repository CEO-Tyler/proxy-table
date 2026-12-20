// The deck picker: what the player is told when a deck cannot be read.
import type { DeckList } from '@proxytable/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CardIndex } from '../data/cardIndex.js';
import { DeckLoadError } from '../data/cardIndex.js';
import { asFake, fakeGlobals } from '../testing/fakeDom.js';
import { DeckPicker } from './deckPicker.js';

beforeEach(() => {
  for (const [name, value] of Object.entries(fakeGlobals())) vi.stubGlobal(name, value);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const DECK: DeckList = { name: 'Soldiers', format: '', entries: [{ name: 'Plains', set: '', num: '', count: 3, zone: 'main' }] };

function pickerFor(loadDeck: () => Promise<DeckList>) {
  const index = {
    byName: new Map(),
    warnings: [],
    findCard: () => undefined,
    listDecks: async () => [{ file: 'Soldiers.cod', name: 'Soldiers' }],
    loadDeck,
  } as unknown as CardIndex;
  const picker = new DeckPicker(index, () => {});
  const element = asFake(picker.element);
  const pick = async (file: string) => {
    const select = element.find('deck list', (el) => el.className === 'deck-select');
    select.value = file;
    select.dispatch('change');
    await settle();
  };
  return { picker, element, pick };
}

describe('a deck that cannot be read', () => {
  it('tells a file that went stale (a folder chosen as a snapshot) to choose the folder again, without the raw error', async () => {
    const { element, pick } = pickerFor(() => {
      throw new DOMException('The requested file could not be read, typically due to permission problems that have occurred after a reference to a file was acquired.', 'NotReadableError');
    });
    await pick('Soldiers.cod');
    const text = element.textContent;
    expect(text).toContain('Choose your Cockatrice folder again');
    expect(text).not.toContain('NotReadableError');
    expect(text).not.toContain('permission problems');
  });

  it('does the same for a deck that is gone from the folder it was copied from', async () => {
    const { element, pick } = pickerFor(() => {
      throw new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError');
    });
    await pick('Soldiers.cod');
    expect(element.textContent).toContain('Choose your Cockatrice folder again');
  });

  it('keeps the plain message of a deck that is simply empty', async () => {
    const { element, pick } = pickerFor(() => {
      throw new DeckLoadError('The deck "Soldiers.cod" has no cards.');
    });
    await pick('Soldiers.cod');
    expect(element.textContent).toContain('The deck "Soldiers.cod" has no cards.');
    expect(element.textContent).not.toContain('Choose your Cockatrice folder again');
  });

  it('reads a good deck', async () => {
    const { element, pick } = pickerFor(async () => DECK);
    await pick('Soldiers.cod');
    expect(element.textContent).toContain('3 cards.');
  });
});
