import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { AppDownloadCard } from '../home/AppDownloadCard';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const DISMISS_KEY = 'retop_app_promo_dismissed_v1';

let host: HTMLDivElement;
let root: Root | undefined;

const render = async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<AppDownloadCard />);
  });
};

beforeEach(() => {
  localStorage.clear();
  (window as any).__RETOP_OFFLINE__ = true;
  (globalThis as any).chrome = {
    runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
  };
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
  delete (window as any).__RETOP_OFFLINE__;
  delete (globalThis as any).chrome;
});

describe('AppDownloadCard', () => {
  it('shows inside retop and stays dismissed after the cross is clicked', async () => {
    await render();
    expect(host.textContent).toContain('Scan to get the app');

    const close = host.querySelector<HTMLButtonElement>(
      '[aria-label="Dismiss app download card"]',
    )!;
    await act(async () => close.click());

    expect(host.textContent).not.toContain('Scan to get the app');
    expect(localStorage.getItem(DISMISS_KEY)).toBe('1');

    if (root) await act(async () => root!.unmount());
    host.remove();

    await render();
    expect(host.textContent).not.toContain('Scan to get the app');
  });

  it('stays hidden outside retop', async () => {
    delete (window as any).__RETOP_OFFLINE__;
    await render();
    expect(host.textContent).not.toContain('Scan to get the app');
  });
});
