// Puts a mat behind a battlefield as CSS backgrounds: the dimmer on top, the picture under it. The
// element's own background colour still shows around a "contain" picture.
import type { Playmat } from '@proxytable/shared';
import { presetUrl } from './presets.js';

/** What was last written, so a render does not hand the browser the same large string again. */
const painted = new WeakMap<HTMLElement, { mat: Playmat; dim: number }>();

/** `mat` must have passed parsePlaymat: its data goes into a CSS url(). */
export function paintMat(element: HTMLElement, mat: Playmat | null, dim: number): void {
  const last = painted.get(element);
  if (!mat) {
    if (!last) return;
    painted.delete(element);
    Object.assign(element.style, { backgroundImage: '', backgroundSize: '', backgroundPosition: '', backgroundRepeat: '' });
    return;
  }
  if (last && last.mat === mat && last.dim === dim) return;
  painted.set(element, { mat, dim });
  const url = mat.kind === 'preset' ? presetUrl(mat.id) : mat.data;
  const shade = `rgba(0, 0, 0, ${dim})`;
  Object.assign(element.style, {
    backgroundImage: `linear-gradient(${shade}, ${shade}), url("${url}")`,
    backgroundSize: `100% 100%, ${mat.fit}`,
    backgroundPosition: 'center, center',
    backgroundRepeat: 'no-repeat, no-repeat',
  });
}
