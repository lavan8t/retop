/**
 * VtopSession: the single owner of csrf, registration number, session mode and
 * their refresh. Login takeover and ambient data-fetching share this seam; the
 * extraction, update and expiry rules live here so they cannot drift.
 *
 * agents.md 9/10: the registration number is the value VTOP renders as
 * authorizedID / authorizedIDX, never the sign-in username. Ambient same-origin
 * VTOP pages and cookie-jar contexts are reported as distinct modes.
 */

import { isAmbientSessionContext } from './vtopBridge';

export type SessionMode = 'ambient' | 'jar';

export interface SessionFacts {
  csrf: string;
  /** Registration number (authorizedID), never the sign-in username. */
  regNo: string;
  mode: SessionMode;
}

export type SessionCredentials = Pick<SessionFacts, 'csrf' | 'regNo'>;

export const SESSION_EXPIRED_MESSAGE =
  'VTOP session expired. You may need to log in again.';

/** HTML VTOP returns when the browser no longer holds an authenticated session. */
export function isSessionExpiredHtml(html: string): boolean {
  return (
    html.includes('vtop/open/page') ||
    html.includes('captchaStr') ||
    html.includes('prelogin/setup') ||
    html.includes('sessionExpiredCall') ||
    (html.includes('stdForm') &&
      html.includes('empForm') &&
      html.includes('parentForm')) ||
    html.includes('HTTP Status 404') ||
    html.includes('Your session has timed out')
  );
}

const CSRF_MIN = 6; // historical "length > 5" rule
const REGNO_MIN = 4; // historical "length > 3" rule
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface WindowGlobals {
  csrfValue?: string;
  authorizedID?: string;
}

const isUuid = (value?: string | null): boolean =>
  !!value && UUID_RE.test(value.trim());
const isCsrf = (value?: string | null): value is string =>
  !!value && value.length >= CSRF_MIN;
// VTOP migrated #authorizedIDX / #authorizedID from the registration number to
// a per-session UUID; reject UUIDs so callers always get the student's regNo.
const isRegNo = (value?: string | null): value is string =>
  !!value && value.length >= REGNO_MIN && !isUuid(value);

/** Ambient (browser-owned, same-origin) versus cookie-jar session. */
export function detectSessionMode(): SessionMode {
  return isAmbientSessionContext() ? 'ambient' : 'jar';
}

/** Extract a csrf token from an HTML string, across every VTOP rendering. */
export function extractCsrfFromHtml(html: string): string | null {
  if (!html || typeof html !== 'string') return null;
  const patterns = [
    /<input[^>]*name=["']_csrf["'][^>]*value=["']([^"']+)["']/gi,
    /<input[^>]*value=["']([^"']+)["'][^>]*name=["']_csrf["']/gi,
    /<meta[^>]*name=["']_csrf["'][^>]*content=["']([^"']+)["']/gi,
    /(?:var\s+)?(?:csrfValue|_csrf)\s*[:=]\s*["']([^"']+)["']/gi,
  ];
  for (const pattern of patterns) {
    let last: string | null = null;
    for (const match of html.matchAll(pattern)) {
      if (isCsrf(match[1])) last = match[1];
    }
    if (last) return last;
  }
  return null;
}

/** Extract the registration number from an HTML string. Never a username. */
export function extractRegNoFromHtml(html: string): string | null {
  if (!html || typeof html !== 'string') return null;
  const patterns = [
    /<input[^>]*id=["']authorizedIDX["'][^>]*value=["']([^"']+)["']/i,
    /<input[^>]*name=["']authorizedID["'][^>]*value=["']([^"']+)["']/i,
    /<input[^>]*value=["']([^"']+)["'][^>]*id=["']authorizedIDX["']/i,
    /id=["']authorizedID["'][^>]*value=["']([^"']+)["']/i,
    /authorizedID["']?\s*,\s*value:\s*["']([^"']+)["']/i,
    /navbar-text[^>]*>[^<]*?([A-Za-z0-9]{4,15})\s*\((?:STUDENT|FACULTY|PARENT|EMPLOYEE|ALUMNI)\)/i,
    /navbar-text[^>]*>\s*(\d{2}[A-Z]{2,5}\d{4,5})\s*-/i,
    /(\d{2}[A-Z]{2,5}\d{4,5})\s*\((?:STUDENT|FACULTY|PARENT|EMPLOYEE|ALUMNI)\)/i,
    /\/users\/image\/\?id=([A-Za-z0-9]+)/i,
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match && isRegNo(match[1])) return match[1].trim();
  }
  return null;
}

export function extractSessionFactsFromHtml(
  html: string,
): Partial<SessionCredentials> {
  return {
    csrf: extractCsrfFromHtml(html) || undefined,
    regNo: extractRegNoFromHtml(html) || undefined,
  };
}

const readScripts = (doc: Document): string => {
  let text = '';
  doc.querySelectorAll('script').forEach((script) => {
    text += `${script.textContent || ''}\n`;
  });
  return text;
};

/**
 * Read current credentials from a document and its window globals. DOM inputs
 * win over globals; the last _csrf input wins because VTOP renders several and
 * the active form's token is the freshest.
 */
export function readSessionFactsFromDocument(
  doc?: Document,
  win?: WindowGlobals,
): SessionCredentials {
  const activeDoc =
    doc ?? (typeof document !== 'undefined' ? document : undefined);
  const globals =
    win ??
    (typeof window !== 'undefined' ? (window as WindowGlobals) : undefined);

  let csrf = '';
  let regNo = '';

  if (activeDoc) {
    const csrfInputs = Array.from(
      activeDoc.querySelectorAll('input[name="_csrf"]'),
    ) as HTMLInputElement[];
    for (let i = csrfInputs.length - 1; i >= 0; i--) {
      if (isCsrf(csrfInputs[i].value)) {
        csrf = csrfInputs[i].value;
        break;
      }
    }

    const authX = activeDoc.getElementById(
      'authorizedIDX',
    ) as HTMLInputElement | null;
    const authNamed = activeDoc.getElementById(
      'authorizedID',
    ) as HTMLInputElement | null;
    const authInputs = Array.from(
      activeDoc.querySelectorAll('input[name="authorizedID"]'),
    ) as HTMLInputElement[];
    if (isRegNo(authX?.value)) regNo = authX!.value;
    else if (isRegNo(authNamed?.value)) regNo = authNamed!.value;
    else {
      for (let i = authInputs.length - 1; i >= 0; i--) {
        if (isRegNo(authInputs[i].value)) {
          regNo = authInputs[i].value;
          break;
        }
      }
    }

    if (!csrf || !regNo) {
      const scripts = readScripts(activeDoc);
      if (!csrf) csrf = extractCsrfFromHtml(scripts) || '';
      if (!regNo) {
        const fromScript =
          extractRegNoFromHtml(scripts) ||
          scripts.match(
            /authorizedID["']?\s*,\s*value:\s*["']([^"']+)["']/i,
          )?.[1] ||
          scripts.match(/(?:var\s+)?id\s*=\s*["']([^"']+)["']/i)?.[1] ||
          '';
        if (isRegNo(fromScript)) regNo = fromScript;
      }
    }
  }

  if (!csrf && isCsrf(globals?.csrfValue)) csrf = globals!.csrfValue!;
  if (!regNo && isRegNo(globals?.authorizedID)) regNo = globals!.authorizedID!;

  if (!regNo && activeDoc) {
    const navEls = Array.from(activeDoc.querySelectorAll('.navbar-text'));
    for (const el of navEls) {
      const m = (el.textContent || '').match(
        /([A-Za-z0-9]+)\s*\((?:STUDENT|FACULTY|PARENT|EMPLOYEE|ALUMNI)\)/i,
      );
      if (m && isRegNo(m[1])) {
        regNo = m[1].trim();
        break;
      }
    }
  }

  if (!regNo && activeDoc) {
    const imgSrc = activeDoc
      .querySelector('img[src*="users/image/"]')
      ?.getAttribute('src');
    const m = imgSrc?.match(/[?&]id=([A-Za-z0-9]+)/i);
    if (m && isRegNo(m[1])) {
      regNo = m[1].trim();
    }
  }

  return { csrf, regNo };
}

/**
 * Returns the raw page `authorizedIDX`/`authorizedID` token when VTOP issues
 * an opaque session UUID instead of the student registration number.
 */
export function readApiAuthorizedId(doc?: Document): string | null {
  const activeDoc =
    doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!activeDoc) return null;
  const val =
    (activeDoc.getElementById('authorizedIDX') as HTMLInputElement | null)
      ?.value ||
    (activeDoc.getElementById('authorizedID') as HTMLInputElement | null)
      ?.value ||
    '';
  return isUuid(val) ? val.trim() : null;
}

export interface SessionFactsSource {
  readonly csrf: string;
  readonly regNo: string;
  readonly mode: SessionMode;
  /** Re-read the live DOM/globals and merge any fresher facts. */
  refresh(): SessionFacts;
  /** Merge facts discovered in responses or injected by a host shell. */
  update(patch: Partial<SessionCredentials>): SessionFacts;
  snapshot(): SessionFacts;
}

/** Canonical session interface shared by VtopClient and VTOPNetwork. */
export type VtopSession = SessionFactsSource;

/**
 * Mutable session seam. Mirrors accepted values to the legacy window globals
 * and localStorage keys that VTOP's own scripts and the storage layer read.
 */
export function createSessionFacts(
  initial: Partial<SessionFacts> = {},
): SessionFactsSource {
  let csrf = initial.csrf || '';
  let regNo = initial.regNo || '';
  const mode = initial.mode ?? detectSessionMode();

  const mirror = () => {
    if (typeof window !== 'undefined') {
      if (csrf) (window as any).csrfValue = csrf;
      if (regNo) (window as any).authorizedID = regNo;
    }
    if (typeof localStorage !== 'undefined' && regNo) {
      try {
        localStorage.setItem('retop_lastAuthId', regNo);
      } catch {}
    }
  };

  const snapshot = (): SessionFacts => ({ csrf, regNo, mode });

  return {
    get csrf() {
      return csrf;
    },
    get regNo() {
      return regNo;
    },
    get mode() {
      return mode;
    },
    snapshot,
    refresh() {
      const live = readSessionFactsFromDocument();
      if (isCsrf(live.csrf) && live.csrf !== csrf) csrf = live.csrf;
      if (isRegNo(live.regNo) && live.regNo !== regNo) regNo = live.regNo;
      mirror();
      return snapshot();
    },
    update(patch) {
      if (isCsrf(patch.csrf) && patch.csrf !== csrf) csrf = patch.csrf;
      if (isRegNo(patch.regNo) && patch.regNo !== regNo) regNo = patch.regNo;
      mirror();
      return snapshot();
    },
  };
}
