// Deep clone and stable hashing for plain JSON data.
//
// The engine copies the whole GameState once per action (copy-on-apply) and hashes it for the
// determinism tests and the loop guard. Both only work if state is plain JSON, so both refuse
// anything else loudly instead of silently dropping it the way JSON.stringify would.
//
// No structuredClone here: it is a host API (not in ES2022), and it would happily copy a Map.

/**
 * The path of the first value that is not plain JSON, with what is wrong with it, or null when
 * everything is. Rejected: undefined (also as a property value: the "missing or undefined?"
 * trap), functions, symbols, bigints, NaN and infinities, sparse arrays, and any object that is
 * not a plain object or an array (Map, Set, Date, class instances). Cycles are reported too.
 */
export function findNonJson(value: unknown, path = '$'): string | null {
  return walk(value, path, []);
}

function describe(value: unknown): string {
  return value === undefined ? 'undefined' : 'a ' + typeof value;
}

function protoProblem(obj: object): string | null {
  const proto: unknown = Object.getPrototypeOf(obj);
  if (proto === Object.prototype || proto === null) return null;
  const name = (proto as { constructor?: { name?: string } }).constructor?.name ?? 'object';
  return 'a ' + name + ', not a plain object';
}

function walk(value: unknown, path: string, parents: object[]): string | null {
  if (value === null) return null;
  switch (typeof value) {
    case 'string':
    case 'boolean':
      return null;
    case 'number':
      return Number.isFinite(value) ? null : path + ' is ' + String(value);
    case 'object':
      break;
    default:
      return path + ' is ' + describe(value);
  }
  const obj = value as object;
  if (parents.includes(obj)) return path + ' is a cycle';
  parents.push(obj);
  try {
    if (Array.isArray(obj)) {
      for (let i = 0; i < obj.length; i++) {
        if (!(i in obj)) return path + '[' + i + '] is a hole in a sparse array';
        const bad = walk(obj[i], path + '[' + i + ']', parents);
        if (bad !== null) return bad;
      }
      return null;
    }
    const proto = protoProblem(obj);
    if (proto !== null) return path + ' is ' + proto;
    if (Object.getOwnPropertySymbols(obj).length > 0) return path + ' has a symbol key';
    for (const key of Object.keys(obj)) {
      const bad = walk((obj as Record<string, unknown>)[key], path + '.' + key, parents);
      if (bad !== null) return bad;
    }
    return null;
  } finally {
    parents.pop();
  }
}

/** Throws when the value is not plain JSON; what names the value in the message. */
export function assertJson(value: unknown, what = 'value'): void {
  const bad = findNonJson(value);
  if (bad !== null) throw new Error(what + ' is not plain JSON: ' + bad);
}

/**
 * A deep copy of plain JSON data that shares nothing with the original. It throws on anything
 * that is not plain JSON (see findNonJson), so a Map or an undefined that slipped into the
 * state is caught at the next action instead of corrupting a replay.
 */
export function clone<T>(value: T): T {
  return copy(value, '$', 0) as T;
}

/** Deeper than any real state; reaching it means a cycle. */
const MAX_DEPTH = 200;

function copy(value: unknown, path: string, depth: number): unknown {
  if (value === null) return null;
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return value;
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new Error('clone: ' + path + ' is ' + String(value));
    return value;
  }
  if (type !== 'object') throw new Error('clone: ' + path + ' is ' + describe(value));
  if (depth > MAX_DEPTH) throw new Error('clone: ' + path + ' is nested too deep (a cycle?)');
  if (Array.isArray(value)) {
    const out = new Array<unknown>(value.length);
    for (let i = 0; i < value.length; i++) {
      if (!(i in value)) throw new Error('clone: ' + path + '[' + i + '] is a hole in a sparse array');
      out[i] = copy(value[i], path + '[' + i + ']', depth + 1);
    }
    return out;
  }
  const proto = protoProblem(value as object);
  if (proto !== null) throw new Error('clone: ' + path + ' is ' + proto);
  const out: Record<string, unknown> = {};
  const src = value as Record<string, unknown>;
  for (const key of Object.keys(src)) {
    out[key] = copy(src[key], path + '.' + key, depth + 1);
  }
  return out;
}

/**
 * The value as JSON text with object keys sorted, so two equal values give the same text
 * whatever order their keys were added in. Throws on non-JSON values.
 */
export function canonicalJson(value: unknown): string {
  const parts: string[] = [];
  canon(value, parts, '$', 0);
  return parts.join('');
}

function canon(value: unknown, out: string[], path: string, depth: number): void {
  if (value === null) {
    out.push('null');
    return;
  }
  const type = typeof value;
  if (type === 'string' || type === 'boolean') {
    out.push(JSON.stringify(value));
    return;
  }
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new Error('hash: ' + path + ' is ' + String(value));
    // -0 and 0 are the same JSON number.
    out.push(JSON.stringify(value === 0 ? 0 : value));
    return;
  }
  if (type !== 'object') throw new Error('hash: ' + path + ' is ' + describe(value));
  if (depth > MAX_DEPTH) throw new Error('hash: ' + path + ' is nested too deep (a cycle?)');
  if (Array.isArray(value)) {
    out.push('[');
    for (let i = 0; i < value.length; i++) {
      if (i > 0) out.push(',');
      canon(value[i], out, path + '[' + i + ']', depth + 1);
    }
    out.push(']');
    return;
  }
  const proto = protoProblem(value as object);
  if (proto !== null) throw new Error('hash: ' + path + ' is ' + proto);
  const src = value as Record<string, unknown>;
  out.push('{');
  let first = true;
  for (const key of Object.keys(src).sort()) {
    if (!first) out.push(',');
    first = false;
    out.push(JSON.stringify(key), ':');
    canon(src[key], out, path + '.' + key, depth + 1);
  }
  out.push('}');
}

/** A 64-bit hash of a string as 16 hex digits (two independent 32-bit mixes; not cryptographic). */
export function hashString(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/**
 * A stable hash of any plain JSON value, in practice a GameState: equal states give equal
 * hashes on every machine and run, whatever the key order. "Same seed and actions give the same
 * hash" is the determinism test. omit leaves out top-level keys.
 */
export function hashState(state: object, omit: readonly string[] = []): string {
  if (omit.length === 0) return hashString(canonicalJson(state));
  const kept: Record<string, unknown> = {};
  for (const key of Object.keys(state)) {
    if (!omit.includes(key)) kept[key] = (state as Record<string, unknown>)[key];
  }
  return hashString(canonicalJson(kept));
}

/**
 * Top-level GameState keys that change even when the board does not, left out by the loop
 * guard's hash (hashState(state, LOOP_HASH_OMIT)). A loop that makes new objects still never
 * repeats a hash, since ids and timestamps are new each time: the round cap is the real guard
 * (docs/RULES-ENGINE.md section 2.1).
 */
export const LOOP_HASH_OMIT: readonly string[] = ['v', 'events', 'eventSeq', 'triggerCursor'];
