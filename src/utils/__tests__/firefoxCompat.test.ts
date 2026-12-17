import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

describe('Firefox extension compatibility contracts', () => {
  it('omits unsupported Chrome-only oauth2 key from manifest.firefox.json', () => {
    const manifest = JSON.parse(read('manifest.firefox.json'));
    expect(manifest).not.toHaveProperty('oauth2');
    expect(manifest.browser_specific_settings?.gecko?.id).toBeTruthy();
    expect(
      manifest.browser_specific_settings?.gecko?.data_collection_permissions
        ?.required,
    ).toEqual(['none']);
  });

  it('requests optional MV3 host permissions from toolbar click handler in background.ts', () => {
    const bg = read('src/background.ts');
    expect(bg).toContain('VTOP_HOST_ORIGINS');
    expect(bg).toContain('chrome.permissions?.request');
    expect(bg).toContain('syncHostPermissionBadge');
  });

  it('defers Firefox early vtop-dark.css insertCSS until DOMContentLoaded', () => {
    const content = read('src/content.ts');
    expect(content).toContain("document.readyState === 'loading'");
    expect(content).toContain('/Firefox/i.test(navigator.userAgent)');
    expect(content).toContain('DOMContentLoaded');
  });

  it('clones webBridge CustomEvent detail across Firefox Xray boundaries when available', () => {
    const bridge = read('src/webBridge.ts');
    expect(bridge).toContain('cloneInto');
  });
});
