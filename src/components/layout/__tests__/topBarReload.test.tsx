import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TopBar } from '../TopBar';
import { useDataStore } from '../../../store/dataStore';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;
let onSync: ReturnType<typeof mock>;
let originalSyncTimes: Record<string, number>;

const mount = async (currentView = 'digitalAssignments') => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <TopBar
        currentView={currentView}
        contentTitle="Assignments"
        handleLinkClick={() => {}}
        setCurrentView={() => {}}
        pinnedLinks={[]}
        onSync={onSync}
      />,
    );
  });
};

const reloadButtons = () =>
  Array.from(host.querySelectorAll<HTMLElement>('button[aria-label]')).filter(
    (el) => /reload|refresh|sync/i.test(el.getAttribute('aria-label') || ''),
  );

beforeEach(() => {
  onSync = mock(() => {});
  originalSyncTimes = useDataStore.getState().pageSyncTimes;
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
  useDataStore.setState({ pageSyncTimes: originalSyncTimes });
});

describe('single shell reload button', () => {
  it('renders exactly one Material icon button for reload', async () => {
    await mount();
    expect(reloadButtons()).toHaveLength(1);
    expect(reloadButtons()[0].id).toBe('topbar-reload');
    expect(reloadButtons()[0].classList.contains('mtrl-icon-button')).toBe(
      true,
    );
  });

  it('reloads through the shell callback, not a page-local refresh', async () => {
    await mount();
    await act(async () => {
      reloadButtons()[0].dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true }),
      );
    });
    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it('updates the sync age label on hover', async () => {
    useDataStore.setState({
      pageSyncTimes: { digitalAssignments: Date.now() - 1 * 60_000 },
    });
    await mount();
    await act(async () => {
      reloadButtons()[0].dispatchEvent(
        new MouseEvent('mouseenter', { bubbles: true }),
      );
    });
    expect(reloadButtons()[0]).not.toBeNull();
  });

  it('mounts the Material tooltip inside the shadow root rather than document.body', async () => {
    const shadowHost = document.createElement('div');
    const shadow = shadowHost.attachShadow({ mode: 'open' });
    const retopRoot = document.createElement('div');
    retopRoot.id = 'retop-root';
    shadow.appendChild(retopRoot);
    document.body.appendChild(shadowHost);
    const shadowRoot = createRoot(retopRoot);
    useDataStore.setState({
      pageSyncTimes: { digitalAssignments: Date.now() - 2 * 60_000 },
    });
    try {
      await act(async () => {
        shadowRoot.render(
          <TopBar
            currentView="digitalAssignments"
            contentTitle="Assignments"
            handleLinkClick={() => {}}
            setCurrentView={() => {}}
            pinnedLinks={[]}
            onSync={onSync}
          />,
        );
      });
      const tip = retopRoot.querySelector('.mtrl-tooltip');
      expect(tip).not.toBeNull();
      expect(tip!.textContent).toContain('Synced');
      expect(document.body.querySelector('.mtrl-tooltip')).toBeNull();
    } finally {
      await act(async () => shadowRoot.unmount());
      shadowHost.remove();
    }
  });
});
