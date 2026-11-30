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
          onLegacyToggle={() => {}}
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
});
