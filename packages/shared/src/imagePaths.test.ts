import { describe, expect, it } from 'vitest';
import { customImageCandidates, imageFileName } from './imagePaths.js';
import { COCKATRICE_DIR, realData } from './testkit.js';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

describe('imageFileName', () => {
  it.each([
    ['Buzzer Beater: Final Possession', 'Buzzer Beater_ Final Possession'], // every character Windows forbids becomes _
    ['a<b>c:d"e/f\\g|h?i*j', 'a_b_c_d_e_f_g_h_i_j'],
    ['Buzzer Beater_ Final Possession', 'Buzzer Beater_ Final Possession'], // already sanitized
    ["Azura's Star", "Azura's Star"],
  ])('%s -> %s', (name, file) => {
    expect(imageFileName(name)).toBe(file);
  });
});

describe('customImageCandidates', () => {
  it('lists jpg, png, jpeg, webp, flat folder first then nested, with the sanitized name', () => {
    const base = 'Buzzer Beater_ Final Possession';
    const exts = ['jpg', 'png', 'jpeg', 'webp'];
    const expected = [...exts.map((e) => `Alpha/${base}.${e}`), ...exts.map((e) => `Alpha/Alpha/${base}.${e}`)];
    expect(customImageCandidates('Buzzer Beater: Final Possession', 'Alpha')).toEqual(expected);
    expect(customImageCandidates(base, 'Alpha')).toEqual(expected); // a name already sanitized on disk is the same
  });

  it('keeps trailing spaces in the name, as the art files on disk have them', () => {
    expect(customImageCandidates('Sol Ring  ', 'Alpha')[0]).toBe('Alpha/Sol Ring  .jpg');
  });

  it('tries the literal apostrophe first, then the _ form, with nothing else reordered', () => {
    const plain = customImageCandidates('Giants Camp', 'Alpha');
    expect(plain).toHaveLength(8);
    const candidates = customImageCandidates("Giant's Camp", 'Alpha');
    expect(candidates.slice(0, 8)).toEqual(plain.map((p) => p.replace('Giants Camp', "Giant's Camp")));
    expect(candidates.slice(8)).toEqual(plain.map((p) => p.replace('Giants Camp', 'Giant_s Camp')));
  });

  it('cannot escape the set folder through the card name or set name', () => {
    const cases: [string, string][] = [['..', 'Alpha'], ['.', 'Alpha'], ['...', 'Alpha'], ['../../etc/passwd', '..\\Evil']];
    for (const [name, set] of cases) {
      for (const path of customImageCandidates(name, set)) {
        expect(path.split('/').every((part) => part !== '..' && part !== '.'), path).toBe(true);
        expect(path).not.toContain('\\');
      }
    }
    expect(imageFileName('..')).not.toBe('..');
  });
});

/** Every picture file under pics/CUSTOM, one folder deep and two deep, as lowercase "a/b.jpg" paths. */
function listCustomPictures(customPics: string): { paths: Set<string>; files: string[] } {
  const paths = new Set<string>();
  const files: string[] = [];
  const walk = (rel: string, depth: number): void => {
    for (const entry of readdirSync(join(customPics, ...rel.split('/').filter(Boolean)), { withFileTypes: true })) {
      const next = rel === '' ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (depth < 2) walk(next, depth + 1);
      } else if (/\.(?:jpg|png|jpeg|webp)$/i.test(entry.name)) {
        paths.add(next.toLowerCase());
        files.push(entry.name);
      }
    }
  };
  walk('', 0);
  return { paths, files };
}

/** A name with the case and every punctuation difference removed, to spot a picture that is "the same name". */
const looseKey = (name: string): string => name.trim().toLowerCase().replace(/[^a-z0-9]/g, '');

describe.skipIf(!COCKATRICE_DIR)('customImageCandidates: real Cockatrice art (COCKATRICE_DIR)', () => {
  it('finds the picture for every custom card that has one, however its name is spelled on disk', (ctx) => {
    const customPics = realData.path('pics', 'CUSTOM');
    const folders = realData.has('pics', 'CUSTOM') ? readdirSync(customPics, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];
    const cards = realData.customCards();
    if (cards.length === 0 || folders.length === 0) return ctx.skip();
    const { paths, files } = listCustomPictures(customPics);
    const byLooseName = new Map<string, string[]>();
    for (const file of files) {
      const key = looseKey(file.replace(/\.[^.]+$/, ''));
      byLooseName.set(key, [...(byLooseName.get(key) ?? []), file]);
    }
    // Like the app: a card's picture may be in any custom folder, not only the one named like its set.
    const hasPicture = (name: string): boolean => folders.some((folder) => customImageCandidates(name, folder).some((rel) => paths.has(rel.toLowerCase())));

    const missing: string[] = [];
    const overlooked: string[] = [];
    let found = 0;
    for (const { card } of cards) {
      if (hasPicture(card.name)) found++;
      else if (byLooseName.has(looseKey(card.name))) overlooked.push(`${card.name} (file: ${byLooseName.get(looseKey(card.name))?.join(', ')})`);
      else missing.push(card.name);
    }
    expect(overlooked, 'a picture file exists under a spelling customImageCandidates does not try').toEqual([]);
    expect(found).toBeGreaterThan(0);
    // A card with no picture file is the player's data, not a bug (the app shows a text face): report it only.
    if (missing.length > 0) console.warn(`${missing.length} custom card(s) have no picture file in pics/CUSTOM: ${missing.join('; ')}`);
  });
});
