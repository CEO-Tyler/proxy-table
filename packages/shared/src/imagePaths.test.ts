import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCardDatabase } from './cockatriceXml.js';
import { customImageCandidates, imageFileName } from './imagePaths.js';

describe('imageFileName', () => {
  it('replaces every character Windows forbids in file names with _', () => {
    expect(imageFileName('Bridge Keeper: Final Crossing')).toBe('Bridge Keeper_ Final Crossing');
    expect(imageFileName('a<b>c:d"e/f\\g|h?i*j')).toBe('a_b_c_d_e_f_g_h_i_j');
  });

  it('leaves already-sanitized and ordinary names alone', () => {
    expect(imageFileName('Bridge Keeper_ Final Crossing')).toBe('Bridge Keeper_ Final Crossing');
    expect(imageFileName("Astra's Star")).toBe("Astra's Star");
    expect(imageFileName('Arlo Merritt_ The Rising Star')).toBe('Arlo Merritt_ The Rising Star');
  });
});

describe('customImageCandidates', () => {
  it('tries the flat folder first, with the sanitized file name', () => {
    const candidates = customImageCandidates('Bridge Keeper: Final Crossing', 'Tupelo');
    expect(candidates[0]).toBe('Tupelo/Bridge Keeper_ Final Crossing.jpg');
  });

  it('lists the formats in order jpg, png, jpeg, webp, flat form then nested form', () => {
    expect(customImageCandidates('Bridge Keeper: Final Crossing', 'Tupelo')).toEqual([
      'Tupelo/Bridge Keeper_ Final Crossing.jpg',
      'Tupelo/Bridge Keeper_ Final Crossing.png',
      'Tupelo/Bridge Keeper_ Final Crossing.jpeg',
      'Tupelo/Bridge Keeper_ Final Crossing.webp',
      'Tupelo/Tupelo/Bridge Keeper_ Final Crossing.jpg',
      'Tupelo/Tupelo/Bridge Keeper_ Final Crossing.png',
      'Tupelo/Tupelo/Bridge Keeper_ Final Crossing.jpeg',
      'Tupelo/Tupelo/Bridge Keeper_ Final Crossing.webp',
    ]);
  });

  it("includes the nested png path used by Aspen's art", () => {
    const candidates = customImageCandidates('Asha the Tracker', 'Aspen');
    expect(candidates).toContain('Aspen/Aspen/Asha the Tracker.png');
    expect(candidates).toContain('Aspen/Asha the Tracker.png');
  });

  it('keeps a name that is already sanitized on disk the same', () => {
    expect(customImageCandidates('Bridge Keeper_ Final Crossing', 'Tupelo')).toEqual(
      customImageCandidates('Bridge Keeper: Final Crossing', 'Tupelo'),
    );
  });

  it('keeps trailing spaces in the name, as the art files on disk have them', () => {
    expect(customImageCandidates('Sol Ring  ', 'Tupelo')[0]).toBe('Tupelo/Sol Ring  .jpg');
  });

  it('cannot escape the set folder through the card name or set name', () => {
    for (const path of customImageCandidates('../../etc/passwd', '..\\Evil')) {
      expect(path.split('/').every((part) => part !== '..')).toBe(true);
      expect(path).not.toContain('\\');
    }
  });
});

const cockatriceDir = process.env.COCKATRICE_DIR;

describe.skipIf(!cockatriceDir)('customImageCandidates: real Cockatrice art (COCKATRICE_DIR)', () => {
  const dir = cockatriceDir ?? '';
  const customPics = join(dir, 'pics', 'CUSTOM');

  for (const set of ['Tupelo', 'Maple', 'Aspen']) {
    it(`finds an image on disk for every ${set} card`, () => {
      const cards = parseCardDatabase(readFileSync(join(dir, 'customsets', `${set}.xml`), 'utf8'));
      const missing = cards
        .filter((card) => !customImageCandidates(card.name, set).some((rel) => existsSync(join(customPics, ...rel.split('/')))))
        .map((card) => card.name);
      expect(missing).toEqual([]);
    });
  }

  it('has the custom pics folder layout the candidates assume', () => {
    expect(readdirSync(customPics).sort()).toEqual(['Aspen', 'Maple', 'Tupelo']);
  });
});
