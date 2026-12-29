import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  setSystemTime,
} from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TimetableWeek } from '../TimetableWeek';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;

const buttons = () =>
  Array.from(
    host.querySelectorAll('button.mtrl-button-group__button'),
  ) as HTMLButtonElement[];

const isSelected = (button: Element) =>
  button.getAttribute('aria-pressed') === 'true';

const selectedValue = () => buttons().find(isSelected)?.getAttribute('value');

const click = async (element: Element) => {
  await act(async () => {
    element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true }),
    );
  });
};

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host.remove();
  root = undefined;
});

describe('timetable week day selector', () => {
  it('uses one connected Material button group and moves selection on click', async () => {
    await act(async () => {
      root!.render(<TimetableWeek courses={[]} attendance={[]} />);
    });

    const group = host.querySelector('.mtrl-button-group--connected');
    expect(group).not.toBeNull();
    expect(buttons().map((button) => button.getAttribute('value'))).toEqual([
      '0',
      '1',
      '2',
      '3',
      '4',
    ]);

    await click(buttons()[2]);
    expect(selectedValue()).toBe('2');
  });

  it('selects the last active day when today has no column (Saturday)', async () => {
    // Regression: the default day used to clamp to index 5 even when only
    // Mon–Fri buttons render, leaving nothing selected on Saturdays.
    const realNow = Date.now();
    setSystemTime(new Date('2026-12-19T12:00:00')); // a Saturday
    try {
      await act(async () => {
        root!.render(<TimetableWeek courses={[]} attendance={[]} />);
      });
      const selected = buttons().filter(isSelected);
      expect(selected).toHaveLength(1);
      expect(selected[0].getAttribute('value')).toBe('4');
    } finally {
      setSystemTime(new Date(realNow));
    }
  });

  it('re-tapping the selected day leaves exactly one selected button', async () => {
    await act(async () => {
      root!.render(<TimetableWeek courses={[]} attendance={[]} />);
    });
    const initial = buttons().find(isSelected)!;

    await click(initial);
    expect(isSelected(initial)).toBe(true);
    expect(buttons().filter(isSelected)).toEqual([initial]);
    expect(selectedValue()).toBe(initial.getAttribute('value'));

    const other = buttons().find((button) => button !== initial)!;
    await click(other);
    await click(other);
    expect(buttons().filter(isSelected)).toEqual([other]);
    expect(selectedValue()).toBe(other.getAttribute('value'));
  });
});
