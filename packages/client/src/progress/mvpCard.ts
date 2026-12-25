// The MVP's card as this player sees it: their own picture of it, wearing the frame and aura they
// gave it.
import { lookOf } from '@proxytable/shared';
import type { CardIndex } from '../data/cardIndex.js';
import { imageUrl } from '../data/imageResolver.js';
import { dress } from '../cosmetics/worn.js';
import { cardArt, ImageCache } from '../ui/cardFace.js';
import { h } from '../ui/dom.js';
import { profile } from './profile.js';

export function mvpCard(index: CardIndex): (name: string) => HTMLElement {
  return (name) => {
    const ref = { name, set: '', num: '' };
    const el = h('div.card', null, cardArt(ref, index.findCard(ref), new ImageCache((r) => imageUrl(index, r))));
    dress(el, lookOf(profile(), name));
    return el;
  };
}
