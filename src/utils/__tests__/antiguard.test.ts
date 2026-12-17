import { afterEach, describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getAppRoot, getAppShadowRoot, initializeContainer } from '../bridge';
import { getDeepActiveElement } from '../keyboard';
import { dismantleRetopMods } from '../teardown';

const rootDir = resolve(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(resolve(rootDir, rel), 'utf-8');

afterEach(() => {
  dismantleRetopMods();
  delete (window as any).__retopAborted;
  delete (window as any).__retopShadowRoot;
});

describe('Antiguard protections against VTOP DOM/resource checks', () => {
  it('mounts #retop-host with a closed shadow root hidden from page JS', () => {
    initializeContainer({ includeAppStylesheet: false });
    const host = document.getElementById('retop-host');
    expect(host).not.toBeNull();
    // Closed shadow root must not be readable from main-world DOM probes.
    expect(host!.shadowRoot).toBeNull();
    // Isolated content-script helpers must still reach the shadow tree.
    expect(getAppShadowRoot()).not.toBeNull();
    expect(getAppRoot()?.id).toBe('retop-root');
  });

  it('descends into the closed shadow root when checking active input focus', () => {
    initializeContainer({ includeAppStylesheet: false });
    const appRoot = getAppRoot()!;
    const input = document.createElement('input');
    appRoot.appendChild(input);
    input.focus();
    const active = getDeepActiveElement();
    // In happy-dom, closed shadowRoot activeElement may or may not track focus,
    // so assert it never throws and returns input when shadow activeElement is set.
    if (getAppShadowRoot()?.activeElement) {
      expect(active).toBe(input);
    } else {
      expect(active === document.activeElement || active === input).toBe(true);
    }
  });

  it('does not expose vtop-dark.css in web_accessible_resources or inject a head <link>', () => {
    for (const manifest of ['manifest.json', 'manifest.firefox.json']) {
      const parsed = JSON.parse(read(manifest));
      expect(parsed.web_accessible_resources[0].resources).not.toContain(
        'vtop-dark.css',
      );
    }
    expect(read('src/content.ts')).not.toContain("extUrl('vtop-dark.css')");
    expect(read('src/content/dashboard.ts')).not.toContain(
      "getExtUrl('vtop-dark.css')",
    );
  });

  it('never attaches a document-level scroll attribute mutator in app.tsx', () => {
    const appSource = read('src/pages/app.tsx');
    expect(appSource).not.toContain(
      "document.addEventListener('scroll', handleScroll",
    );
    expect(appSource).toContain('scrollRoot?.addEventListener');
  });
});
