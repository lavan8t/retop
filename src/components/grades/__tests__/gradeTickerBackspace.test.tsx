import { afterEach, beforeEach, describe, expect, it, mock } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GradeTicker } from '../GradeTicker';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const root = resolve(import.meta.dir, '../../../..');
let host: HTMLDivElement;
let reactRoot: Root | undefined;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  reactRoot = createRoot(host);
});

afterEach(() => {
  act(() => reactRoot?.unmount());
  host.remove();
});

describe('Backspace on a focused grade ticker', () => {
  it('does not edit the predicted grade; Delete still clears it', () => {
    const onChange = mock();
    act(() => {
      reactRoot!.render(
        <GradeTicker
          currentGrade="A"
          gradeColorClass=""
          onChange={onChange}
          availableGrades={['S', 'A', 'B', '-']}
        />,
      );
    });
    const button = host.querySelector('button')!;
    act(() => button.focus());

    act(() => {
      button.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }),
      );
    });
    expect(onChange).not.toHaveBeenCalled();

    act(() => {
      button.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }),
      );
    });
    expect(onChange).toHaveBeenCalledWith('-');
  });

  it('skips the global Backspace navigation when a control is focused', () => {
    const app = readFileSync(resolve(root, 'src/pages/app.tsx'), 'utf-8');
    const branch = app.match(
      /if \(e\.key === 'Backspace'\) \{([\s\S]*?)\n      \}/,
    )?.[1];
    expect(branch).toContain('isControlActivationEvent(e)');
    expect(branch).toContain('return');
  });
});
