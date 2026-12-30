import {
  get as idbGet,
  set as idbSet,
  del as idbDel,
  entries as idbEntries,
  clear as idbClear,
} from 'idb-keyval';

const parseStored = (val: any) => {
  if (val === undefined || val === null) return val;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
};

const hasRealIndexedDb = (): boolean =>
  typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function';

const hasIndexedDb = (): boolean => typeof indexedDB !== 'undefined';

const memoryCache = new Map<string, any>();
let changeListenerAttached = false;

const hasChromeStorage = (): boolean => {
  try {
    return (
      typeof chrome !== 'undefined' &&
      Boolean(chrome?.runtime?.id) &&
      Boolean(chrome.storage) &&
      Boolean(chrome.storage.local)
    );
  } catch {
    return false;
  }
};

const MAX_LOCALSTORAGE_CACHE_BYTES = 8192;

const ensureChangeListener = () => {
  if (changeListenerAttached || !hasChromeStorage()) return;
  try {
    if (chrome.storage?.onChanged?.addListener) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        for (const [k, change] of Object.entries(changes)) {
          if (change.newValue === undefined || change.newValue === null) {
            memoryCache.delete(k);
          } else {
            memoryCache.set(k, parseStored(change.newValue));
          }
        }
      });
      changeListenerAttached = true;
    }
  } catch {}
};

const isContextInvalidated = (e: any): boolean => {
  const msg = e?.message || String(e || '');
  return msg.toLowerCase().includes('extension context invalidated');
};

export const getStorageData = async (
  keys: string[],
): Promise<Record<string, any>> => {
  ensureChangeListener();
  const useChrome = hasChromeStorage();
  const useIdb = hasIndexedDb();
  const useL1 = useChrome || hasRealIndexedDb();
  const result: Record<string, any> = {};
  const uncachedKeys: string[] = [];

  // 0. Sub-microsecond in-process L1 cache hit (real browser/PWA runtimes;
  // kept coherent via chrome.storage.onChanged and write/remove/clear calls).
  if (useL1) {
    for (const k of keys) {
      if (memoryCache.has(k)) {
        result[k] = memoryCache.get(k);
      } else {
        uncachedKeys.push(k);
      }
    }
    if (uncachedKeys.length === 0) return result;
  } else {
    uncachedKeys.push(...keys);
  }

  // 1. Try reading from chrome.storage.local
  if (useChrome) {
    try {
      const items = await new Promise<Record<string, any>>((resolve) => {
        chrome.storage.local.get(uncachedKeys, (res) => {
          if (chrome.runtime?.lastError) {
            resolve({});
          } else {
            resolve(res || {});
          }
        });
      });
      for (const k of uncachedKeys) {
        if (items[k] !== undefined && items[k] !== null) {
          const parsed = parseStored(items[k]);
          result[k] = parsed;
          if (useL1) memoryCache.set(k, parsed);
        }
      }
    } catch (e: any) {
      if (!isContextInvalidated(e)) {
        console.warn('[Storage Adapter] chrome.storage.local read failed', e);
      }
    }
  }

  // 2. Check for any missing keys in IndexedDB
  const missingKeys = uncachedKeys.filter(
    (k) => result[k] === undefined || result[k] === null,
  );
  if (missingKeys.length > 0 && useIdb) {
    try {
      await Promise.all(
        missingKeys.map(async (key) => {
          try {
            const val = await idbGet(key);
            if (val !== undefined && val !== null) {
              const parsed = parseStored(val);
              result[key] = parsed;
              if (useL1) memoryCache.set(key, parsed);
              // Sync to chrome.storage.local if still active
              if (useChrome) {
                chrome.storage.local.set({ [key]: val }).catch(() => {});
              }
            }
          } catch {}
        }),
      );
    } catch (e: any) {
      if (!isContextInvalidated(e)) {
        console.warn('[Storage Adapter] IndexedDB read failed', e);
      }
    }
  }

  // 3. Fallback to localStorage for any remaining missing keys
  const stillMissing = uncachedKeys.filter(
    (k) => result[k] === undefined || result[k] === null,
  );
  if (stillMissing.length > 0 && typeof localStorage !== 'undefined') {
    for (const key of stillMissing) {
      try {
        const item = localStorage.getItem(key);
        if (item !== null) {
          result[key] = parseStored(item);
        }
      } catch {}
    }
  }

  return result;
};

export const setStorageData = async (
  data: Record<string, any>,
): Promise<void> => {
  ensureChangeListener();
  const useChrome = hasChromeStorage();
  const useIdb = hasIndexedDb();
  const useL1 = useChrome || hasRealIndexedDb();

  if (useL1) {
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined || v === null) memoryCache.delete(k);
      else memoryCache.set(k, v);
    }
  }

  // 1. Write to chrome.storage.local
  if (useChrome) {
    try {
      await new Promise<void>((resolve, reject) => {
        chrome.storage.local.set(data, () => {
          if (chrome.runtime?.lastError) reject(chrome.runtime.lastError);
          else resolve();
        });
      });
    } catch (e: any) {
      if (!isContextInvalidated(e)) {
        console.warn('[Storage Adapter] chrome.storage.local write failed', e);
      }
    }
  }

  // 2. Write to IndexedDB
  if (useIdb) {
    try {
      await Promise.all(
        Object.entries(data).map(([key, val]) => idbSet(key, val)),
      );
    } catch (e: any) {
      if (!isContextInvalidated(e)) {
        console.warn('[Storage Adapter] IndexedDB write failed', e);
      }
    }
  }

  // 3. Mirror non-cache and small cache keys to localStorage; skip large
  // retop_cache_* blobs (> 8 KB) when chrome.storage.local or IndexedDB is
  // already backing them so the 5 MB synchronous quota stays healthy.
  if (typeof localStorage !== 'undefined') {
    Object.entries(data).forEach(([k, v]) => {
      try {
        const serialized = typeof v === 'string' ? v : JSON.stringify(v);
        if (
          useL1 &&
          k.startsWith('retop_cache_') &&
          serialized.length > MAX_LOCALSTORAGE_CACHE_BYTES
        ) {
          return;
        }
        localStorage.setItem(k, serialized);
      } catch {}
    });
  }
};

export const getAllStorageData = async (): Promise<Record<string, any>> => {
  const result: Record<string, any> = {};

  // 1. Read from chrome.storage.local
  if (hasChromeStorage()) {
    try {
      const items = await new Promise<Record<string, any>>((resolve) => {
        chrome.storage.local.get(null, (res) => {
          if (chrome.runtime?.lastError) resolve({});
          else resolve(res || {});
        });
      });
      for (const [k, v] of Object.entries(items)) {
        result[k] = parseStored(v);
      }
    } catch (e: any) {
      if (!isContextInvalidated(e)) {
        console.warn(
          '[Storage Adapter] chrome.storage.local read all failed',
          e,
        );
      }
    }
  }

  // 2. Read from IndexedDB
  if (hasIndexedDb()) {
    try {
      const entries = await idbEntries();
      for (const [k, v] of entries) {
        if (result[String(k)] === undefined) {
          result[String(k)] = parseStored(v);
        }
      }
    } catch (e: any) {
      if (!isContextInvalidated(e)) {
        console.warn('[Storage Adapter] IndexedDB read all failed', e);
      }
    }
  }

  return result;
};

export const removeStorageKeys = async (keys: string[]): Promise<void> => {
  for (const k of keys) memoryCache.delete(k);
  if (hasChromeStorage()) {
    try {
      await new Promise<void>((resolve) => {
        chrome.storage.local.remove(keys, () => resolve());
      });
    } catch (e) {}
  }
  if (hasIndexedDb()) {
    try {
      await Promise.all(keys.map((k) => idbDel(k)));
    } catch (e) {}
  }
  if (typeof localStorage !== 'undefined') {
    keys.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {}
    });
  }
};

export const clearAllStorage = async (): Promise<void> => {
  memoryCache.clear();
  if (hasChromeStorage()) {
    try {
      await new Promise<void>((resolve) => {
        chrome.storage.local.clear(() => resolve());
      });
    } catch (e) {}
  }
  if (hasIndexedDb()) {
    try {
      await idbClear();
    } catch (e) {}
  }
};
