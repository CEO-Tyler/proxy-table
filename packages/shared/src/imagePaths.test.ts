import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseCardDatabase } from './cockatriceXml.js';
import { customImageCandidates, imageFileName } from './imagePaths.js';

describe('imageFileName', () => {
  it('replaces every character Windows forbids in file names with _', () => {
    expect(imageFileName('Buzzer Beater: Final Possession')).toBe('Buzzer Beater_ Final Possession');
    expect(imageFileName('a<b>c:d"e/f\\g|h?i*j')).toBe('a_b_c_d_e_f_g_h_i_j');
  });

  it('leaves already-sanitized and ordinary names alone', () => {
    expect(imageFileName('Buzzer Beater_ Final Possession')).toBe('Buzzer Beater_ Final Possession');
    expect(imageFileName("Azura's Star")).toBe("Azura's Star");
    expect(imageFileName('Ajay Mitchell_ The Rising Star')).toBe('Ajay Mitchell_ The Rising Star');
  });
});

describe('customImageCandidates', () => {
  it('tries the flat folder first, with the sanitized file name', () => {
    const candidates = customImageCandidates('Buzzer Beater: Final Possession', 'Tyler');
    expect(candidates[0]).toBe('Tyler/Buzzer Beater_ Final Possession.jpg');
  });

  it('lists the formats in order jpg, png, jpeg, webp, flat form then nested form', () => {
    expect(customImageCandidates('Buzzer Beater: Final Possession', 'Tyler')).toEqual([
      'Tyler/Buzzer Beater_ Final Possession.jpg',
      'Tyler/Buzzer Beater_ Final Possession.png',
      'Tyler/Buzzer Beater_ Final Possession.jpeg',
      'Tyler/Buzzer Beater_ Final Possession.webp',
      'Tyler/Tyler/Buzzer Beater_ Final Possession.jpg',
      'Tyler/Tyler/Buzzer Beater_ Final Possession.png',
      'Tyler/Tyler/Buzzer Beater_ Final Possession.jpeg',
      'Tyler/Tyler/Buzzer Beater_ Final Possession.webp',
    ]);
  });

  it("includes the nested png path used by Caelan's art", () => {
    const candidates = customImageCandidates('Aela the Huntress', 'Caelan');
    expect(candidates).toContain('Caelan/Caelan/Aela the Huntress.png');
    expect(candidates).toContain('Caelan/Aela the Huntress.png');
  });

  it('keeps a name that is already sanitized on disk the same', () => {
    expect(customImageCandidates('Buzzer Beater_ Final Possession', 'Tyler')).toEqual(
      customImageCandidates('Buzzer Beater: Final Possession', 'Tyler'),
    );
  });

  it('keeps trailing spaces in the name, as the art files on disk have them', () => {
    expect(customImageCandidates('Sol Ring  ', 'Tyler')[0]).toBe('Tyler/Sol Ring  .jpg');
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

  for (const set of ['Tyler', 'Luke', 'Caelan']) {
    it(`finds an image on disk for every ${set} card`, () => {
      const cards = parseCardDatabase(readFileSync(join(dir, 'customsets', `${set}.xml`), 'utf8'));
      const missing = cards
        .filter((card) => !customImageCandidates(card.name, set).some((rel) => existsSync(join(customPics, ...rel.split('/')))))
        .map((card) => card.name);
      expect(missing).toEqual([]);
    });
  }

  it('has the custom pics folder layout the candidates assume', () => {
    expect(readdirSync(customPics).sort()).toEqual(['Caelan', 'Luke', 'Tyler']);
  });
});
