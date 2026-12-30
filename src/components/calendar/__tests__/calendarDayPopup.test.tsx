import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CalendarPage } from '../../../pages/calendar';
import {
  buildCalendarDayExtras,
  calendarCountLabel,
  calendarDayOrderShort,
  calendarMilestoneAnnotation,
  calendarPopupClassCountLabel,
  calendarTileCategory,
} from '../calendarHelpers';
import { useDataStore } from '../../../store/dataStore';
import { useAppStore } from '../../../store/appStore';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('calendarHelpers parity with retop-app', () => {
  it('formats dot/count badges and class counts cleanly', () => {
    expect(calendarCountLabel(0)).toBeNull();
    expect(calendarCountLabel(1)).toBeNull();
    expect(calendarCountLabel(2)).toBe('2');
    expect(calendarCountLabel(9)).toBe('9');
    expect(calendarCountLabel(10)).toBe('9+');

    expect(calendarPopupClassCountLabel(0, 0)).toBe('No classes');
    expect(calendarPopupClassCountLabel(3, 0)).toBe('3 classes');
    expect(calendarPopupClassCountLabel(1, 1)).toBe('1 lab, 1 class');
    expect(calendarPopupClassCountLabel(2, 2)).toBe('2 labs, 2 classes');
  });

  it('detects Saturday day orders and canonical milestones', () => {
    const sat = {
      dayNumber: '19',
      info: 'Instructional Day',
      subInfo: 'Wednesday day order',
      isHoliday: false,
      isInstructional: true,
      isExam: false,
      dateObj: new Date(2026, 11, 19),
    };
    expect(calendarDayOrderShort(sat)).toBe('Wed');
    expect(calendarTileCategory(sat)).toBe('instructional');

    expect(calendarMilestoneAnnotation('Last Instructional Day')).toBe(
      'Last instructional day',
    );
    expect(calendarMilestoneAnnotation('Commencement of Classes')).toBe(
      'Commencement of classes',
    );
    expect(
      calendarMilestoneAnnotation('Commencement of CAT 1 Exam'),
    ).toBeNull();
  });

  it('indexes exams and assignments onto calendar days', () => {
    const extras = buildCalendarDayExtras({
      assignments: [
        {
          title: 'Assignment - 1',
          course: 'CNS Lab',
          dueDate: '20-Jan-2027',
          dueDateMs: new Date(2027, 0, 20).getTime(),
        },
      ],
      examGroups: [
        {
          examType: 'CAT - I',
          entries: [
            {
              courseCode: 'BCSE301L',
              courseTitle: 'Software Engineering',
              examDate: '20-Jan-2027',
              examTime: '09:30 AM',
              venue: 'TT204',
            },
          ],
        },
      ],
    });
    const entry = extras.get(20270120);
    expect(entry?.exams.length).toBe(1);
    expect(entry?.das.length).toBe(1);
  });
});

describe('CalendarDayPopup interactive (closed shadow DOM)', () => {
  let host: HTMLDivElement;
  let root: Root | undefined;
  let retopRoot: HTMLDivElement;
  let savedData: ReturnType<typeof useDataStore.getState>;
  let savedApp: ReturnType<typeof useAppStore.getState>;

  beforeEach(() => {
    savedData = useDataStore.getState();
    savedApp = useAppStore.getState();
    useAppStore.setState({ calViewMode: 'grid' });
    useDataStore.setState({
      calSemesters: [{ id: 'VL202627', label: 'Winter 26-27', selected: true }],
      calSelectedSem: 'VL202627',
      calClassGroups: [{ id: 'G1', label: 'General' }],
      calSelectedGroup: 'G1',
      calAvailableMonths: [{ label: 'January 2027', dateString: '01-01-2027' }],
      calLoadingMonths: false,
      calLoadingGrid: false,
      calGridData: [
        {
          month: { label: 'January 2027', dateString: '01-01-2027' },
          startOffset: 5,
          days: [
            {
              dayNumber: '20',
              info: 'Instructional Day',
              subInfo: '',
              isHoliday: false,
              isInstructional: true,
              isExam: false,
              dateObj: new Date(2027, 0, 20), // Wednesday
            },
          ],
        },
      ],
      assignments: [
        {
          title: 'Assignment - 1',
          course: 'Cryptography Lab',
          dueDate: '20-Jan-2027',
          dueDateMs: new Date(2027, 0, 20).getTime(),
        },
        {
          title: 'Assignment - 2',
          course: 'Cryptography Lab',
          dueDate: '20-Jan-2027',
          dueDateMs: new Date(2027, 0, 20).getTime(),
        },
      ],
      examGroups: [],
      ttCourses: [
        {
          code: 'BCSE301L',
          title: 'Software Engineering',
          type: 'TH',
          credits: '3',
          category: 'PC',
          slot: 'C1+F1',
          venue: 'SJT301',
          faculty: 'Dr. A',
          classId: '1',
          status: 'Registered',
        },
      ],
    });

    host = document.createElement('div');
    host.id = 'retop-host';
    const shadow = host.attachShadow({ mode: 'closed' });
    retopRoot = document.createElement('div');
    retopRoot.id = 'retop-root';
    shadow.appendChild(retopRoot);
    document.body.appendChild(host);
  });

  afterEach(async () => {
    if (root) await act(async () => root!.unmount());
    host?.remove();
    root = undefined;
    useDataStore.setState(savedData);
    useAppStore.setState(savedApp);
  });

  it('portals popup into #retop-root, shows multi-event rows & class count, and dismisses cleanly', async () => {
    const mountPoint = document.createElement('div');
    retopRoot.appendChild(mountPoint);
    root = createRoot(mountPoint);
    await act(async () => {
      root!.render(<CalendarPage network={{} as any} />);
    });

    const dayBtn = mountPoint.querySelector(
      'button[data-calendar-day-key="0-20-0"]',
    ) as HTMLButtonElement;
    expect(dayBtn).not.toBeNull();
    expect(dayBtn.textContent).toContain('2');

    await act(async () => {
      dayBtn.click();
    });

    const dialog = retopRoot.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(dialog.textContent).toContain('Instructional day');
    expect(dialog.textContent).toContain('Assignment - 1');
    expect(dialog.textContent).toContain('Assignment - 2');
    expect(dialog.textContent).toContain('2 classes');

    // Dismiss via Escape.
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 290));
    });
    expect(retopRoot.querySelector('[role="dialog"]')).toBeNull();

    // Reopen and dismiss via backdrop click.
    await act(async () => {
      dayBtn.click();
    });
    expect(retopRoot.querySelector('[role="dialog"]')).not.toBeNull();
    const backdrop = retopRoot.querySelector(
      '[data-calendar-day-popup-backdrop="true"]',
    ) as HTMLElement;
    await act(async () => {
      backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 290));
    });
    expect(retopRoot.querySelector('[role="dialog"]')).toBeNull();
  });
});
