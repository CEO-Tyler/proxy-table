// Node 25 and later give every test a real global sessionStorage (and a localStorage that may or
// may not work). The client keeps a seat key and preferences there, so without this one test's
// room would still be remembered in the next. Node 22 has neither, and nothing here runs.
import { beforeEach } from 'vitest';

beforeEach(() => {
  for (const name of ['sessionStorage', 'localStorage'] as const) {
    try {
      (globalThis as { [k: string]: { clear?: () => void } | undefined })[name]?.clear?.();
    } catch {
      // A storage that refuses to be used holds nothing to clear.
    }
  }
});
