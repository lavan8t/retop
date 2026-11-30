import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { Dropdown, readNativeSelectValue } from '../Dropdown';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
});

const mountDropdown = async () => {
  const onChange = mock((_id: string) => {});
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <Dropdown
        options={[
          { id: 'VL20262705', label: 'Winter 26-27' },
          { id: 'VL20262701', label: 'Fall 26-27' },
        ]}
        selectedId="VL20262705"
        onChange={onChange}
      />,
    );
  });
  return { select: host.querySelector('m3e-select') as any, onChange };
};

describe('Dropdown native change across JS worlds', () => {
  it('prefers the live event target value over the stale selected attribute', async () => {
    const { select, onChange } = await mountDropdown();

    // Real M3E order at `change`: property is already the new semester while
    // light DOM still marks the old option as selected.
    const winter = host.querySelector(
      'm3e-option[value="VL20262705"]',
    ) as HTMLElement;
    winter.setAttribute('selected', '');
    (select as any).value = 'VL20262701';
    expect(readNativeSelectValue(host, select)).toBe('VL20262701');

    await act(async () => {
      select.dispatchEvent(new Event('change'));
    });

    expect(onChange).toHaveBeenCalledWith('VL20262701');
  });

  it('uses the selected option value attribute when the select value property is undefined', async () => {
    const { select, onChange } = await mountDropdown();

    // Unupgraded in the isolated world: no JS property to read.
    expect(select.value).toBeUndefined();
    expect(readNativeSelectValue(host, select)).toBeUndefined();

    const fall = host.querySelector(
      'm3e-option[value="VL20262701"]',
    ) as HTMLElement;
    fall.setAttribute('selected', '');

    await act(async () => {
      select.dispatchEvent(new Event('change'));
    });

    expect(onChange).toHaveBeenCalledWith('VL20262701');
  });

  it('prefers the main-world bridge value when the property is invisible', () => {
    const select = document.createElement('m3e-select') as any;
    const oldOption = document.createElement('m3e-option') as any;
    oldOption.setAttribute('value', 'VL20262701');
    oldOption.setAttribute('selected', '');
    select.appendChild(oldOption);
    select.setAttribute('data-retop-live-value', 'VL20262705');

    expect(readNativeSelectValue(select, select)).toBe('VL20262705');
  });

  it('ignores a stringified undefined property and falls back to the attribute', () => {
    const select = document.createElement('m3e-select') as any;
    const option = document.createElement('m3e-option') as any;
    option.setAttribute('value', 'VL20262705');
    option.setAttribute('selected', '');
    select.appendChild(option);
    select.value = 'undefined';

    expect(readNativeSelectValue(select, select)).toBe('VL20262705');
  });
});
