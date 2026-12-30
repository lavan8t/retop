import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { WhatIfCalculator } from '../WhatIfCalculator';
import { useDataStore } from '../../../store/dataStore';
import type { DetailedAttendanceCourse } from '../../../types/vtop';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const course = (
  attended: number,
  total: number | null | undefined,
): DetailedAttendanceCourse => ({
  slNo: '1',
  courseCode: 'CSE101',
  courseTitle: 'CSE101',
  courseType: 'Theory',
  classType: 'Theory',
  classDetail: 'A1',
  faculty: 'F',
  attended,
  total: total as number,
  percentage: total && total > 0 ? (attended / total) * 100 : 0,
  debarStatus: '-',
  semesterSubId: 'S1',
  courseId: 'C1',
});

let host: HTMLDivElement;
let root: Root | undefined;
let savedStore: ReturnType<typeof useDataStore.getState>;

const mount = async (value: DetailedAttendanceCourse) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<WhatIfCalculator course={value} isNinePointer={false} />);
  });
  return host;
};

beforeEach(() => {
  savedStore = useDataStore.getState();
  // The forecast hook always returns a forecast; with no timetable entries
  // it reports two safe skips even for a course with zero conducted classes.
  useDataStore.setState({
    ttCourses: [],
    calGridData: [],
    attendance: [],
    detailedAttendance: [],
    examGroups: [],
  });
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
  useDataStore.setState(savedStore);
});

describe('what-if forecast advice', () => {
  it('does not claim skippable classes when nothing has been conducted', async () => {
    await mount(course(0, 0));
    const text = host.textContent || '';
    expect(text).toContain('No classes conducted yet');
    expect(text).not.toContain('0 / 0 classes');
    expect(text).not.toContain('Can skip');
  });

  it('treats a missing or null total as no classes', async () => {
    for (const total of [undefined, null]) {
      await mount(course(0, total));
      const text = host.textContent || '';
      expect(text).toContain('No classes conducted yet');
      expect(text).not.toContain('0 / 0 classes');
      expect(text).not.toContain('Can skip');
      await act(async () => root!.unmount());
      root = undefined;
    }
  });

  it('still shows forecast advice when classes exist', async () => {
    await mount(course(18, 20));
    expect(host.textContent).toContain(
      'You can miss 5 of the 10 remaining classes.',
    );
  });

  it('renders no circular progress ring and steps attendance with connected button groups', async () => {
    await mount(course(18, 20));
    expect(host.querySelector('[role="progressbar"]')).toBeNull();
    expect(host.querySelector('svg circle')).toBeNull();

    const groups = host.querySelectorAll('.mtrl-button-group--connected');
    expect(groups.length).toBe(2);

    const decAttend = host.querySelector(
      'button[aria-label="Decrease Attend"]',
    ) as HTMLButtonElement;
    const incAttend = host.querySelector(
      'button[aria-label="Increase Attend"]',
    ) as HTMLButtonElement;
    expect(decAttend.disabled).toBe(true);

    await act(async () => {
      incAttend.click();
    });
    expect(host.textContent).toContain('19/21 classes');
    expect(decAttend.disabled).toBe(false);

    await act(async () => {
      decAttend.click();
    });
    expect(host.textContent).toContain('18/20 classes');
    expect(decAttend.disabled).toBe(true);
  });
});
