import { beforeEach, describe, expect, it, mock } from 'bun:test';

// Model the storage tiers so a poisoned write is observable and removable.
const tiers: Record<string, any> = {};
mock.module('../storageAdapter', () => ({
  getStorageData: async (keys: string[]) =>
    Object.fromEntries(
      keys.filter((k) => tiers[k] !== undefined).map((k) => [k, tiers[k]]),
    ),
  setStorageData: async (data: Record<string, any>) => {
    Object.assign(tiers, data);
  },
  getAllStorageData: async () => ({ ...tiers }),
  removeStorageKeys: async (keys: string[]) => {
    keys.forEach((k) => delete tiers[k]);
  },
  clearAllStorage: async () => {
    for (const k of Object.keys(tiers)) delete tiers[k];
  },
}));

const { VTOPNetwork } = await import('../network');

const ACCOUNT = '24BDS0155';
const KEY = 'cache_parse_fixture';
const CACHE_KEY = `retop_cache_${ACCOUNT}_${KEY}`;
const HTML = '<html><body>' + 'x'.repeat(80) + '</body></html>';
const parseError = new Error('parser exploded');
const throwingParser = () => {
  throw parseError;
};

describe('fetchWithCache parse failures', () => {
  beforeEach(() => {
    for (const k of Object.keys(tiers)) delete tiers[k];
    localStorage.clear();
    localStorage.setItem('retop_active_user', ACCOUNT);
  });

  it('rethrows a parse failure and never caches the raw HTML', async () => {
    const network = new VTOPNetwork('csrf', ACCOUNT);

    await expect(
      network.fetchWithCache(
        KEY,
        async () => HTML,
        false,
        undefined,
        undefined,
        throwingParser,
      ),
    ).rejects.toBe(parseError);

    expect(tiers[CACHE_KEY]).toBeUndefined();
  });

  it('removes a cached raw value whose parser now fails and surfaces the error', async () => {
    tiers[CACHE_KEY] = { timestamp: Date.now(), data: HTML };
    const network = new VTOPNetwork('csrf', ACCOUNT);

    await expect(
      network.fetchWithCache(
        KEY,
        async () => HTML,
        false,
        undefined,
        undefined,
        throwingParser,
      ),
    ).rejects.toBe(parseError);

    expect(tiers[CACHE_KEY]).toBeUndefined();
  });
});
