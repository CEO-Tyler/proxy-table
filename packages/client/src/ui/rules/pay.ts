// The pay window's sums: which symbols of a cost the mana floating in the pool already covers, so
// the window can show what is still owed. Display only: the game does the real payment (CR 601.2h).
import type { CostSymbol } from '@proxytable/shared';
import { symbolText } from './words.js';

export interface CostPip {
  /** The symbol without braces: "G", "2", "W/U". */
  text: string;
  /** For the pip's colour: a colour letter, C, H (hybrid), N (a number or X), O (other). */
  c: string;
  /** Mana in the pool covers it. */
  covered: boolean;
}

const pipOf = (text: string, covered: boolean): CostPip => ({
  text,
  c: /^[WUBRGC]$/.test(text) ? text : text.includes('/') ? 'H' : /^\d+$|^X$/.test(text) ? 'N' : 'O',
  covered,
});

/**
 * The cost's mana symbols, one pip each (generic mana one pip per mana), marked covered where the
 * pool can pay them: coloured and colourless symbols first, then generic mana from what is left.
 */
export function costPips(mana: readonly CostSymbol[] | undefined, pool: readonly string[]): CostPip[] {
  const left = [...pool];
  const take = (ok: (m: string) => boolean): boolean => {
    const at = left.findIndex(ok);
    if (at < 0) return false;
    left.splice(at, 1);
    return true;
  };
  const exact: (CostPip | null)[] = [];
  const symbols = mana ?? [];
  // Pass one: symbols that need a particular mana.
  for (const s of symbols) {
    const text = symbolText(s).replace(/[{}]/g, '');
    if (s.kind === 'generic' || s.kind === 'x') exact.push(null);
    else if (s.kind === 'color') exact.push(pipOf(text, take((m) => m === s.c)));
    else if (s.kind === 'colorless') exact.push(pipOf(text, take((m) => m === 'C')));
    else if (s.kind === 'hybrid') exact.push(pipOf(text, take((m) => (s.options as readonly unknown[]).includes(m))));
    else exact.push(pipOf(text, false));
  }
  // Pass two: generic mana takes whatever is left.
  const out: CostPip[] = [];
  symbols.forEach((s, i) => {
    const pip = exact[i];
    if (pip) out.push(pip);
    else if (s.kind === 'generic') {
      if (s.n > 6) out.push(pipOf(String(s.n), left.length >= s.n && left.splice(0, s.n).length === s.n));
      else for (let k = 0; k < s.n; k++) out.push(pipOf('1', take(() => true)));
    } else out.push(pipOf('X', false));
  });
  return out;
}
