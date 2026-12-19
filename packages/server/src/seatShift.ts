// Freeing a seat renumbers the ones after it. Pure, because game.ts also runs in the browser demo.

/** Drops entry `seat` from a seat-keyed map and moves every later seat's entry down by one. */
export function closeGap<T>(bySeat: Map<number, T>, seat: number): void {
  bySeat.delete(seat);
  const later = [...bySeat.keys()].filter((s) => s > seat).sort((a, b) => a - b);
  for (const s of later) {
    bySeat.set(s - 1, bySeat.get(s)!);
    bySeat.delete(s);
  }
}
