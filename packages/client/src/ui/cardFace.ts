// Card faces: the image when there is one, a text face built from the card data otherwise, and a
// plain back for hidden cards. Image results are cached here per card, because the resolver does
// not remember errors and a re-render must never reload or flicker an image.
import type { Card, CardRef } from '@proxytable/shared';
import { h, manaCostEl } from './dom.js';
import { refKey } from './viewModel.js';

export type ImageProvider = (ref: CardRef) => Promise<string | null>;

export interface ImageCacheOptions {
  /** The clock, in ms. Default: Date.now. */
  now?: () => number;
  /** How long a failed picture shows the text face before it is asked for again. Doubles on each failure, up to 5 minutes. Default 10 s. */
  retryAfterMs?: number;
}

const MAX_RETRY_WAIT_MS = 5 * 60 * 1000;

interface Result {
  url: string | null;
  /** Failures in a row; 0 once a picture loaded. */
  failures: number;
  /** For a null result: when it is asked for again. */
  retryAt: number;
}

export class ImageCache {
  private readonly results = new Map<string, Result>();
  private readonly pending = new Map<string, Promise<string | null>>();
  private readonly failures = new Map<string, number>();
  private readonly now: () => number;
  private readonly retryAfterMs: number;

  constructor(
    private readonly provider: ImageProvider,
    options: ImageCacheOptions = {},
  ) {
    this.now = options.now ?? (() => Date.now());
    this.retryAfterMs = options.retryAfterMs ?? 10_000;
  }

  /** A null result older than its wait is forgotten, so the card asks again. */
  private current(key: string): Result | undefined {
    const known = this.results.get(key);
    if (known && known.url === null && known.retryAt <= this.now()) {
      this.results.delete(key);
      return undefined;
    }
    return known;
  }

  private record(key: string, url: string | null): void {
    if (url !== null) {
      // Not a success yet: the <img> may still fail to load it (`markBroken`), so the count stays.
      this.results.set(key, { url, failures: this.failures.get(key) ?? 0, retryAt: 0 });
      return;
    }
    const failures = (this.failures.get(key) ?? 0) + 1;
    this.failures.set(key, failures);
    const wait = Math.min(MAX_RETRY_WAIT_MS, this.retryAfterMs * 2 ** Math.min(failures - 1, 20));
    this.results.set(key, { url: null, failures, retryAt: this.now() + wait });
  }

  /**
   * The known result: a URL, null (draw the text face), or undefined (not resolved yet, or a failed
   * one whose wait is over). A card that peeks undefined asks for the picture with `load`.
   */
  peek(ref: CardRef): string | null | undefined {
    return this.current(refKey(ref))?.url;
  }

  load(ref: CardRef): Promise<string | null> {
    const key = refKey(ref);
    const known = this.current(key);
    if (known) return Promise.resolve(known.url);
    let job = this.pending.get(key);
    if (!job) {
      job = this.provider(ref)
        .catch(() => null)
        .then((url) => {
          this.record(key, url);
          this.pending.delete(key);
          return url;
        });
      this.pending.set(key, job);
    }
    return job;
  }

  /** An <img> showed this picture: later failures start from the short wait again. */
  markLoaded(ref: CardRef): void {
    this.failures.delete(refKey(ref));
  }

  /** An <img> failed to load this URL: draw the text face, and try again after a wait. */
  markBroken(ref: CardRef): void {
    this.record(refKey(ref), null);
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
    img.onload = () => {
      face.remove();
      images.markLoaded(ref);
    };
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
