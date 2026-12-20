// The Settings window. Features register a section; the window draws them in order.
import './settingsDialog.css';
import { h } from './dom.js';

export interface SettingsSection {
  id: string;
  title: string;
  /** Lower comes first. */
  order: number;
  /** Fill `body`. The returned function, if any, runs when the window closes. */
  render(body: HTMLElement): void | (() => void);
}

const sections = new Map<string, SettingsSection>();
let close: (() => void) | null = null;

export function registerSettingsSection(section: SettingsSection): void {
  sections.set(section.id, section);
}

export function isSettingsOpen(): boolean {
  return close !== null;
}

export function closeSettings(): void {
  close?.();
}

export function openSettings(): void {
  closeSettings();
  const cleanups: (() => void)[] = [];
  const body = h('div.settings-body');
  for (const section of [...sections.values()].sort((a, b) => a.order - b.order)) {
    const content = h('div.settings-content');
    body.append(h('section.settings-section', { dataset: { section: section.id } }, h('h3', null, section.title), content));
    const cleanup = section.render(content);
    if (cleanup) cleanups.push(cleanup);
  }
  if (sections.size === 0) body.append(h('p.muted', null, 'Nothing to set yet.'));
  const shut = h('button.btn.small', { type: 'button', onclick: () => closeSettings() }, 'Close');
  const panel = h('div.settings-panel', { role: 'dialog', ariaLabel: 'Settings' }, h('div.settings-head', null, h('h2', null, 'Settings'), shut), body);
  const backdrop = h('div.settings-backdrop', null, panel);
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) closeSettings();
  });
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') closeSettings();
  };
  document.addEventListener('keydown', onKey);
  document.body.append(backdrop);
  shut.focus();
  close = () => {
    close = null;
    document.removeEventListener('keydown', onKey);
    for (const c of cleanups) c();
    backdrop.remove();
  };
}

export function settingsButton(): HTMLButtonElement {
  return h('button.btn.ghost.small.settings-open', { type: 'button', title: 'Settings', onclick: () => openSettings() }, '⚙ Settings');
}
