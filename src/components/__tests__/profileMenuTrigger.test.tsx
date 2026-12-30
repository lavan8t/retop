import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ProfileMenu } from '../profile-menu';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;
let onClose: ReturnType<typeof mock>;

const mount = async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <div>
        <button type="button" aria-label="Toggle profile menu">
          profile
        </button>
        <ProfileMenu
          userName="Student"
          userRegNo="21BCE0001"
          onNavigate={() => {}}
          onLogout={() => {}}
          onClose={onClose}
        />
      </div>,
    );
  });
};

const mousedown = async (target: Node) => {
  await act(async () => {
    target.dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true, composed: true }),
    );
  });
};

beforeEach(() => {
  onClose = mock(() => {});
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
});

describe('profile menu outside-click guard', () => {
  it('ignores mousedown on the aria-labelled top bar trigger', async () => {
    await mount();
    await mousedown(host.querySelector('[aria-label="Toggle profile menu"]')!);

    expect(onClose).not.toHaveBeenCalled();
  });

  it('still closes when the click is outside both menu and trigger', async () => {
    await mount();
    const outside = document.createElement('div');
    document.body.appendChild(outside);
    await mousedown(outside);

    expect(onClose).toHaveBeenCalledTimes(1);
    outside.remove();
  });

  it('recognizes the trigger through a shadow root boundary', async () => {
    const shadowHost = document.createElement('div');
    document.body.appendChild(shadowHost);
    const shadow = shadowHost.attachShadow({ mode: 'open' });
    const trigger = document.createElement('button');
    trigger.setAttribute('aria-label', 'Toggle profile menu');
    shadow.appendChild(trigger);

    await mount();
    await mousedown(trigger);

    expect(onClose).not.toHaveBeenCalled();
    shadowHost.remove();
  });

  it('never duplicates regNo when userName matches userRegNo', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ProfileMenu
          userName="24BDS0155"
          userRegNo="24BDS0155"
          onNavigate={() => {}}
          onLogout={() => {}}
          onClose={onClose}
        />,
      );
    });
    const matches = (host.textContent || '').match(/24BDS0155/g) || [];
    expect(matches).toHaveLength(1);
  });

  it('shows real name and regNo together and omits VTOP switch in favor of corner button', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => {
      root!.render(
        <ProfileMenu
          userName="Lavanbarath B"
          userRegNo="24BDS0155"
          onNavigate={() => {}}
          onLogout={() => {}}
          onClose={onClose}
        />,
      );
    });
    expect(host.textContent).toContain('Lavanbarath B');
    expect(host.textContent).toContain('24BDS0155');
    expect(host.textContent).not.toContain('VTOP');

    const settingsBtn = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Settings"]',
    )!;
    const logoutBtn = host.querySelector<HTMLButtonElement>(
      'button[aria-label="Log Out"]',
    )!;
    expect(settingsBtn).not.toBeNull();
    expect(logoutBtn).not.toBeNull();
    const row = settingsBtn.parentElement!;
    expect(row).toBe(logoutBtn.parentElement!);
    expect(row.className).toContain('flex-row');
    expect(row.querySelectorAll('button')).toHaveLength(2);
  });

  it('fires button clicks inside a closed shadow root without closing on mousedown', async () => {
    const shadowHost = document.createElement('div');
    document.body.appendChild(shadowHost);
    const shadow = shadowHost.attachShadow({ mode: 'closed' });
    const mountPoint = document.createElement('div');
    shadow.appendChild(mountPoint);

    const onNavigate = mock(() => {});
    const closedRoot = createRoot(mountPoint);
    try {
      await act(async () => {
        closedRoot.render(
          <ProfileMenu
            userName="Lavanbarath B"
            userRegNo="24BDS0155"
            onNavigate={onNavigate}
            onLogout={() => {}}
            onClose={onClose}
          />,
        );
      });

      const settingsBtn = mountPoint.querySelector<HTMLButtonElement>(
        'button[aria-label="Settings"]',
      )!;
      await act(async () => {
        settingsBtn.dispatchEvent(
          new MouseEvent('mousedown', { bubbles: true, composed: true }),
        );
      });
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => {
        settingsBtn.click();
      });
      expect(onNavigate).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => closedRoot.unmount());
      shadowHost.remove();
    }
  });
});
