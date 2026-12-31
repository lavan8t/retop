import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildOfflineRedirectUrl,
  isOfflineNavigationError,
  parseSafeVtopFromUrl,
} from '../offlineNavigation';

const root = resolve(import.meta.dir, '../../..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

describe('offline VTOP navigation fallback', () => {
  it('matches Chrome and Firefox offline/unreachable errors only', () => {
    expect(isOfflineNavigationError('net::ERR_INTERNET_DISCONNECTED')).toBe(
      true,
    );
    expect(isOfflineNavigationError('net::ERR_NAME_NOT_RESOLVED')).toBe(true);
    expect(isOfflineNavigationError('net::ERR_CONNECTION_TIMED_OUT')).toBe(
      true,
    );
    expect(isOfflineNavigationError('NS_ERROR_OFFLINE')).toBe(true);
    expect(isOfflineNavigationError('NS_ERROR_UNKNOWN_HOST')).toBe(true);
    expect(isOfflineNavigationError('NS_ERROR_NET_TIMEOUT')).toBe(true);
    expect(isOfflineNavigationError('NS_ERROR_FAILURE', false)).toBe(true);

    // Must never redirect on aborts (window.stop() in content.ts) or cert errors.
    expect(isOfflineNavigationError('net::ERR_ABORTED', false)).toBe(false);
    expect(isOfflineNavigationError('NS_BINDING_ABORTED', false)).toBe(false);
    expect(isOfflineNavigationError('net::ERR_CERT_AUTHORITY_INVALID')).toBe(
      false,
    );
    expect(isOfflineNavigationError('SEC_ERROR_EXPIRED_CERTIFICATE')).toBe(
      false,
    );
    expect(isOfflineNavigationError('NS_ERROR_FAILURE', true)).toBe(false);
    expect(isOfflineNavigationError('', false)).toBe(false);
  });

  it('builds validated offline redirect URLs with campus and original VTOP URL', () => {
    const base = 'chrome-extension://abc/offline.html';
    expect(
      buildOfflineRedirectUrl(base, 'https://vtopcc.vit.ac.in/vtop/content'),
    ).toBe(
      `${base}?campus=chennai&from=${encodeURIComponent('https://vtopcc.vit.ac.in/vtop/content')}`,
    );
    expect(
      buildOfflineRedirectUrl(base, 'https://vtop.vitap.ac.in/vtop/open/page'),
    ).toBe(
      `${base}?campus=vitap&from=${encodeURIComponent('https://vtop.vitap.ac.in/vtop/open/page')}`,
    );
    expect(buildOfflineRedirectUrl(base, 'https://evil.example/vtop')).toBe(
      base,
    );
    expect(parseSafeVtopFromUrl('https://evil.example/vtop')).toBeNull();
    expect(parseSafeVtopFromUrl('https://vtop.vit.ac.in/vtop/content')).toBe(
      'https://vtop.vit.ac.in/vtop/content',
    );
  });

  it('declares webNavigation in both manifests and avoids getretop.web.app redirects in VTOP/offline flows', () => {
    for (const file of ['manifest.json', 'manifest.firefox.json']) {
      const manifest = JSON.parse(read(file));
      expect(manifest.permissions).toContain('webNavigation');
    }

    const background = read('src/background.ts');
    const login = read('src/content/login.tsx');
    const app = read('src/pages/app.tsx');
    const card = read('src/components/auth/VtopLoginCard.tsx');

    expect(background).toContain('webNavigation?.onErrorOccurred');
    expect(background).not.toContain('getretop.web.app/?installed=true');
    expect(login).not.toContain('getretop.web.app');
    expect(app).not.toContain('getretop.web.app');
    expect(card).toContain('Save password');
    expect(card).not.toContain('Remember username');
  });
});
