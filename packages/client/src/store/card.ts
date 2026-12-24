// The player's own card picture for previews. It is shrunk and kept in this browser; it is never
// sent anywhere.
import { getPref, onPref, setPref } from '../prefs.js';

const KEY = 'store.card';
const WIDTH = 400;

export const previewCard = (): string | null => {
  const value = getPref(KEY, '');
  return value.startsWith('data:image/') ? value : null;
};
export const onPreviewCard = (fn: () => void): (() => void) => onPref(KEY, fn);
export const clearPreviewCard = (): void => setPref(KEY, undefined);

/** Reads a chosen picture. Rejects what is not one. */
export async function usePreviewCard(file: Blob): Promise<void> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((done, fail) => {
      image.onload = done;
      image.onerror = () => fail(new Error('That file is not a picture this browser can read.'));
      image.src = url;
    });
    const scale = Math.min(1, WIDTH / image.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    setPref(KEY, canvas.toDataURL('image/jpeg', 0.86));
  } finally {
    URL.revokeObjectURL(url);
  }
}
