import type { VtopCampus } from './vtopClient';

export interface SavedCredentials {
  username: string;
  password: string;
}

const DATA_PREFIX = 'retop_saved_login_';
const KEY_PREFIX = 'retop_saved_login_key_';

const dataKey = (campus: VtopCampus) => `${DATA_PREFIX}${campus}`;
const keyStorageKey = (campus: VtopCampus) => `${KEY_PREFIX}${campus}`;

const toHex = (buf: ArrayBuffer | Uint8Array): string => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
};

const fromHex = (hex: string): Uint8Array => {
  if (!hex || hex.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(hex)) {
    throw new Error('Invalid hex');
  }
  const pairs = hex.match(/.{2}/g);
  if (!pairs) throw new Error('Invalid hex');
  return new Uint8Array(pairs.map((p) => parseInt(p, 16)));
};

const asArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
};

const hasExtensionStorage = (): boolean => {
  try {
    return (
      typeof chrome !== 'undefined' &&
      Boolean(chrome?.storage?.local) &&
      typeof chrome.storage.local.get === 'function' &&
      typeof chrome.storage.local.set === 'function' &&
      typeof chrome.storage.local.remove === 'function'
    );
  } catch {
    return false;
  }
};

const storageGet = (keys: string[]): Promise<Record<string, any>> =>
  new Promise((resolve) => {
    try {
      chrome.storage.local.get(keys, (items) => {
        if (chrome.runtime?.lastError) resolve({});
        else resolve(items || {});
      });
    } catch {
      resolve({});
    }
  });

const storageSet = (data: Record<string, any>): Promise<void> =>
  new Promise((resolve, reject) => {
    try {
      chrome.storage.local.set(data, () => {
        if (chrome.runtime?.lastError) reject(chrome.runtime.lastError);
        else resolve();
      });
    } catch (err) {
      reject(err);
    }
  });

const storageRemove = (keys: string[]): Promise<void> =>
  new Promise((resolve) => {
    try {
      chrome.storage.local.remove(keys, () => resolve());
    } catch {
      resolve();
    }
  });

const getOrCreateKey = async (
  campus: VtopCampus,
  create: boolean,
): Promise<CryptoKey | null> => {
  if (typeof crypto === 'undefined' || !crypto.subtle) return null;
  const k = keyStorageKey(campus);
  const res = await storageGet([k]);
  let rawHex = typeof res[k] === 'string' ? res[k] : '';
  if (!rawHex) {
    if (!create) return null;
    const raw = crypto.getRandomValues(new Uint8Array(32));
    rawHex = toHex(raw);
    await storageSet({ [k]: rawHex });
  }
  return crypto.subtle.importKey(
    'raw',
    asArrayBuffer(fromHex(rawHex)),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
};

/**
 * Stores per-campus login credentials exclusively in extension-isolated
 * chrome.storage.local (never localStorage, page IndexedDB, backups, or PWA
 * sync). AES-GCM encryption prevents raw plaintext in storage dumps; it is not
 * a barrier against someone with full access to the browser profile on disk.
 */
export async function saveCredentials(
  campus: VtopCampus,
  username: string,
  password: string,
): Promise<boolean> {
  if (!hasExtensionStorage() || !username || !password) return false;
  try {
    const key = await getOrCreateKey(campus, true);
    if (!key) return false;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const payload = JSON.stringify({ username, password });
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv: asArrayBuffer(iv) },
      key,
      asArrayBuffer(new TextEncoder().encode(payload)),
    );
    await storageSet({
      [dataKey(campus)]: `cred1_${toHex(iv)}_${toHex(encrypted)}`,
    });
    return true;
  } catch {
    return false;
  }
}

export async function loadSavedCredentials(
  campus: VtopCampus,
): Promise<SavedCredentials | null> {
  if (!hasExtensionStorage()) return null;
  try {
    const dk = dataKey(campus);
    const res = await storageGet([dk]);
    const envelope = res[dk];
    if (typeof envelope !== 'string' || !envelope.startsWith('cred1_')) {
      return null;
    }
    const parts = envelope.slice('cred1_'.length).split('_');
    if (parts.length !== 2) return null;
    const key = await getOrCreateKey(campus, false);
    if (!key) return null;
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: asArrayBuffer(fromHex(parts[0])) },
      key,
      asArrayBuffer(fromHex(parts[1])),
    );
    const parsed = JSON.parse(new TextDecoder().decode(plain));
    if (
      typeof parsed?.username === 'string' &&
      parsed.username &&
      typeof parsed?.password === 'string' &&
      parsed.password
    ) {
      return { username: parsed.username, password: parsed.password };
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearSavedCredentials(campus: VtopCampus): Promise<void> {
  if (!hasExtensionStorage()) return;
  await storageRemove([dataKey(campus), keyStorageKey(campus)]);
}
