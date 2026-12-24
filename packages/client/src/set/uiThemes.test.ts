import { describe, expect, it } from 'vitest';
import { themePicture, themePieces, THEMES } from './uiThemes.js';

describe('UI themes', () => {
  it('has seventy to a theme, every one named apart', () => {
    expect(THEMES).toHaveLength(280);
    expect(new Set(THEMES.map((t) => t.name)).size).toBe(280);
    expect(new Set(THEMES.map((t) => t.id)).size).toBe(280);
  });

  it('draws every one, moving only at the top tier', () => {
    for (const theme of THEMES) {
      const picture = decodeURIComponent(themePicture(theme));
      expect(picture, theme.id).toContain('<svg');
      expect(picture, theme.id).not.toMatch(/NaN|undefined|Infinity/);
      const moving = themePieces(theme);
      expect(!!moving, theme.id).toBe(theme.tier === 5);
      for (const piece of moving ?? []) {
        expect(decodeURIComponent(piece.src), theme.id).not.toMatch(/NaN|undefined|Infinity/);
        expect(piece.box.w > 0 && piece.box.h > 0, theme.id).toBe(true);
      }
    }
  }, 120_000);
});
