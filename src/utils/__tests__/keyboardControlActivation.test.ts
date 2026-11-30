import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isControlActivationEvent } from '../keyboard';

const root = resolve(import.meta.dir, '../../..');

const keyEvent = (
  key: string,
  target: EventTarget,
  path: EventTarget[] = [target],
) => {
  const event = new KeyboardEvent('keydown', {
    key,
    code: key === ' ' ? 'Space' : key,
    bubbles: true,
    composed: true,
  });
  Object.defineProperty(event, 'target', { value: target });
  Object.defineProperty(event, 'composedPath', { value: () => path });
  return event;
};

describe('Space activation stays with focused controls', () => {
  it('recognizes native buttons, links, and M3E buttons', () => {
    const link = document.createElement('a');
    link.href = '/next';
    const roleButton = document.createElement('div');
    roleButton.setAttribute('role', 'button');
    const controls: EventTarget[] = [
      document.createElement('button'),
      link,
      roleButton,
      document.createElement('m3e-button'),
      document.createElement('m3e-icon-button'),
    ];

    for (const control of controls) {
      expect(isControlActivationEvent(keyEvent(' ', control))).toBe(true);
    }
    expect(
      isControlActivationEvent(keyEvent(' ', document.createElement('div'))),
    ).toBe(false);
  });

  it('recognizes a button retargeted through a shadow root', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const innerButton = document.createElement('button');
    shadow.appendChild(innerButton);

    const event = keyEvent(' ', host, [
      innerButton,
      shadow,
      host,
      document.body,
    ]);
    expect(isControlActivationEvent(event)).toBe(true);
    host.remove();
  });

  it('keeps Backspace with a focused control', () => {
    const navButton = document.createElement('m3e-button');
    expect(isControlActivationEvent(keyEvent('Backspace', navButton))).toBe(
      true,
    );
  });

  it('does not treat the omnibox slash shortcut as control activation', () => {
    const button = document.createElement('button');
    expect(isControlActivationEvent(keyEvent('/', button))).toBe(false);

    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    const innerButton = document.createElement('button');
    shadow.appendChild(innerButton);
    const event = keyEvent('/', host, [innerButton, shadow, host]);
    expect(isControlActivationEvent(event)).toBe(false);
    host.remove();
  });

  it('gates the omnibox Space hotkey but not its slash shortcut', () => {
    const source = readFileSync(resolve(root, 'src/pages/app.tsx'), 'utf-8');
    expect(source).toContain('shouldOpen && !isControlActivationEvent(e)');
    expect(source).toContain('if (isControlActivationEvent(e)) return;');
  });
});
