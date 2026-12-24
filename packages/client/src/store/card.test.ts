import { describe, expect, it } from 'vitest';
import { setPref } from '../prefs.js';
import { clearPreviewCard, previewCard } from './card.js';

describe('the preview card', () => {
  it('reads back a stored picture and nothing else', () => {
    clearPreviewCard();
    expect(previewCard()).toBeNull();
    setPref('store.card', 'data:image/jpeg;base64,AAAA');
    expect(previewCard()).toBe('data:image/jpeg;base64,AAAA');
    setPref('store.card', 'https://example.test/x.png');
    expect(previewCard()).toBeNull();
    clearPreviewCard();
    expect(previewCard()).toBeNull();
  });
});
