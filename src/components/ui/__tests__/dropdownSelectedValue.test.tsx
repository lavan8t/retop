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

describe('Dropdown native change across JS worlds', () => {
  it('uses the selected option value attribute when the select value property is undefined', async () => {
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

    const select = host.querySelector('m3e-select') as any;
    expect(select).not.toBeNull();
    // Unupgraded in the isolated world: no JS property to read.
    expect(select.value).toBeUndefined();
    expect(readNativeSelectValue(select)).toBeUndefined();

    const fall = host.querySelector(
      'm3e-option[value="VL20262701"]',
    ) as HTMLElement;
    fall.setAttribute('selected', '');

    await act(async () => {
      select.dispatchEvent(new Event('change'));
    });

    expect(onChange).toHaveBeenCalledWith('VL20262701');
  });
});
