import { describe, expect, it } from 'bun:test';
import '../../injected';

describe('main-world select value bridge', () => {
  it('publishes the upgraded value on change for the isolated world', async () => {
    const host = document.createElement('div');
    host.id = 'retop-host';
    document.body.appendChild(host);
    const root = host.attachShadow({ mode: 'open' });
    const select = document.createElement('m3e-select') as any;
    const oldOption = document.createElement('m3e-option') as any;
    oldOption.setAttribute('value', 'VL20262701');
    oldOption.setAttribute('selected', '');
    select.appendChild(oldOption);
    root.appendChild(select);

    // Let the observer attach the bridge once host and shadow root exist.
    await new Promise((resolve) => setTimeout(resolve, 0));
    select.value = 'VL20262705';
    select.dispatchEvent(new Event('change'));

    expect(select.getAttribute('data-retop-live-value')).toBe('VL20262705');
    host.remove();
  });
});
