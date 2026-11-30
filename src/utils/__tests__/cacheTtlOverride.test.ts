import { beforeEach, describe, expect, it, mock } from 'bun:test';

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

const { getCachedDataWithTimestamp } = await import('../cache');
const { VTOPNetwork } = await import('../network');

const ACCOUNT = '24BDS0155';
const OLD = Date.now() - 31 * 24 * 60 * 60 * 1000;
const KEY = 'past_semester_fixture';
const CACHE_KEY = `retop_cache_${ACCOUNT}_${KEY}`;
const VALUE = { value: 'kept forever' };

describe('caller-supplied cache TTL', () => {
  beforeEach(() => {
    for (const k of Object.keys(tiers)) delete tiers[k];
    localStorage.clear();
    localStorage.setItem('retop_active_user', ACCOUNT);
    tiers[CACHE_KEY] = { timestamp: OLD, data: VALUE };
  });

  it('treats Infinity as no expiry while the default 30-day TTL still expires', async () => {
    expect(
      await getCachedDataWithTimestamp(`${ACCOUNT}_${KEY}`, Infinity),
    ).toEqual({ data: VALUE, timestamp: OLD });
    expect(await getCachedDataWithTimestamp(`${ACCOUNT}_${KEY}`)).toBeNull();
  });

  it('passes customExpiryMs through fetchWithCache so a stale past-semester read is not refetched', async () => {
    const fetcher = mock(async () => '<html>refetched</html>');
    const network = new VTOPNetwork('csrf', ACCOUNT);

    expect(await network.fetchWithCache(KEY, fetcher, false, Infinity)).toEqual(
      VALUE,
    );
    expect(fetcher).not.toHaveBeenCalled();
  });
});
