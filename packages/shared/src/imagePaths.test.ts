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

  it("tries both the literal apostrophe and the _ form, literal first, nothing else reordered", () => {
    const plain = customImageCandidates('Giants Camp', 'Luke');
    const candidates = customImageCandidates("Giant's Camp", 'Luke');
    expect(candidates).toHaveLength(plain.length * 2);
    expect(candidates.slice(0, plain.length)).toEqual(plain.map((p) => p.replace('Giants Camp', "Giant's Camp")));
    expect(candidates).toContain('Luke/Giant_s Camp.png');
    expect(candidates).toContain('Luke/Luke/Giant_s Camp.jpg');
  });

  it('tries the _ form of a straight apostrophe', () => {
    expect(customImageCandidates("The '96 Bulls", 'Tyler')).toContain('Tyler/The _96 Bulls.jpg');
    expect(customImageCandidates("Shaquille O'Neal", 'Tyler')).toContain('Tyler/Shaquille O_Neal.png');
  });

  it('adds no extra candidates when the name has no apostrophe', () => {
    expect(customImageCandidates('Sol Ring', 'Tyler')).toHaveLength(8);
  });

  it('keeps a lone dot name inside the set folder', () => {
    for (const name of ['..', '.', '...']) {
      for (const path of customImageCandidates(name, 'Tyler')) expect(path.split('/').every((p) => p !== '..' && p !== '.')).toBe(true);
    }
    expect(imageFileName('..')).not.toBe('..');
  });

  it('cannot escape the set folder through the card name or set name', () => {
    for (const path of customImageCandidates('../../etc/passwd', '..\\Evil')) {
      expect(path.split('/').every((part) => part !== '..')).toBe(true);
      expect(path).not.toContain('\\');
    }
  });
});

const cockatriceDir = process.env.COCKATRICE_DIR;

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

describe.skipIf(!cockatriceDir)('customImageCandidates: real Cockatrice art (COCKATRICE_DIR)', () => {
  const dir = cockatriceDir ?? '';
  const customPics = join(dir, 'pics', 'CUSTOM');
  const setFiles = (): string[] => {
    const folder = join(dir, 'customsets');
    return existsSync(folder) ? readdirSync(folder).filter((f) => f.toLowerCase().endsWith('.xml')).sort() : [];
  };
  const picFolders = (): string[] =>
    existsSync(customPics) ? readdirSync(customPics, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];

  it('finds the picture for every custom card that has one, however its name is spelled on disk', (ctx) => {
    const folders = picFolders();
    if (setFiles().length === 0 || folders.length === 0) return ctx.skip();
    const { paths, files } = listCustomPictures(customPics);
    const byLooseName = new Map<string, string[]>();
    for (const file of files) {
      const key = looseKey(file.replace(/\.[^.]+$/, ''));
      byLooseName.set(key, [...(byLooseName.get(key) ?? []), file]);
    }
    // Like the app: a card's picture may be in any custom folder, not only the one named like its set.
    const hasPicture = (name: string): boolean =>
      folders.some((folder) => customImageCandidates(name, folder).some((rel) => paths.has(rel.toLowerCase())));

    const missing: string[] = [];
    const overlooked: string[] = [];
    let found = 0;
    for (const file of setFiles()) {
      for (const card of parseCardDatabase(readFileSync(join(dir, 'customsets', file), 'utf8'))) {
        if (hasPicture(card.name)) {
          found++;
        } else if (byLooseName.has(looseKey(card.name))) {
          // A file with this name exists but the candidate list does not reach it: a bug here.
          overlooked.push(`${card.name} (file: ${byLooseName.get(looseKey(card.name))?.join(', ')})`);
        } else {
          missing.push(card.name);
        }
      }
    }
    expect(overlooked, 'a picture file exists under a spelling customImageCandidates does not try').toEqual([]);
    expect(found).toBeGreaterThan(0);
    // A card with no picture file at all is the player's data, not a bug: the app shows its text face.
    // It is reported by name rather than failing the run.
    if (missing.length > 0) {
      console.warn(`${missing.length} custom card(s) have no picture file in pics/CUSTOM (the app shows a text face): ${missing.join('; ')}`);
    }
  });
});
