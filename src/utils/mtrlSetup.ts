import React from 'react';
import { configureHTML, setIcons } from 'material';

const ALLOWED_TAGS = new Set([
  'span',
  'svg',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'g',
  'defs',
  'clippath',
  'mask',
]);

const ALLOWED_ATTRS = new Set([
  'class',
  'aria-hidden',
  'focusable',
  'width',
  'height',
  'viewbox',
  'fill',
  'stroke',
  'stroke-width',
  'stroke-linecap',
  'stroke-linejoin',
  'd',
  'cx',
  'cy',
  'r',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'rx',
  'ry',
  'points',
  'transform',
  'fill-rule',
  'clip-rule',
  'opacity',
]);

const STATIC_ICON_SVGS = {
  menu: '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 6h18v2H3V6zm0 5h18v2H3v-2zm0 5h18v2H3v-2z"/></svg>',
  'menu-open':
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 18v-2h13v2H3zm16.6-1-5-5 5-5L21 8.4 17.4 12 21 15.6 19.6 17zM3 13v-2h10v2H3zm0-5V6h13v2H3z"/></svg>',
  close:
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.3 5.71 12 12l6.3 6.29-1.41 1.41L10.59 13.4 4.29 19.7 2.88 18.29 9.17 12 2.88 5.71 4.29 4.29 10.59 10.6l6.3-6.31 1.41 1.42z"/></svg>',
  'expand-more':
    '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.59 8.59 12 13.17 7.41 8.59 6 10l6 6 6-6z"/></svg>',
} as const;

const ICON_NAME_RE = /^[a-z0-9_]+$/;

/**
 * Strips scripts, handlers, styles, and untrusted markup from HTML passed into
 * material's DOM helpers so Firefox AMO and Trusted Types checks stay clean.
 */
export function sanitizeMtrlHtml(raw: string): string {
  if (!raw) return '';
  if (typeof DOMParser === 'undefined') {
    return raw.replace(/[<>"'&]/g, '');
  }
  const doc = new DOMParser().parseFromString(raw, 'text/html');
  const sanitizeNode = (node: Node) => {
    for (const child of Array.from(node.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) continue;
      if (child.nodeType !== Node.ELEMENT_NODE) {
        child.remove();
        continue;
      }
      const el = child as Element;
      const tag = el.localName.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        el.remove();
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on') || !ALLOWED_ATTRS.has(name)) {
          el.removeAttribute(attr.name);
        }
      }
      if (tag === 'span') {
        const cls = el.getAttribute('class') || '';
        const text = (el.textContent || '').trim();
        if (
          cls.includes('material-symbols-rounded') &&
          ICON_NAME_RE.test(text)
        ) {
          el.textContent = text;
          continue;
        }
        el.remove();
        continue;
      }
      sanitizeNode(el);
    }
  };
  sanitizeNode(doc.body);
  return doc.body.innerHTML;
}

let initialized = false;

export function ensureMtrlSetup(): void {
  if (initialized) return;
  initialized = true;
  configureHTML({ sanitize: sanitizeMtrlHtml });
  setIcons(STATIC_ICON_SVGS);
}

/**
 * Safe Material Symbols Rounded markup for `material` factory `icon` options.
 * Validates against strict ligature characters so untrusted text is rejected.
 */
export function mtrlIconMarkup(name: string, filled = true): string {
  if (!ICON_NAME_RE.test(name)) return '';
  const cls = filled
    ? 'material-symbols-rounded retop-icon-filled'
    : 'material-symbols-rounded retop-icon-outlined';
  return `<span class="${cls}" aria-hidden="true">${name}</span>`;
}

export interface MtrlIconProps {
  name: string;
  filled?: boolean;
  className?: string;
  style?: React.CSSProperties;
  'aria-hidden'?: boolean;
}

export const MtrlIcon: React.FC<MtrlIconProps> = ({
  name,
  filled = true,
  className = '',
  style,
  'aria-hidden': ariaHidden = true,
}) => {
  const safeName = ICON_NAME_RE.test(name) ? name : '';
  return React.createElement(
    'span',
    {
      'aria-hidden': ariaHidden,
      className: `material-symbols-rounded select-none ${filled ? 'retop-icon-filled' : 'retop-icon-outlined'} ${className}`,
      style: {
        fontVariationSettings: filled
          ? "'FILL' 1, 'wght' 700, 'GRAD' 0, 'opsz' 40"
          : "'FILL' 0, 'wght' 700, 'GRAD' 0, 'opsz' 40",
        ...style,
      },
    },
    safeName,
  );
};
