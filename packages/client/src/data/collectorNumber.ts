/**
 * A collector number as a comparison key: letters lower-cased, leading zeros dropped from
 * the digits ("0017" and "17" are the same card; "17a" keeps its letter, "0" stays "0").
 * Decks and databases write the same number differently now and then.
 */
export function normalizeCollectorNumber(num: string): string {
  return num.trim().toLowerCase().replace(/^0+(?=\d)/, '');
}
