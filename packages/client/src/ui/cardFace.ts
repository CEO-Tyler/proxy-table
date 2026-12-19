// Card faces: the image when there is one, a text face built from the card data otherwise, and a
// plain back for hidden cards. Image results are cached here per card, because the resolver does
// not remember errors and a re-render must never reload or flicker an image.
import type { Card, CardRef } from '@proxytable/shared';
import { h, manaCostEl } from './dom.js';
import { refKey } from './viewModel.js';

export type ImageProvider = (ref: CardRef) => Promise<string | null>;

export class ImageCache {
  private readonly results = new Map<string, string | null>();
  private readonly pending = new Map<string, Promise<string | null>>();

  constructor(private readonly provider: ImageProvider) {}

  /** The known result: a URL, null (draw the text face), or undefined (not resolved yet). */
  peek(ref: CardRef): string | null | undefined {
    return this.results.get(refKey(ref));
  }

  load(ref: CardRef): Promise<string | null> {
    const key = refKey(ref);
    if (this.results.has(key)) return Promise.resolve(this.results.get(key) ?? null);
    let job = this.pending.get(key);
    if (!job) {
      job = this.provider(ref)
        .catch(() => null)
        .then((url) => {
          this.results.set(key, url);
          this.pending.delete(key);
          return url;
        });
      this.pending.set(key, job);
    }
    return job;
  }

  /** An <img> failed to load this URL: draw the text face from now on. */
  markBroken(ref: CardRef): void {
    this.results.set(refKey(ref), null);
  }
}

/** A face drawn from card data: name, cost, type, rules text, P/T. */
export function textFace(data: Card | undefined, ref: CardRef): HTMLElement {
  const stats = data?.pt ?? (data?.loyalty ? `◆${data.loyalty}` : '');
  return h(
    'div.text-face',
    null,
    h('div.tf-head', null, h('span.tf-name', null, data?.name ?? ref.name), data?.manaCost ? manaCostEl(data.manaCost) : null),
    h('div.tf-type', null, data?.typeLine ?? (data ? '' : 'Unknown card')),
    h('div.tf-text', null, data?.text ?? ''),
    stats ? h('div.tf-pt', null, stats) : null,
  );
}

export function cardBack(): HTMLElement {
  return h('div.card-back', null, h('span', null, 'PT'));
}

/**
 * The art area for a known card: the cached image if there is one, else the text face, swapped
 * to the image once it resolves. A card missing from the index gets a "missing" tag.
 */
export function cardArt(ref: CardRef, data: Card | undefined, images: ImageCache, alt?: string): HTMLElement {
  const art = h('div.card-art');
  const face = textFace(data, ref);
  const showImage = (url: string): void => {
    const img = h('img', { alt: alt ?? data?.name ?? ref.name, draggable: false, decoding: 'async' });
    img.onerror = () => {
      images.markBroken(ref);
      img.remove();
      if (!face.isConnected) art.prepend(face);
    };
    img.onload = () => face.remove();
    img.src = url;
    art.prepend(img);
  };
  const known = images.peek(ref);
  if (typeof known === 'string') showImage(known);
  else {
    art.append(face);
    if (known === undefined) {
      void images.load(ref).then((url) => {
        if (url) showImage(url);
      });
    }
  }
  if (!data) art.append(h('div.missing-tag', { title: 'This card is not in your card database. Update your Cockatrice sets.' }, 'missing in your database'));
  return art;
}
