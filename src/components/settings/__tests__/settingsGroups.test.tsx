import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DefaultsSection } from '../DefaultsSection';
import { AppearanceSection } from '../AppearanceSection';
import { DEFAULT_SETTINGS } from '../../../utils/settings-store';

const COLORS = [
  { id: 'blue', hex: '#1B5299', label: 'Blue' },
  { id: 'red', hex: '#C01221', label: 'Red' },
  { id: 'green', hex: '#0F5223', label: 'Green' },
  { id: 'purple', hex: '#7D00B8', label: 'Purple' },
  { id: 'yellow', hex: '#F5B300', label: 'Yellow' },
  { id: 'grey', hex: '#808080', label: 'Monochrome' },
];

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('settings groups', () => {
  let host: HTMLDivElement;
  let root: Root | undefined;

  afterEach(async () => {
    if (root) await act(async () => root?.unmount());
    host?.remove();
    root = undefined;
  });

  it('uses segmented settings lists and keeps time format without date format', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    await act(async () => {
      root!.render(
        <DefaultsSection
          settings={DEFAULT_SETTINGS}
          updateSetting={() => {}}
        />,
      );
    });

    expect(host.querySelectorAll('.retop-settings-list')).toHaveLength(3);
    expect(
      host.querySelectorAll('.mtrl-button-group').length,
    ).toBeGreaterThanOrEqual(2);
    expect(host.textContent).not.toContain('Date Format Pattern');
    expect(host.textContent).toContain('Time Format');
    expect('dateFormat' in DEFAULT_SETTINGS).toBe(false);
  });

  it('uses app accent colors as selectable circles', async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    const updateSetting = mock(() => {});

    await act(async () => {
      root!.render(
        <AppearanceSection
          settings={DEFAULT_SETTINGS}
          updateSetting={updateSetting}
          handleThemeChange={() => {}}
          COLORS={COLORS}
        />,
      );
    });

    const radios = Array.from(host.querySelectorAll('button[role="radio"]'));
    expect(radios).toHaveLength(COLORS.length * 3);
    expect(radios[0].getAttribute('aria-label')).toBe('Blue');

    await act(async () => {
      radios[0].dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true }),
      );
    });
    expect(updateSetting).toHaveBeenCalledWith('accentColor', 'blue');
  });
});
