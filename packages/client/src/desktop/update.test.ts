import { describe, expect, it, vi } from 'vitest';
import { offerUpdate, type UpdateDeps, type UpdateView } from './update.js';

function view() {
  const shown: string[] = [];
  let install = (): void => {};
  let later = (): void => {};
  const v: UpdateView = {
    offer: (version, onInstall, onLater) => {
      shown.push(`offer ${version}`);
      install = onInstall;
      later = onLater;
    },
    working: (text) => void shown.push(text),
    failed: (text) => void shown.push(`failed: ${text}`),
    hide: () => void shown.push('hidden'),
  };
  return { v, shown, install: () => install(), later: () => later() };
}
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('the update prompt', () => {
  it('says nothing when this version is current, or when the check cannot be made', async () => {
    const a = view();
    await offerUpdate({ check: async () => null, restart: vi.fn() }, a.v);
    const b = view();
    await offerUpdate({ check: () => Promise.reject(new Error('offline')), restart: vi.fn() }, b.v);
    expect([a.shown, b.shown]).toEqual([[], []]);
  });

  it('offers a newer version and installs nothing until asked; Later hides it', async () => {
    const install = vi.fn(async () => {});
    const deps: UpdateDeps = { check: async () => ({ version: '0.2.0', install }), restart: vi.fn(async () => {}) };
    const ui = view();
    await offerUpdate(deps, ui.v);
    expect(ui.shown).toEqual(['offer 0.2.0']);
    expect(install).not.toHaveBeenCalled();
    ui.later();
    expect(ui.shown.at(-1)).toBe('hidden');
    expect(install).not.toHaveBeenCalled();
  });

  it('downloads, installs and restarts when asked, once', async () => {
    const install = vi.fn(async () => {});
    const restart = vi.fn(async () => {});
    const ui = view();
    await offerUpdate({ check: async () => ({ version: '0.2.0', install }), restart }, ui.v);
    ui.install();
    ui.install();
    await settle();
    expect(install).toHaveBeenCalledTimes(1);
    expect(restart).toHaveBeenCalledTimes(1);
    expect(ui.shown).toEqual(['offer 0.2.0', 'Downloading version 0.2.0…', 'Restarting…']);
  });

  it('says so when the install fails, does not restart, and can be tried again', async () => {
    const install = vi.fn().mockRejectedValueOnce(new Error('signature mismatch')).mockResolvedValue(undefined);
    const restart = vi.fn(async () => {});
    const ui = view();
    await offerUpdate({ check: async () => ({ version: '0.2.0', install }), restart }, ui.v);
    ui.install();
    await settle();
    expect(ui.shown.at(-1)).toContain('failed: The update did not install (signature mismatch)');
    expect(restart).not.toHaveBeenCalled();
    ui.install();
    await settle();
    expect(restart).toHaveBeenCalledTimes(1);
  });
});
