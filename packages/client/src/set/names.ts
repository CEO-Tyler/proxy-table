// What everything in the set is called.
import type { Slot, SetTheme } from './spec.js';

/** By tier: enough words that ten things make every name of that tier without repeating. */
const WORDS: readonly (readonly string[])[] = [
  ['Crayon', 'Wobbly', 'Fridge-Door'],
  ['Notebook', 'Homework'],
  ['Varsity'],
  ['Pixel'],
  ['Prime'],
  ['Mythic'],
];
const TOP: Record<SetTheme, string> = { hoops: 'Hall of Fame', scrolls: 'Daedric Artifact', usa: 'Monumental', magic: 'Planeswalker' };

export function nameOf(slot: Slot, motif: string): string {
  const words = slot.tier === 5 ? [TOP[slot.theme.id]] : WORDS[slot.tier]!;
  return `${words[Math.floor(slot.n / 10) % words.length]} ${motif}`;
}

export const QUALITY = [
  'Drawn in crayon by someone very proud.',
  'Doodled in the back of a notebook.',
  'Clean work from the school art room.',
  'Pure indie arcade.',
  'Big-budget and loud.',
  'Everything, all at once, in the highest detail we have.',
] as const;
