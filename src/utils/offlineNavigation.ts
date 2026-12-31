import { campusFromHost, isVtopHost } from './campus';

export const VTOP_HOSTNAMES = [
  'vtop.vit.ac.in',
  'vtopcc.vit.ac.in',
  'vtop.vitap.ac.in',
  'vtop.vitbhopal.ac.in',
] as const;

const OFFLINE_ERROR_PATTERNS = [
  'ERR_INTERNET_DISCONNECTED',
  'ERR_NAME_NOT_RESOLVED',
  'ERR_NAME_RESOLUTION_FAILED',
  'ERR_ADDRESS_UNREACHABLE',
  'ERR_NETWORK_CHANGED',
  'ERR_NETWORK_ACCESS_DENIED',
  'ERR_CONNECTION_TIMED_OUT',
  'ERR_CONNECTION_REFUSED',
  'ERR_CONNECTION_RESET',
  'ERR_CONNECTION_CLOSED',
  'ERR_CONNECTION_FAILED',
  'ERR_TIMED_OUT',
  'ERR_PROXY_CONNECTION_FAILED',
  'NS_ERROR_OFFLINE',
  'NS_ERROR_UNKNOWN_HOST',
  'NS_ERROR_DNS_LOOKUP_QUEUE_FULL',
  'NS_ERROR_NET_TIMEOUT',
  'NS_ERROR_CONNECTION_REFUSED',
  'NS_ERROR_NET_RESET',
  'NS_ERROR_NET_INTERRUPT',
  'NS_ERROR_PROXY_CONNECTION_REFUSED',
  'NS_ERROR_UNKNOWN_PROXY_HOST',
];

const IGNORED_ERROR_PATTERNS = [
  'ERR_ABORTED',
  'NS_BINDING_ABORTED',
  'NS_ERROR_ABORT',
  'ERR_BLOCKED_BY_CLIENT',
  'ERR_BLOCKED_BY_ADMINISTRATOR',
  'ERR_CERT_',
  'SEC_ERROR_',
  'SSL_ERROR_',
];

/**
 * True when a main-frame VTOP navigation failed because the device is offline
 * or VTOP is unreachable. Ignores aborts (including content.ts window.stop())
 * and certificate/security errors.
 */
export function isOfflineNavigationError(
  error: string | undefined | null,
  isOnline = true,
): boolean {
  const code = String(error || '').toUpperCase();
  if (!code) return false;
  if (IGNORED_ERROR_PATTERNS.some((p) => code.includes(p))) return false;
  if (OFFLINE_ERROR_PATTERNS.some((p) => code.includes(p))) return true;
  return !isOnline;
}

/**
 * Builds the extension-local offline.html URL preserving campus and the
 * original VTOP URL (validated to VTOP hosts only).
 */
export function buildOfflineRedirectUrl(
  baseOfflineUrl: string,
  fromUrl?: string | null,
): string {
  if (!fromUrl) return baseOfflineUrl;
  try {
    const parsed = new URL(fromUrl);
    if (
      (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') ||
      !isVtopHost(parsed.hostname)
    ) {
      return baseOfflineUrl;
    }
    const campus = campusFromHost(parsed.hostname);
    const params = new URLSearchParams({
      campus,
      from: parsed.toString(),
    });
    return `${baseOfflineUrl}?${params.toString()}`;
  } catch {
    return baseOfflineUrl;
  }
}

/** Validates a `?from=` URL parameter against the VTOP hosts. */
export function parseSafeVtopFromUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' || !isVtopHost(parsed.hostname)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
