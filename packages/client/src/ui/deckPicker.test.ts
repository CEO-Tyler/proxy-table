// The deck picker: what the player is told when a deck cannot be read.
import { describe, expect, it } from 'vitest';
import { DeckLoadError } from '../data/cardIndex.js';
import { asFake } from '../testing/fakeDom.js';
import { byClass, deckIndex, SOLDIERS, settle, useFakeDom } from '../testing/tableKit.js';
import { DeckPicker } from './deckPicker.js';

useFakeDom();

/** The picker's text after the player picks Soldiers.cod and `load` runs. */
async function textAfterPicking(load: () => Promise<typeof SOLDIERS>): Promise<string> {
  const element = asFake(new DeckPicker(deckIndex(load), () => {}).element);
  const select = byClass(element, 'deck-select');
  select.value = 'Soldiers.cod';
  select.dispatch('change');
  await settle();
  return element.textContent;
}
const fails = (error: unknown) => () => {
  throw error;
};
const AGAIN = 'Choose your Cockatrice folder again';

describe('a deck that cannot be read', () => {
  it('tells a stale file (a folder chosen as a snapshot) to choose the folder again, without the raw error', async () => {
    const stale = new DOMException('The requested file could not be read, typically due to permission problems.', 'NotReadableError');
    const text = await textAfterPicking(fails(stale));
    expect(text).toContain(AGAIN);
    expect(text).not.toContain('NotReadableError');
    expect(text).not.toContain('permission problems');
  });

  it('does the same for a deck that is gone from the folder it was copied from', async () => {
    expect(await textAfterPicking(fails(new DOMException('could not be found', 'NotFoundError')))).toContain(AGAIN);
  });

  it('keeps the plain message of a deck that is simply empty', async () => {
    const text = await textAfterPicking(fails(new DeckLoadError('The deck "Soldiers.cod" has no cards.')));
    expect(text).toContain('The deck "Soldiers.cod" has no cards.');
    expect(text).not.toContain(AGAIN);
  });

  it('reads a good deck', async () => {
    expect(await textAfterPicking(async () => SOLDIERS)).toContain('3 cards.');
  });
});
