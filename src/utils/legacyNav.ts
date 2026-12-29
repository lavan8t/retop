const LEGACY_SYNONYMS: Record<string, string[]> = {
  'login id': [
    'update loginid',
    'update login id',
    'loginid',
    'login id',
    'user/updateloginid',
    'updateloginid',
  ],
  'update loginid': [
    'update loginid',
    'update login id',
    'loginid',
    'login id',
    'user/updateloginid',
    'updateloginid',
  ],
  password: [
    'change password',
    'password',
    'user/changepassword',
    'changepassword',
  ],
  'change password': [
    'change password',
    'password',
    'user/changepassword',
    'changepassword',
  ],
  profile: [
    'student profile all view',
    'profile',
    'studentsrecord/studentprofileallview',
    'studentprofileallview',
  ],
  'student profile all view': [
    'student profile all view',
    'profile',
    'studentsrecord/studentprofileallview',
    'studentprofileallview',
  ],
  'bank info': [
    'student bank info',
    'bank info',
    'fees/studentbankinfo',
    'studentbankinfo',
  ],
  'student bank info': [
    'student bank info',
    'bank info',
    'fees/studentbankinfo',
    'studentbankinfo',
  ],
  'backup codes': ['backup codes', 'user/backupcodes', 'backupcodes'],
};

interface LegacyCandidate {
  el: HTMLElement;
  dataUrlAttr: string;
  onclickAttr: string;
  nonHashHref: string;
  combinedUrlAttrs: string;
  txt: string;
}

const isCollapseOrDropdownToggle = (el: Element): boolean => {
  const bsToggle = (el.getAttribute('data-bs-toggle') || '').toLowerCase();
  const toggle = (el.getAttribute('data-toggle') || '').toLowerCase();
  if (
    bsToggle === 'collapse' ||
    bsToggle === 'dropdown' ||
    toggle === 'collapse' ||
    toggle === 'dropdown'
  ) {
    return true;
  }
  if (el.classList.contains('accordion-button')) return true;

  const href = (el.getAttribute('href') || '').trim();
  const hasActionAttr =
    el.hasAttribute('data-url') ||
    el.hasAttribute('data-href') ||
    el.hasAttribute('data-action') ||
    el.hasAttribute('onclick');
  if (href.startsWith('#') && !hasActionAttr) {
    return true;
  }
  return false;
};

const normalizeUrl = (raw: string): string =>
  raw
    .replace(/^\/?vtop\//i, '')
    .trim()
    .toLowerCase();

/**
 * Locates the native VTOP navigation element for a link without matching
 * category collapse toggles (such as `#MG1` Academics) or container elements.
 */
export function findLegacyTarget(
  title: string,
  url?: string,
  doc: Document = document,
): HTMLElement | null {
  const rawNodes = Array.from(
    doc.querySelectorAll(
      'a, button, [onclick], .nav-link, .menu-item, [data-url], [data-href], [data-action]',
    ),
  );

  const candidates: LegacyCandidate[] = [];
  for (const node of rawNodes) {
    if (node.closest('#retop-host, #retop-native-portals')) continue;
    if (isCollapseOrDropdownToggle(node)) continue;
    if (node.querySelector('a[data-url], [onclick]') !== null) continue;

    const el = node as HTMLElement;
    const dataUrlAttr = normalizeUrl(
      el.getAttribute('data-url') ||
        el.getAttribute('data-href') ||
        el.getAttribute('data-action') ||
        '',
    );
    const onclickAttr = (el.getAttribute('onclick') || '').trim().toLowerCase();
    const rawHref = (el.getAttribute('href') || '').trim().toLowerCase();
    const nonHashHref =
      rawHref && !rawHref.startsWith('#') ? normalizeUrl(rawHref) : '';
    const combinedUrlAttrs = [dataUrlAttr, onclickAttr, nonHashHref]
      .filter(Boolean)
      .join(' ');
    const txt = (el.textContent || el.innerText || '')
      .replace(/[\u00a0\s]+/g, ' ')
      .trim()
      .toLowerCase();

    candidates.push({
      el,
      dataUrlAttr,
      onclickAttr,
      nonHashHref,
      combinedUrlAttrs,
      txt,
    });
  }

  const cleanTitle = title.trim().toLowerCase();
  const cleanUrl = url ? normalizeUrl(url) : '';
  const urlEnd = cleanUrl
    ? cleanUrl.split('/').filter(Boolean).pop() || ''
    : '';
  const hasMeaningfulUrlEnd = urlEnd.length >= 4 && !/^\d+$/.test(urlEnd);
  const targetSynonyms = LEGACY_SYNONYMS[cleanTitle] || [cleanTitle];

  // Tier 1: exact / full URL match
  if (cleanUrl) {
    const fullMatch = candidates.find(
      (c) =>
        c.dataUrlAttr === cleanUrl ||
        c.nonHashHref === cleanUrl ||
        c.combinedUrlAttrs.includes(cleanUrl),
    );
    if (fullMatch) return fullMatch.el;
  }

  // Tier 2: meaningful trailing path segment match (never numeric suffixes like /1)
  if (hasMeaningfulUrlEnd) {
    const endMatch = candidates.find(
      (c) =>
        c.dataUrlAttr === urlEnd ||
        c.dataUrlAttr.endsWith(`/${urlEnd}`) ||
        c.nonHashHref === urlEnd ||
        c.nonHashHref.endsWith(`/${urlEnd}`) ||
        c.onclickAttr.includes(`/${urlEnd}`) ||
        c.onclickAttr.includes(`'${urlEnd}'`) ||
        c.onclickAttr.includes(`"${urlEnd}"`),
    );
    if (endMatch) return endMatch.el;
  }

  // Tier 3: exact text or synonym match
  const exactTextMatch = candidates.find(
    (c) => c.txt && targetSynonyms.includes(c.txt),
  );
  if (exactTextMatch) return exactTextMatch.el;

  // Tier 4: synonym inside URL/onclick attributes
  const attrSynMatch = candidates.find((c) =>
    targetSynonyms.some(
      (syn) => syn.length >= 4 && c.combinedUrlAttrs.includes(syn),
    ),
  );
  if (attrSynMatch) return attrSynMatch.el;

  // Tier 5: partial text match
  const partialTextMatch = candidates.find(
    (c) =>
      c.txt &&
      targetSynonyms.some(
        (syn) =>
          c.txt.includes(syn) || (c.txt.length >= 4 && syn.includes(c.txt)),
      ),
  );
  return partialTextMatch ? partialTextMatch.el : null;
}

export type LegacyActivation =
  { kind: 'click'; selector: string } | { kind: 'code'; code: string };

const clickSelector = (el: HTMLElement): string => {
  const parts: string[] = [];
  for (const attr of ['data-url', 'data-href', 'data-action']) {
    const value = el.getAttribute(attr);
    if (value) {
      parts.push(`[${attr}=${JSON.stringify(value)}]`);
      break;
    }
  }
  const href = (el.getAttribute('href') || '').trim();
  if (href && href !== '#') parts.push(`[href=${JSON.stringify(href)}]`);
  return parts.join('');
};

/**
 * VTOP hangs real navigation off `data-url` links with a no-op `javascript:`
 * href: only a click in the page's main world reaches its delegated handler
 * without tripping CSP. Genuine JS calls must still run in that world too.
 */
export function getLegacyActivation(el: HTMLElement): LegacyActivation {
  const href = (el.getAttribute('href') || '').trim();
  const onclick = (el.getAttribute('onclick') || '').trim();
  if (/^javascript:/i.test(href)) {
    const code = href.slice(11).trim();
    if (!code || /^void\s*\(0\)\s*;?$/i.test(code))
      return { kind: 'click', selector: clickSelector(el) };
    return { kind: 'code', code };
  }
  if (onclick) return { kind: 'code', code: onclick };
  return { kind: 'click', selector: clickSelector(el) };
}

/** A forced legacy hand-off must not pop the retop UI back open first. */
export const shouldRevealModernUI = (
  isModernUI: boolean,
  dest: string,
  forceLegacy: boolean,
): boolean => !isModernUI && dest !== 'content' && !forceLegacy;
