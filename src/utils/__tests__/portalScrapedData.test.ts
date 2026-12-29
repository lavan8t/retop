import { afterAll, describe, expect, it, mock } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const store = new Map<string, any>();
mock.module('idb-keyval', () => ({
  get: async (key: string) => store.get(key),
  entries: async () => [...store.entries()],
  set: async (key: string, value: any) => {
    store.set(key, value);
  },
  del: async (key: string) => {
    store.delete(key);
  },
  clear: async () => store.clear(),
}));

const noop = () => {};
(globalThis as any).chrome = {
  runtime: {
    id: 'retop-test',
    lastError: undefined,
    onInstalled: { addListener: noop },
    onMessage: { addListener: noop },
    getManifest: () => ({ permissions: ['scripting'] }),
    getURL: (path: string) => `chrome-extension://retop-test/${path}`,
  },
  action: { onClicked: { addListener: noop } },
  storage: { local: { get: noop, set: noop, remove: noop } },
  downloads: { onChanged: { addListener: noop, removeListener: noop } },
};

const { portalScrapedDataHandler } = await import('../../background');

const send = (message: any, sender: any): Promise<any> =>
  new Promise((resolveResponse) => {
    portalScrapedDataHandler(message, sender, resolveResponse);
  });

const payload = (regNo: string, timestamp: number) => ({
  user: { regNo, name: regNo },
  regNo,
  lastAuthId: regNo,
  cachedUsers: [{ regNo }],
  timestamp,
});

const ownSender = {
  id: 'retop-test',
  url: 'https://vtop.vit.ac.in/vtop/content',
};

afterAll(() => {
  mock.restore();
  delete (globalThis as any).chrome;
});

describe('PORTAL_SCRAPED_DATA writer', () => {
  it('rejects other senders and keeps only the newest account snapshot', async () => {
    expect(
      await send({ payload: payload('21BCE0001', 1000) }, { id: 'evil' }),
    ).toEqual({ success: false });
    expect(store.has('retop_last_sync_payload')).toBe(false);

    expect(
      await send({ payload: payload('21BCE0001', 1000) }, ownSender),
    ).toEqual({ success: true });
    expect(store.get('retop_last_sync_payload').regNo).toBe('21BCE0001');
    expect(store.get('retop_last_sync_time')).toBe(1000);

    expect(
      await send({ payload: payload('21BCE9999', 900) }, ownSender),
    ).toEqual({ success: true });
    expect(store.get('retop_last_sync_payload').regNo).toBe('21BCE0001');
    expect(store.get('retop_last_sync_time')).toBe(1000);

    expect(
      await send({ payload: payload('21BCE9999', 2000) }, ownSender),
    ).toEqual({ success: true });
    expect(store.get('retop_last_sync_payload').regNo).toBe('21BCE9999');
    expect(store.get('retop_last_sync_time')).toBe(2000);
  });

  it('sends the registration number from the dashboard', () => {
    const app = readFileSync(
      resolve(import.meta.dir, '../../pages/app.tsx'),
      'utf-8',
    );
    const relay = app.slice(app.indexOf("action: 'PORTAL_SCRAPED_DATA'"));
    expect(relay.slice(0, 400)).toContain('regNo: currentReg');
  });
});
