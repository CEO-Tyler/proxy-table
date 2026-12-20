// Turns an uploaded picture into a small data: URL: scaled to at most 1600 px and re-encoded until it
// fits. Nothing of the original file is sent, only the pixels drawn again.
import { isPlaymatImage, PLAYMAT_LIMITS } from '@proxytable/shared';

export const MAX_SIDE = 1600;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const MAX_SOURCE_PIXELS = 50_000_000;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];
const QUALITIES = [0.85, 0.72, 0.6, 0.48];

/** An error whose text is meant for the player. */
export class PlaymatError extends Error {}

export interface DecodedImage {
  width: number;
  height: number;
  /** A data: URL of the picture at this size, or null when the browser cannot write that type. */
  encode(width: number, height: number, type: 'image/webp' | 'image/jpeg', quality: number): string | null;
  close(): void;
}

export type Decoder = (file: Blob) => Promise<DecodedImage>;

const browserDecoder: Decoder = async (file) => {
  const bitmap = await createImageBitmap(file);
  return {
    width: bitmap.width,
    height: bitmap.height,
    encode(width, height, type, quality) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) return null;
      // Transparency would turn black in JPEG; the table's felt colour reads better.
      context.fillStyle = '#1c242e';
      context.fillRect(0, 0, width, height);
      context.drawImage(bitmap, 0, 0, width, height);
      const url = canvas.toDataURL(type, quality);
      return url.startsWith(`data:${type};`) ? url : null;
    },
    close: () => bitmap.close(),
  };
};

export async function encodePlaymat(file: Blob, decode: Decoder = browserDecoder): Promise<string> {
  if (file.type !== '' && !ACCEPTED.includes(file.type)) throw new PlaymatError('Choose a PNG, JPG or WEBP picture.');
  if (file.size > MAX_FILE_BYTES) throw new PlaymatError('That file is larger than 20 MB. Choose a smaller picture.');
  const damaged = 'That picture could not be read; the file may be damaged.';
  const image = await decode(file).catch(() => {
    throw new PlaymatError(damaged);
  });
  try {
    const { width, height } = image;
    if (!(width >= 1 && height >= 1)) throw new PlaymatError(damaged);
    if (width * height > MAX_SOURCE_PIXELS) throw new PlaymatError('That picture has too many pixels. Scale it down first.');
    let scale = Math.min(1, MAX_SIDE / width, MAX_SIDE / height);
    for (let step = 0; step < 6; step += 1, scale *= 0.75) {
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      for (const quality of QUALITIES) {
        const url = image.encode(w, h, 'image/webp', quality) ?? image.encode(w, h, 'image/jpeg', quality);
        if (url !== null && isPlaymatImage(url)) return url;
      }
    }
    throw new PlaymatError(`That picture could not be made smaller than ${PLAYMAT_LIMITS.maxImageBytes / 1024} KB.`);
  } finally {
    image.close();
  }
}
