import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { md5 } from './md5.js';

const text = (s: string): Uint8Array => new TextEncoder().encode(s);

describe('md5', () => {
  it.each([
    ['', 'd41d8cd98f00b204e9800998ecf8427e'],
    ['a', '0cc175b9c0f1b6a831c399e269772661'],
    ['abc', '900150983cd24fb0d6963f7d28e17f72'],
    ['message digest', 'f96b697d7cb7938d525a2f31aaf161d0'],
    ['12345678901234567890123456789012345678901234567890123456789012345678901234567890', '57edf4a22be3c955ac49da2e2107b67a'],
  ])('the RFC 1321 test value of %j', (input, digest) => {
    expect(md5(text(input))).toBe(digest);
  });

  it('agrees with the platform at every length around the block edges, and on a large buffer', () => {
    const bytes = new Uint8Array(300_000);
    let seed = 12345;
    for (let i = 0; i < bytes.length; i++) bytes[i] = (seed = (seed * 1103515245 + 12345) & 0x7fffffff) >> 16;
    for (const length of [0, 1, 54, 55, 56, 57, 63, 64, 65, 119, 120, 121, 127, 128, 129, 1000, 65_536, 300_000]) {
      const part = bytes.subarray(7, 7 + Math.min(length, bytes.length - 7));
      expect(md5(part), String(length)).toBe(createHash('md5').update(part).digest('hex'));
    }
  });
});
