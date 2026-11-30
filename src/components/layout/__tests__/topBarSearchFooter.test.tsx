import { afterEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TopBarSearch } from '../TopBarSearch';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
});

describe('omnibox footer hint', () => {
  it('uses a readable 13px type size', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <TopBarSearch
          currentView="dashboard"
          isOmniboxOpen
          setIsOmniboxOpen={() => {}}
          menuCategories={[]}
          pinnedLinks={[]}
          onNavigate={() => {}}
          onTogglePin={() => {}}
        />,
      );
    });

    const hint = Array.from(host.querySelectorAll('div')).find(
      (el) =>
        el.className.includes('text-center') &&
        el.className.includes('py-2') &&
        (el.textContent || '').includes('Enter'),
    );
    expect(hint).toBeDefined();
    expect(hint!.className).toContain('text-[13px]');
    expect(hint!.className).not.toContain('text-[10px]');
  });
});
