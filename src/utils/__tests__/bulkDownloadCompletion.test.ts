import { afterAll, describe, expect, it } from 'bun:test';

const changeListeners: ((delta: any) => void)[] = [];
let nextId = 0;
const emit = (delta: any) => {
  for (const listener of [...changeListeners]) listener(delta);
};
const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

// The worker registers its listeners at import time; give it a complete stub.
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

const { runPlannedDownloads } = await import('../../background');

afterAll(() => {
  delete (globalThis as any).chrome;
});

describe('bulk download result counting', () => {
  it('counts only completed downloads without errors', async () => {
    (globalThis as any).chrome = {
      runtime: { lastError: undefined },
      downloads: {
        download: (_options: any, cb: (id: number) => void) => cb(++nextId),
        onChanged: {
          addListener: (fn: any) => changeListeners.push(fn),
          removeListener: (fn: any) => {
            const idx = changeListeners.indexOf(fn);
            if (idx >= 0) changeListeners.splice(idx, 1);
          },
        },
      },
    };
    const plans = [1, 2, 3].map((n) => ({
      url: `https://vtop.vit.ac.in/download?fileId=${n}`,
      body: 'x=1',
      filename: `retop/file${n}.pdf`,
    }));

    const result = runPlannedDownloads(plans);
    await tick();
    emit({ id: 99, state: { current: 'complete' } });
    await tick();
    emit({ id: 1, state: { current: 'complete' } });
    await tick();
    emit({
      id: 2,
      state: { current: 'interrupted' },
      error: { current: 'SERVER_403' },
    });
    await tick();
    emit({ id: 3, error: { current: 'FILE_NOT_FOUND' } });

    expect(await result).toEqual({
      downloaded: 1,
      skipped: 2,
    });
    expect(changeListeners).toHaveLength(0);
  });
});
