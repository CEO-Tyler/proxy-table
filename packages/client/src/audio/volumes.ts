// Volume and mute per group, kept in preferences.
import { getPref, setPref } from '../prefs.js';
import type { GroupId, VolumeId } from './slots.js';

const KEY = 'audio.volumes';

export interface Volume {
  /** 0 to 100. */
  level: number;
  muted: boolean;
}

export function getVolume(id: VolumeId): Volume {
  const stored = getPref<Partial<Record<VolumeId, Partial<Volume>>>>(KEY, {})[id];
  const level = stored?.level;
  return {
    level: typeof level === 'number' && Number.isFinite(level) ? Math.max(0, Math.min(100, level)) : 70,
    muted: stored?.muted === true,
  };
}

export function setVolume(id: VolumeId, change: Partial<Volume>): void {
  setPref(KEY, { ...getPref<Record<string, unknown>>(KEY, {}), [id]: { ...getVolume(id), ...change } });
}

/** The gain, 0 to 1, for a sound of this group. */
export function gainFor(group: GroupId): number {
  const master = getVolume('master');
  const own = getVolume(group);
  return master.muted || own.muted ? 0 : (master.level / 100) * (own.level / 100);
}
