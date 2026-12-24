// Puts the equipped theme and card back on the app.
import { BACKS } from './content/backs.js';
import { SKIN_CSS } from './content/themeSkin.js';
import { THEMES } from './content/themes.js';
import { equipped, onWallet } from './wallet.js';

export const backUrl = (svg: string): string => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

export function cosmeticCss(themeId: string | undefined, backId: string | undefined): string {
  let css = '';
  const theme = THEMES.find((t) => t.id === themeId);
  if (theme) {
    const tokens = Object.entries(theme.tokens).map(([k, v]) => `${k}:${v};`).join('');
    css += `:root:root{${tokens}}body,.store-layer{background:${theme.backdrop},var(--pt-bg);background-attachment:fixed;}`;
    css += `.btn.accent:hover:not(:disabled),.mini.accent:hover:not(:disabled){filter:brightness(1.12);background-color:var(--pt-accent);border-color:var(--pt-accent);}`;
    css += SKIN_CSS;
  }
  const back = BACKS.find((b) => b.id === backId);
  if (back) css += `.card-back{background:${backUrl(back.svg)} center/100% 100%;border-color:${back.edge};}.card-back>span{display:none;}`;
  return css;
}

export function startCosmetics(doc: Document = document): void {
  const style = doc.createElement('style');
  style.id = 'pt-cosmetics';
  const apply = (): void => {
    style.textContent = cosmeticCss(equipped('theme')[0], equipped('back')[0]);
  };
  apply();
  // Appended to the body so it comes after every stylesheet in the head.
  doc.body.append(style);
  onWallet(apply);
}
