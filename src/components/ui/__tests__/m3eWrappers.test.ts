import { describe, expect, it, mock } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { DefaultsSection } from '../../settings/DefaultsSection';
import { FilterChips } from '../../home/FilterChips';
import { DEFAULT_SETTINGS } from '../../../utils/settings-store';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const root = resolve(import.meta.dir, '../../../..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

describe('material shared control wrappers', () => {
  it('MaterialSwitch delegates to MtrlSwitch without redrawing the track', () => {
    const source = read('src/components/MaterialSwitch.tsx');
    expect(source).toContain('<MtrlSwitch');
    expect(source).toContain('selected={selected}');
    expect(source).toContain('disabled={disabled}');
    expect(source).toContain("ariaLabel={label || 'Switch'}");
    expect(source).toContain('onChange={onChange}');
    expect(source).not.toContain('m3e-');
  });

  it('settings, home and shared view toggles render MtrlButtonGroup instead of SegmentedControl', () => {
    for (const file of [
      'src/components/settings/DefaultsSection.tsx',
      'src/components/home/FilterChips.tsx',
      'src/components/ui/ConnectedViewToggle.tsx',
    ]) {
      const source = read(file);
      expect(source).not.toContain('SegmentedControl');
      expect(source).toContain('MtrlButtonGroup');
      expect(source).not.toContain('m3e-');
    }
    expect(read('src/pages/calendar.tsx')).not.toContain('SegmentedControl');
    expect(read('src/components/layout/TopBar.tsx')).not.toContain(
      'SegmentedControl',
    );
  });

  it('calendar and timetable use ConnectedViewToggle', () => {
    expect(read('src/pages/calendar.tsx')).toContain(
      'ariaLabel="Calendar view"',
    );
    expect(read('src/pages/calendar.tsx')).toContain('value={calViewMode}');
    expect(read('src/pages/calendar.tsx')).toContain(
      'onChange={setCalViewMode}',
    );
    expect(read('src/pages/timetable.tsx')).toContain(
      'ariaLabel="Timetable view"',
    );
  });

  it('connected buttons forward taps to the original callbacks', async () => {
    const click = async (el: Element) => {
      await act(async () => {
        el.dispatchEvent(
          new MouseEvent('click', { bubbles: true, composed: true }),
        );
      });
    };
    const button = (group: Element, value: string) =>
      Array.from(
        group.querySelectorAll('button.mtrl-button-group__button'),
      ).find((b) => b.getAttribute('value') === value)!;
    const render = async (element: React.ReactElement) => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const root = createRoot(host);
      await act(async () => root.render(element));
      return { host, root };
    };
    const cleanup = async ({
      host,
      root,
    }: {
      host: HTMLElement;
      root: Root;
    }) => {
      await act(async () => root.unmount());
      host.remove();
    };

    const updateSetting = mock((_key: string, _value: unknown) => {});
    const settings = await render(
      React.createElement(DefaultsSection, {
        settings: { ...DEFAULT_SETTINGS, timeFormat: '12h' },
        updateSetting: updateSetting as any,
      }),
    );
    try {
      const timeGroup = settings.host.querySelectorAll('.mtrl-button-group')[1];
      await click(button(timeGroup, '12h-ampm'));
      expect(updateSetting).toHaveBeenCalledWith('timeFormat', '12h-ampm');
    } finally {
      await cleanup(settings);
    }

    const setEventFilter = mock((_filter: string) => {});
    const filters = await render(
      React.createElement(FilterChips, {
        eventFilter: 'all',
        setEventFilter: setEventFilter as any,
      }),
    );
    try {
      await click(
        button(filters.host.querySelector('.mtrl-button-group')!, 'classes'),
      );
      expect(setEventFilter).toHaveBeenCalledWith('classes');
    } finally {
      await cleanup(filters);
    }
  });

  it('Dropdown uses MtrlSelect and emits the original option ids', () => {
    const source = read('src/components/ui/Dropdown.tsx');
    expect(source).toContain('<MtrlSelect');
    expect(source).toContain('placeholder={placeholder}');
    expect(source).toContain('String(o.id) === nextId');
    expect(source).toContain('onChange(match.id)');
    expect(source).not.toContain('m3e-');
    expect(source).toContain('export const SemesterDropdown');
    expect(source).toContain('export const ClassGroupDropdown');
    expect(source).toContain('export function SettingsDropdown');
  });

  it('AlertDialog keeps the promise API via material createDialog', () => {
    const source = read('src/components/ui/AlertDialog.tsx');
    expect(source).toContain('export function showAlertDialog');
    expect(source).toContain('new Promise<boolean>');
    expect(source).toContain('createDialog');
    expect(source).toContain("layer: 'top'");
    expect(source).not.toContain('M3eDialog');
  });

  it('Snackbar delegates to material createSnackbar inside the shadow host', () => {
    const source = read('src/components/ui/Snackbar.tsx');
    expect(source).toContain('createSnackbar');
    expect(source).toContain('duration: 5000');
    expect(source).toContain('snackbar.action?.onClick()');
    expect(source).not.toContain('M3eSnackbar');
  });
});
