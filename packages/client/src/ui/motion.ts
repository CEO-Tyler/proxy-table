// How much the table moves: Full (every transition, cards arriving and leaving), Minimal (only
// tapping and untapping, and highlights) or Off. Kept per browser; with nothing chosen it is Off for
// a device that asks for less motion and Full otherwise. Shown as a class on <body>, which the
// stylesheets read: `pt-motion-minimal` or `pt-motion-off` (none for Full).
import { getPref, onPref, setPref } from '../prefs.js';

export type MotionLevel = 'full' | 'minimal' | 'off';
export const MOTION_LEVELS: readonly MotionLevel[] = ['full', 'minimal', 'off'];
export const MOTION_PREF = 'motion';

export const MOTION_LABEL: Readonly<Record<MotionLevel, string>> = { full: 'Full', minimal: 'Minimal', off: 'Off' };
export const MOTION_HINT: Readonly<Record<MotionLevel, string>> = {
  full: 'Cards slide, turn, arrive and fade away as they leave.',
  minimal: 'Only tapping, untapping and highlights move.',
  off: 'Nothing moves.',
};

/** Whether the device asks for reduced motion (a system setting). */
export function prefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** The level chosen in this browser, or the device's default. */
export function motionLevel(): MotionLevel {
  const stored = getPref<string>(MOTION_PREF, '');
  if ((MOTION_LEVELS as readonly string[]).includes(stored)) return stored as MotionLevel;
  return prefersReducedMotion() ? 'off' : 'full';
}

/** Stores the level (null: back to the device's default). */
export function setMotionLevel(level: MotionLevel | null): void {
  setPref(MOTION_PREF, level ?? undefined);
}

type ClassTarget = { classList: { toggle(name: string, force?: boolean): boolean } };

function body(): ClassTarget | null {
  return typeof document === 'undefined' ? null : ((document.body as ClassTarget | null | undefined) ?? null);
}

/** Puts the level's class on <body>. */
export function applyMotion(target: ClassTarget | null = body()): void {
  if (!target) return;
  const level = motionLevel();
  target.classList.toggle('pt-motion-minimal', level === 'minimal');
  target.classList.toggle('pt-motion-off', level === 'off');
  // An explicit Full outranks the device's wish for less motion (theme.css honours that by default).
  target.classList.toggle('pt-motion-full', level === 'full');
}

/** Keeps <body> in step with the setting. Returns the function that stops it. */
export function watchMotion(target?: ClassTarget | null): () => void {
  const apply = (): void => (target === undefined ? applyMotion() : applyMotion(target));
  apply();
  return onPref(MOTION_PREF, apply);
}
