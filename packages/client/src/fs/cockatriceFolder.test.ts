import { describe, expect, it, vi } from 'vitest';
import { createMemoryStore } from '../data/kvStore.js';
import { asRealHandle, fakeDir, type FakeTree } from '../testing/fakeFs.js';
import {
  findDirectory,
  findEntry,
  forgetCockatriceFolder,
  hasRememberedFolder,
  listDirectory,
  NotCockatriceFolderError,
  pickCockatriceFolder,
  reopenCockatriceFolder,
  resolveCockatriceRoot,
} from './cockatriceFolder.js';

const COCKATRICE: FakeTree = { 'cards.xml': '<x/>', customsets: {}, decks: {}, pics: { CUSTOM: { Tupelo: {} } } };

describe('directory helpers', () => {
  it('lists a directory by exact name and finds entries case-insensitively', async () => {
    const dir = fakeDir({ 'Sol Ring  .jpg': 'x', Tupelo: {} });
    const listing = await listDirectory(dir);
    expect([...listing.keys()].sort()).toEqual(['Sol Ring  .jpg', 'Tupelo']);
    expect(findEntry(listing, 'tupelo')?.kind).toBe('directory');
    expect(findEntry(listing, 'Sol Ring  .jpg')?.kind).toBe('file');
    expect(findEntry(listing, 'Sol Ring.jpg')).toBeUndefined();
  });

  it('prefers an exact-case match over a case-insensitive one', async () => {
    const listing = await listDirectory(fakeDir({ a: 'lower', A: 'upper' }));
    expect(findEntry(listing, 'A')?.name).toBe('A');
    expect(findEntry(listing, 'a')?.name).toBe('a');
  });

  it('walks nested directories and returns null for a missing one', async () => {
    const dir = fakeDir(COCKATRICE);
    expect((await findDirectory(dir, 'pics', 'custom', 'Tupelo'))?.name).toBe('Tupelo');
    expect(await findDirectory(dir, 'pics', 'Nope')).toBeNull();
    expect(await findDirectory(dir, 'cards.xml')).toBeNull();
  });
});

describe('resolveCockatriceRoot', () => {
  it('accepts a Cockatrice data folder as is', async () => {
    const dir = fakeDir(COCKATRICE);
    expect(await resolveCockatriceRoot(dir)).toBe(dir);
  });

  it('descends into a child folder named Cockatrice', async () => {
    const dir = fakeDir({ Cockatrice: COCKATRICE, 'other.log': 'x' });
    expect((await resolveCockatriceRoot(dir)).name).toBe('Cockatrice');
  });

  it('rejects any other folder', async () => {
    await expect(resolveCockatriceRoot(fakeDir({ 'photo.jpg': 'x' }))).rejects.toBeInstanceOf(NotCockatriceFolderError);
  });
});

describe('pickCockatriceFolder and reopenCockatriceFolder', () => {
  function permissionHandle(initial: PermissionState, afterRequest: PermissionState = 'granted') {
    const handle = Object.assign(fakeDir(COCKATRICE, 'Cockatrice'), {
      queryPermission: vi.fn(async () => initial),
      requestPermission: vi.fn(async () => afterRequest),
    });
    return handle;
  }

  it('remembers the picked folder so a later visit can reopen it', async () => {
    const store = createMemoryStore();
    const handle = permissionHandle('granted');
    const picked = await pickCockatriceFolder({
      store,
      showDirectoryPicker: async () => asRealHandle(handle),
    });
    expect(picked).toBe(asRealHandle(handle));
    expect(await reopenCockatriceFolder({ store })).toBe(asRealHandle(handle));
  });

  it('opens the picker in read mode with a stable id', async () => {
    const showDirectoryPicker = vi.fn(async () => asRealHandle(permissionHandle('granted')));
    await pickCockatriceFolder({ store: createMemoryStore(), showDirectoryPicker });
    expect(showDirectoryPicker).toHaveBeenCalledWith({ id: 'cockatrice', mode: 'read' });
  });

  it('refuses, and does not remember, a folder that is not Cockatrice data', async () => {
    const store = createMemoryStore();
    await expect(
      pickCockatriceFolder({ store, showDirectoryPicker: async () => asRealHandle(fakeDir({ 'a.txt': 'x' })) }),
    ).rejects.toBeInstanceOf(NotCockatriceFolderError);
    expect(await reopenCockatriceFolder({ store })).toBeNull();
  });

  it('lets a cancelled picker reject untouched', async () => {
    const cancelled = new DOMException('The user aborted a request.', 'AbortError');
    await expect(
      pickCockatriceFolder({ store: createMemoryStore(), showDirectoryPicker: async () => Promise.reject(cancelled) }),
    ).rejects.toBe(cancelled);
  });

  it('returns null when nothing was remembered', async () => {
    expect(await reopenCockatriceFolder({ store: createMemoryStore() })).toBeNull();
  });

  it('asks for permission again when the remembered folder needs it, and returns null if refused', async () => {
    const store = createMemoryStore();
    const handle = permissionHandle('prompt', 'granted');
    await store.set('cockatrice-folder', handle);
    expect(await reopenCockatriceFolder({ store })).toBe(asRealHandle(handle));
    expect(handle.requestPermission).toHaveBeenCalledWith({ mode: 'read' });

    const refused = permissionHandle('prompt', 'denied');
    await store.set('cockatrice-folder', refused);
    expect(await reopenCockatriceFolder({ store })).toBeNull();
  });

  it('does not prompt when asked not to, and treats a prompt without a user gesture as not granted', async () => {
    const store = createMemoryStore();
    const handle = permissionHandle('prompt');
    await store.set('cockatrice-folder', handle);
    expect(await reopenCockatriceFolder({ store, prompt: false })).toBeNull();
    expect(handle.requestPermission).not.toHaveBeenCalled();

    handle.requestPermission.mockRejectedValueOnce(new DOMException('needs a user gesture', 'SecurityError'));
    expect(await reopenCockatriceFolder({ store })).toBeNull();
  });

  it('forgets the folder', async () => {
    const store = createMemoryStore();
    expect(await hasRememberedFolder({ store })).toBe(false);
    await store.set('cockatrice-folder', permissionHandle('granted'));
    expect(await hasRememberedFolder({ store })).toBe(true);
    await forgetCockatriceFolder({ store });
    expect(await hasRememberedFolder({ store })).toBe(false);
    expect(await reopenCockatriceFolder({ store })).toBeNull();
  });
});
