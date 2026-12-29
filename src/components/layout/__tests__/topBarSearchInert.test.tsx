import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TopBarSearch } from '../TopBarSearch';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;
let setOpen: (v: boolean) => void = () => {};

const Harness = () => {
  const [open, setOpenState] = useState(false);
  setOpen = setOpenState;
  return (
    <TopBarSearch
      currentView="dashboard"
      isOmniboxOpen={open}
      setIsOmniboxOpen={setOpenState}
      menuCategories={[]}
      pinnedLinks={[]}
      onNavigate={() => {}}
      onTogglePin={() => {}}
    />
  );
};

const mount = async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<Harness />);
  });
};

const open = async () => {
  await act(async () => setOpen(true));
};

beforeEach(() => {
  setOpen = () => {};
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
});

describe('closed omnibox cannot take focus', () => {
  it('makes the closed search subtree inert', async () => {
    await mount();
    const input = host.querySelector<HTMLInputElement>(
      'input[placeholder="Search"]',
    )!;

    expect(host.firstElementChild!.hasAttribute('inert')).toBe(true);
    expect(input.closest('[inert]')).not.toBeNull();
  });

  it('drops inert when the omnibox opens', async () => {
    await mount();
    await open();

    expect(host.firstElementChild!.hasAttribute('inert')).toBe(false);
  });
});
