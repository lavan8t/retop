import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TopBarSearch, OMNIBOX_FOCUS_EVENT } from '../TopBarSearch';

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

const searchInput = () =>
  host.querySelector<HTMLInputElement>('input[placeholder="Search"]');

/** Let the focus retries (frames + timeouts) run. */
const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 120));
  });
};

const mount = async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<Harness />);
  });
};

/** Mirrors app.tsx: open state plus the dedicated focus event (Space). */
const pressSpace = async () => {
  await act(async () => {
    setOpen(true);
    window.dispatchEvent(new Event(OMNIBOX_FOCUS_EVENT));
  });
  await settle();
};

beforeEach(() => {
  setOpen = () => {};
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
});

describe('omnibox focus on open', () => {
  it('focuses the search input after the panel opens', async () => {
    await mount();
    const input = searchInput();
    expect(input).not.toBeNull();

    await pressSpace();

    expect(document.activeElement).toBe(input);
  });

  it('focuses again after an outside tap closes and Space reopens', async () => {
    await mount();
    const input = searchInput()!;
    await pressSpace();
    expect(document.activeElement).toBe(input);

    // Outside tap closes the panel; focus leaves the field.
    await act(async () => {
      document.body.dispatchEvent(
        new MouseEvent('mousedown', { bubbles: true, composed: true }),
      );
      setOpen(false);
      input.blur();
    });
    expect(document.activeElement).not.toBe(input);

    await pressSpace();

    expect(document.activeElement).toBe(input);
  });
});
