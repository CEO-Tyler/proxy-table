// The player's own screen: XP, chests and challenges. Opened from the main menu.
import { backupCard, button, challengeBoard, make, rewards, xpBar } from './ui.js';

export function openHub(root: HTMLElement, onClose: () => void): void {
  const page = make('div', 'pg-page');
  const head = make('div', 'pg-head');
  head.append(
    button('st-btn', '← Back', () => {
      page.remove();
      onClose();
    }),
    make('h1', '', 'XP & Challenges'),
    make('span'),
  );
  page.append(head, xpBar(), rewards(), challengeBoard(), backupCard());
  root.append(page);
}
