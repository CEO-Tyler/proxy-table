// "Attack <player>": an announcement only. It changes nothing on the table, so it has no undo entry.
export interface Attack {
  to: number;
}

/** The target seat, or why the declaration is refused. */
export function declareAttack(from: number, rawSeat: unknown, activeSeat: number, seats: number): Attack | { refused: string } {
  if (activeSeat !== from) return { refused: 'Only the active player declares attacks.' };
  if (typeof rawSeat !== 'number' || !Number.isInteger(rawSeat) || rawSeat < 0 || rawSeat >= seats || rawSeat === from) {
    return { refused: 'Attack another player at this table.' };
  }
  return { to: rawSeat };
}
