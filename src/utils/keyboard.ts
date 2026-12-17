/**
 * Retop Keyboard and Input Utilities
 *
 * Provides shadow-DOM-aware input element detection to prevent global hotkeys
 * (0-9, Backspace, Space, '/', etc.) from firing while the user is typing in any
 * input field, textarea, contenteditable, or form control.
 */

import { getAppShadowRoot } from './bridge';

/**
 * Recursively inspects the document and any nested open (or closed `#retop-host`)
 * shadow roots to locate the true active/focused element.
 */
export function getDeepActiveElement(
  root: Document | ShadowRoot = document,
): Element | null {
  let active = root.activeElement;
  while (active) {
    const sr =
      active.shadowRoot ||
      (active.id === 'retop-host' ? getAppShadowRoot() : null);
    if (!sr || !sr.activeElement) break;
    active = sr.activeElement;
  }
  return active;
}

/**
 * Checks whether an element is an editable input, textarea, select, contenteditable,
 * or form control where user keystrokes should be treated as text entry.
 */
export function isInputElement(el: EventTarget | null): boolean {
  if (!el || !(el instanceof Element)) return false;

  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }

  const htmlEl = el as HTMLElement;
  if (htmlEl.isContentEditable || htmlEl.contentEditable === 'true') {
    return true;
  }

  // Handle ARIA or nested form controls inside web components / shadow DOM
  if (typeof el.closest === 'function') {
    const matched = el.closest(
      "input, textarea, select, [contenteditable='true'], [role='textbox'], [role='searchbox'], [role='combobox']",
    );
    if (matched) return true;
  }

  return false;
}

const CONTROL_ACTIVATION_SELECTOR =
  "button, a[href], [role='button'], m3e-button, m3e-icon-button";

/**
 * True when a focused native/Material control owns a Space or Backspace key
 * event. Global shortcuts such as '/' are never control activation keys.
 */
export function isControlActivationEvent(e: KeyboardEvent): boolean {
  if (e.key === '/') return false;

  const onControl = (target: EventTarget | null) =>
    target instanceof Element &&
    typeof target.closest === 'function' &&
    !!target.closest(CONTROL_ACTIVATION_SELECTOR);

  const path =
    typeof e.composedPath === 'function' ? e.composedPath() : [e.target];
  if (path.some(onControl)) return true;

  return onControl(e.target) || onControl(getDeepActiveElement());
}

/**
 * Determines whether a keyboard event originated from typing into an input field,
 * taking into account event retargeting across Shadow DOM boundaries.
 *
 * Checks:
 * 1. e.composedPath() entries to find the real inner target inside Shadow DOM.
 * 2. e.target as fallback.
 * 3. getDeepActiveElement() to check if focus is currently held by an input element.
 */
export function isTypingEvent(e: KeyboardEvent): boolean {
  // 1. Inspect composed path (crucial for Shadow DOM isolation like #retop-host)
  if (typeof e.composedPath === 'function') {
    const path = e.composedPath();
    for (const item of path) {
      if (isInputElement(item)) {
        return true;
      }
    }
  }

  // 2. Direct event target
  if (isInputElement(e.target)) {
    return true;
  }

  // 3. Deep active element
  const deepActive = getDeepActiveElement();
  if (isInputElement(deepActive)) {
    return true;
  }

  return false;
}
