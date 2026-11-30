import { afterAll, describe, expect, it, mock } from 'bun:test';

const PHOTO_KEY = 'retop_photo_key_21BCE1234';
const idb = new Map<string, any>([[PHOTO_KEY, new Uint8Array([1, 2, 3])]]);
const storageWrites: Record<string, any>[] = [];

mock.module('idb-keyval', () => ({
  get: async (key: string) => idb.get(key),
  entries: async () => [...idb.entries()],
  set: async (key: string, value: any) => {
    idb.set(key, value);
  },
  del: async (key: string) => {
    idb.delete(key);
  },
  clear: async () => idb.clear(),
}));

describe('photo key IndexedDB boundary', () => {
  let priorAborted: unknown;

  afterAll(() => {
    (window as any).__retopAborted = priorAborted;
    mock.restore();
    delete (globalThis as any).chrome;
  });

  it('does not copy the AES key into chrome.storage.local', async () => {
    (globalThis as any).chrome = {
      storage: {
        local: {
          set: (data: any, cb?: () => void) => {
            storageWrites.push(data);
            cb?.();
          },
        },
      },
    };
    localStorage.setItem('retop_idb_mirrored_at', '0');
    priorAborted = (window as any).__retopAborted;
    (window as any).__retopAborted = true;

    await import('../../content/dashboard');
    await Promise.resolve();

    expect(
      storageWrites.some((write) =>
        Object.keys(write).some((key) => key.startsWith('retop_photo_key_')),
      ),
    ).toBe(false);
    expect(JSON.stringify(storageWrites)).not.toContain(PHOTO_KEY);
  });
});
