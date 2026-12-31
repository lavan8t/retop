import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  clearSavedCredentials,
  loadSavedCredentials,
  saveCredentials,
} from '../savedCredentials';
import { isPwaSyncKey } from '../pwaSyncAllowlist';

const originalChrome = (globalThis as any).chrome;

const installMockChromeStorage = () => {
  const store = new Map<string, any>();
  (globalThis as any).chrome = {
    runtime: { lastError: undefined },
    storage: {
      local: {
        get: (keys: string[], cb: (items: Record<string, any>) => void) => {
          const out: Record<string, any> = {};
          for (const k of keys) {
            if (store.has(k)) out[k] = store.get(k);
          }
          cb(out);
        },
        set: (items: Record<string, any>, cb?: () => void) => {
          for (const [k, v] of Object.entries(items)) store.set(k, v);
          cb?.();
        },
        remove: (keys: string[], cb?: () => void) => {
          for (const k of keys) store.delete(k);
          cb?.();
        },
      },
    },
  };
  return store;
};

beforeEach(() => {
  if (typeof localStorage !== 'undefined') localStorage.clear();
});

afterEach(() => {
  if (originalChrome === undefined) delete (globalThis as any).chrome;
  else (globalThis as any).chrome = originalChrome;
  if (typeof localStorage !== 'undefined') localStorage.clear();
});

describe('savedCredentials', () => {
  it('saves, loads, scopes by campus, and clears without plaintext or localStorage writes', async () => {
    const store = installMockChromeStorage();

    expect(
      await saveCredentials('vellore', 'MYUSER1234', 'SuperSecret1!'),
    ).toBe(true);
    expect(
      await saveCredentials('chennai', 'CCUSER5678', 'OtherSecret2@'),
    ).toBe(true);

    const rawValues = JSON.stringify(Array.from(store.entries()));
    expect(rawValues).not.toContain('SuperSecret1!');
    expect(rawValues).not.toContain('OtherSecret2@');
    if (typeof localStorage !== 'undefined') {
      expect(localStorage.length).toBe(0);
    }

    expect(await loadSavedCredentials('vellore')).toEqual({
      username: 'MYUSER1234',
      password: 'SuperSecret1!',
    });
    expect(await loadSavedCredentials('chennai')).toEqual({
      username: 'CCUSER5678',
      password: 'OtherSecret2@',
    });
    expect(await loadSavedCredentials('vitap')).toBeNull();

    await clearSavedCredentials('vellore');
    expect(await loadSavedCredentials('vellore')).toBeNull();
    expect(await loadSavedCredentials('chennai')).toEqual({
      username: 'CCUSER5678',
      password: 'OtherSecret2@',
    });
  });

  it('fails closed when chrome.storage.local is unavailable', async () => {
    delete (globalThis as any).chrome;
    expect(
      await saveCredentials('vellore', 'MYUSER1234', 'SuperSecret1!'),
    ).toBe(false);
    expect(await loadSavedCredentials('vellore')).toBeNull();
    if (typeof localStorage !== 'undefined') {
      expect(localStorage.length).toBe(0);
    }
  });

  it('is never allowed through the PWA sync allowlist', () => {
    expect(isPwaSyncKey('retop_saved_login_vellore')).toBe(false);
    expect(isPwaSyncKey('retop_saved_login_key_vellore')).toBe(false);
  });
});
