// The log of a rules room, made readable: the engine writes a line for every step of every turn and
// for every land tapped for mana. Those stay in the log; by default they fold into one heading per
// turn, and "Every step" shows them again. Pure.

/** "Turn 4 (Ann): first main phase." */
const STEP = /^Turn (\d+) \((.+)\): ([a-z -]+)\.$/;
/** "Plains becomes tapped.", "Ann adds {W}{G}." (no colon, so never a chat line). */
const DETAIL = /^[^:]+ (becomes tapped|becomes untapped|adds (\{[^}]+\})+)\.$/;

export interface LogEntry {
  text: string;
  /** turn: a heading for a new turn; detail: a step or mana line, shown only with every step. */
  kind: 'line' | 'turn' | 'detail';
}

export function compactLog(log: readonly string[], everyStep: boolean): LogEntry[] {
  const out: LogEntry[] = [];
  let turn: string | null = null;
  for (const text of log) {
    const step = STEP.exec(text);
    if (step) {
      if (step[1] !== turn) {
        turn = step[1]!;
        out.push({ text: 'Turn ' + step[1] + ' · ' + step[2], kind: 'turn' });
      }
      if (everyStep) out.push({ text, kind: 'detail' });
      continue;
    }
    if (DETAIL.test(text)) {
      if (everyStep) out.push({ text, kind: 'detail' });
      continue;
    }
    out.push({ text, kind: 'line' });
  }
  return out;
}
