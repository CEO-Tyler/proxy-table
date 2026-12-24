// Puts the equipped theme and card back on the app.
import { BACKS } from './content/backs.js';
import { skinCss } from './content/themeSkin.js';
import { THEMES } from './content/themes.js';
import { mountScene, SCENE_CSS } from './themeStage.js';
import { equipped, onWallet } from './wallet.js';

export const backUrl = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

export function cosmeticCss(themeId: string | undefined, backId: string | undefined): string {
  let css = SCENE_CSS;
  const theme = THEMES.find((t) => t.id === themeId);
  if (theme) {
    const tokens = Object.entries(theme.tokens).map(([k, v]) => `${k}:${v};`).join('');
    css += `:root:root{${tokens}}${skinCss(theme.tier)}`;
  }
  const back = BACKS.find((b) => b.id === backId);
  if (back) css += `.card-back{background:${backUrl(back.svg)} center/100% 100%;border-color:${back.edge};}.card-back>span{display:none;}`;
  return css;
}

export function startCosmetics(doc: Document = document): void {
  const style = doc.createElement('style');
  style.id = 'pt-cosmetics';
  let shown: string | undefined;
  const apply = (): void => {
    const themeId = equipped('theme')[0];
    style.textContent = cosmeticCss(themeId, equipped('back')[0]);
    // The scene is only redrawn when the theme changes: a moving one would start over.
    if (themeId === shown) return;
    shown = themeId;
    doc.getElementById('pt-scene')?.remove();
    const theme = THEMES.find((t) => t.id === themeId);
    if (!theme) return;
    const holder = doc.createElement('div');
    holder.id = 'pt-scene';
    mountScene(holder, theme);
    doc.body.prepend(holder);
  };
  apply();
  // Appended to the body so it comes after every stylesheet in the head.
  doc.body.append(style);
  onWallet(apply);
}
