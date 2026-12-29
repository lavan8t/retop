/**
 * True on the bundled offline demo surface: the `__RETOP_OFFLINE__` flag,
 * an `offline` route, the deployed web.app mirror, or a `file:` origin.
 * Page-level gate only — network gating lives in utils/network.ts.
 */
export const isOfflineEnv = (): boolean =>
  typeof window !== 'undefined' &&
  (!!(window as any).__RETOP_OFFLINE__ ||
    window.location.pathname.includes('offline') ||
    window.location.hostname.includes('web.app') ||
    window.location.protocol === 'file:');
