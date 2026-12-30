import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CourseDetail } from '../CourseDetail';
import { sortCoursesLowToHigh } from '../CourseList';
import {
  applyTileOverrides,
  calculateSafeMiss,
  calculatorMissText,
  classesNeededToReach,
  formatAttendancePercent,
  formatRawPercent,
  historyEntryIdFor,
  indexRecordsByHistoryId,
  shouldClearOverride,
} from '../tileOverrides';
import {
  buildCalendarDayOrderMap,
  buildUpcomingAttendanceRecords,
  filterUnrecordedUpcomingRecords,
  formatHistoryRowLabel,
} from '../upcomingRecords';
import { useDataStore } from '../../../store/dataStore';
import type {
  AttendanceRecord,
  CalendarEvent,
  DetailedAttendanceCourse,
  TimetableCourse,
} from '../../../types/vtop';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

describe('tileOverrides math & retop-app sentence parity', () => {
  it('applies present/absent/od overrides with theory (1) and lab (2) weights', () => {
    const records: AttendanceRecord[] = [
      {
        slNo: '1',
        date: '19-12-2026',
        slot: 'A1',
        dayTime: 'Saturday 16:00 - 16:50',
        status: 'Present',
      },
      {
        slNo: '2',
        date: '12-12-2026',
        slot: 'A1',
        dayTime: 'Saturday 17:00 - 17:50',
        status: 'Absent',
      },
      {
        slNo: '',
        date: '05-01-2027',
        slot: 'A1',
        dayTime: 'Tuesday 16:00 - 16:50',
        status: 'Upcoming',
      },
    ];
    const byId = indexRecordsByHistoryId(records);
    const idPresent = historyEntryIdFor(records[0], 1);
    const idAbsent = historyEntryIdFor(records[1], 1);
    const idUpcoming = historyEntryIdFor(records[2], 1);

    // Theory: 6/10 -> flip Present->Absent (5/10), Absent->OD (6/10), Upcoming->Absent (6/11)
    const theory = applyTileOverrides({
      baseAttended: 6,
      baseTotal: 10,
      recordsByEntryId: byId,
      overrides: {
        [idPresent]: 'absent',
        [idAbsent]: 'od',
        [idUpcoming]: 'absent',
      },
      weight: 1,
    });
    expect(theory.attended).toBe(6);
    expect(theory.total).toBe(11);
    expect(theory.portalDisplayPercent).toBe(55);
    expect(theory.overrideCount).toBe(3);

    // Lab weight 2: Upcoming->Present adds 2/2.
    const lab = applyTileOverrides({
      baseAttended: 10,
      baseTotal: 14,
      recordsByEntryId: byId,
      overrides: { [idUpcoming]: 'present' },
      weight: 2,
    });
    expect(lab.attended).toBe(12);
    expect(lab.total).toBe(16);
    expect(lab.portalDisplayPercent).toBe(75);
  });

  it('clears override when tapping the record native status', () => {
    const present: AttendanceRecord = {
      slNo: '1',
      date: '19-12-2026',
      slot: 'A1',
      dayTime: 'Mon 10:00',
      status: 'Present',
    };
    const absent: AttendanceRecord = { ...present, status: 'Absent' };
    const od: AttendanceRecord = { ...present, status: 'On Duty' };
    const upcoming: AttendanceRecord = { ...present, status: 'Upcoming' };

    expect(shouldClearOverride(present, 'present')).toBe(true);
    expect(shouldClearOverride(present, 'absent')).toBe(false);
    expect(shouldClearOverride(absent, 'absent')).toBe(true);
    expect(shouldClearOverride(od, 'od')).toBe(true);
    expect(shouldClearOverride(od, 'present')).toBe(false);
    expect(shouldClearOverride(upcoming, 'present')).toBe(false);
  });

  it('handles VIT 74.01%-74.99% rounding cliff honestly', () => {
    expect(formatAttendancePercent(74.2)).toBe(75);
    expect(formatAttendancePercent(74.0)).toBe(74);
    expect(formatRawPercent(74.9)).toBe('74.9%');
    expect(formatRawPercent(74.05)).toBe('74.05%');
    expect(formatRawPercent(75.0)).toBe('75%');
  });

  it('matches the exact retop-app sentence for semester + exam milestone', () => {
    // Live phone screenshot: 6/10 classes, 34 remaining, 8 before CAT 1 ->
    // "You can miss 7 of the 34 remaining classes. Before CAT 1, attend 6 of the 8 classes to reach 75%."
    expect(
      calculateSafeMiss({
        present: 6,
        conducted: 10,
        remainingUpcoming: 34,
        weight: 1,
      }),
    ).toBe(7);
    expect(
      classesNeededToReach({ attended: 6, conducted: 10, weight: 1 }),
    ).toBe(6);

    const text = calculatorMissText({
      attended: 6,
      conducted: 10,
      remainingUpcoming: 34,
      curRemaining: 34,
      weight: 1,
      targetName: 'CAT 1',
      examRemainingUpcoming: 8,
      curExamRemaining: 8,
    });
    expect(text).toBe(
      'You can miss 7 of the 34 remaining classes. Before CAT 1, attend 6 of the 8 classes to reach 75%.',
    );
  });
});

describe('upcomingRecords & Saturday day orders', () => {
  it('formats Saturday day orders and 12h compact times identically to retop-app', () => {
    // 19-12-2026 is a Saturday; calendar marks Wednesday day order.
    const events: CalendarEvent[] = [
      {
        dayNumber: '19',
        info: 'Instructional Day',
        subInfo: 'Wednesday day order',
        isHoliday: false,
        isInstructional: true,
        isExam: false,
        dateObj: new Date(2026, 11, 19),
      },
    ];
    const dayOrders = buildCalendarDayOrderMap(events);
    const satRec: AttendanceRecord = {
      slNo: '1',
      date: '19-12-2026',
      slot: 'F2',
      dayTime: 'Sat, 16:00 - 16:50',
      status: 'Present',
    };
    const friRec: AttendanceRecord = {
      slNo: '2',
      date: '18-12-2026',
      slot: 'TF2',
      dayTime: 'Fri, 17:00 - 17:50',
      status: 'Present',
    };
    expect(formatHistoryRowLabel(satRec, dayOrders)).toBe(
      '4:00PM, Saturday (Wednesday day order)',
    );
    expect(formatHistoryRowLabel(friRec, dayOrders)).toBe('5:00PM, Friday');
    expect(formatHistoryRowLabel(satRec, dayOrders, true)).toBe(
      '16:00, Saturday (Wednesday day order)',
    );
  });

  it('builds upcoming records respecting Saturday day orders and deduplicating recorded slots', () => {
    const course: DetailedAttendanceCourse = {
      slNo: '1',
      courseCode: 'BCSE301L',
      courseTitle: 'Software Engineering',
      courseType: 'Theory',
      classType: 'TH',
      classDetail: 'F2',
      faculty: 'Dr. A',
      attended: 6,
      total: 10,
      percentage: 60,
      debarStatus: '-',
      semesterSubId: 'VL202627',
      courseId: 'C1',
    };
    const ttCourses: TimetableCourse[] = [
      {
        code: 'BCSE301L',
        title: 'Software Engineering',
        type: 'TH',
        credits: '3',
        category: 'PC',
        slot: 'F2',
        venue: 'TT101',
        faculty: 'Dr. A',
        classId: 'C1',
        status: 'Registered',
      },
    ];
    const recorded: AttendanceRecord[] = [
      {
        slNo: '1',
        date: '19-12-2026',
        slot: 'F2',
        dayTime: 'Wednesday 16:00 - 16:50',
        status: 'Present',
      },
    ];
    const calendarEvents: CalendarEvent[] = [
      {
        dayNumber: '19',
        info: 'Wednesday day order',
        subInfo: '',
        isHoliday: false,
        isInstructional: true,
        isExam: false,
        dateObj: new Date(2026, 11, 19),
      },
      {
        dayNumber: '20',
        info: 'Holiday',
        subInfo: '',
        isHoliday: true,
        isInstructional: false,
        isExam: false,
        dateObj: new Date(2026, 11, 20),
      },
      {
        dayNumber: '21',
        info: 'Instructional Day',
        subInfo: '',
        isHoliday: false,
        isInstructional: true,
        isExam: false,
        dateObj: new Date(2026, 11, 21), // Monday (F2 is 15:00-15:50)
      },
    ];
    const upcoming = buildUpcomingAttendanceRecords({
      course,
      recordedRecords: recorded,
      ttCourses,
      calendarEvents,
      now: new Date(2026, 11, 19),
    });
    // 19-12-2026 is deduplicated against recorded; 20-12 is holiday; 21-12 Monday F2 emitted.
    expect(upcoming.length).toBe(1);
    expect(upcoming[0].date).toBe('21-12-2026');
    expect(upcoming[0].status).toBe('Upcoming');
    expect(upcoming[0].slot).toBe('F2');

    const dedup = filterUnrecordedUpcomingRecords(
      [
        {
          slNo: '',
          date: '19-12-2026',
          slot: 'F2',
          dayTime: 'Wed 16:00',
          status: 'Upcoming',
        },
        upcoming[0],
      ],
      recorded,
    );
    expect(dedup.length).toBe(1);
  });
});

describe('CourseDetail + AttendanceTilePopup interactive (closed shadow DOM)', () => {
  let host: HTMLDivElement;
  let root: Root | undefined;
  let retopRoot: HTMLDivElement;
  let savedStore: ReturnType<typeof useDataStore.getState>;

  beforeEach(() => {
    savedStore = useDataStore.getState();
    const calDay = {
      dayNumber: '21',
      info: 'Instructional Day',
      subInfo: '',
      isHoliday: false,
      isInstructional: true,
      isExam: false,
      dateObj: new Date(2099, 0, 5), // Monday
    };
    useDataStore.setState({
      ttCourses: [
        {
          code: 'BCSE301L',
          title: 'Software Engineering',
          type: 'TH',
          credits: '3',
          category: 'PC',
          slot: 'F2',
          venue: 'TT101',
          faculty: 'Dr. A',
          classId: 'C1',
          status: 'Registered',
        },
      ],
      calGridData: [
        {
          month: { label: 'January 2099', dateString: '01-01-2099' },
          startOffset: 0,
          days: [calDay],
        },
      ],
      examGroups: [],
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
    useDataStore.setState(savedStore);
  });

  it('portals popup into #retop-root, overrides an upcoming tile, recalculates %, and resets', async () => {
    const course: DetailedAttendanceCourse = {
      slNo: '1',
      courseCode: 'BCSE301L',
      courseTitle: 'Software Engineering',
      courseType: 'Theory',
      classType: 'TH',
      classDetail: 'F2',
      faculty: 'Dr. A',
      attended: 6,
      total: 10,
      percentage: 60,
      debarStatus: '-',
      semesterSubId: 'VL202627',
      courseId: 'C1',
    };
    const records: AttendanceRecord[] = [
      {
        slNo: '1',
        date: '19-12-2026',
        slot: 'F2',
        dayTime: 'Wednesday 16:00 - 16:50',
        status: 'Present',
      },
    ];

    const mountPoint = document.createElement('div');
    retopRoot.appendChild(mountPoint);
    root = createRoot(mountPoint);
    await act(async () => {
      root!.render(
        <CourseDetail
          course={course}
          records={records}
          recordsLoading={false}
          sortOrder="desc"
          onSortChange={() => {}}
          isNinePointer={false}
          compact={false}
          onBack={() => {}}
        />,
      );
    });

    // Switch to Tiles view so the upcoming tile is visible.
    const tilesBtn = mountPoint.querySelector(
      'button[aria-label="Tiles view"]',
    ) as HTMLButtonElement;
    expect(tilesBtn).not.toBeNull();
    await act(async () => {
      tilesBtn.click();
    });

    const upcomingTile = Array.from(
      mountPoint.querySelectorAll('button[data-morph-id]'),
    ).find((btn) =>
      btn.getAttribute('aria-label')?.includes('Upcoming'),
    ) as HTMLButtonElement;
    expect(upcomingTile).toBeDefined();

    await act(async () => {
      upcomingTile.click();
    });

    const dialog = retopRoot.querySelector('[role="dialog"]') as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.textContent).toContain('Upcoming');
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();

    // Tap Absent inside the popup's Material button group.
    const popupReset = dialog.querySelector(
      'button[aria-label="Reset"]',
    ) as HTMLButtonElement;
    expect(popupReset).not.toBeNull();
    expect(popupReset.disabled).toBe(true);

    const absentBtn = Array.from(dialog.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Absent',
    ) as HTMLButtonElement;
    expect(absentBtn).toBeDefined();
    await act(async () => {
      absentBtn.click();
    });

    // 6/10 -> 6/11 (55%) live recalculation + * mark + Reset icon enabled in popup & calculator.
    const pctSpan = () =>
      mountPoint
        .querySelector('[aria-label^="Projected attendance "]')
        ?.getAttribute('aria-label') || '';

    expect(mountPoint.textContent).toContain('6/11 classes');
    expect(pctSpan()).toContain('55 percent');
    expect(pctSpan()).toContain('modified');
    expect(dialog.textContent).toContain('Absent*');
    expect(popupReset.disabled).toBe(false);

    const calcReset = mountPoint.querySelector(
      'button[aria-label="Reset"]',
    ) as HTMLButtonElement;
    expect(calcReset).not.toBeNull();
    expect(calcReset.disabled).toBe(false);

    // Click Reset icon in popup -> returns to 6/10 (60%), Upcoming, no *, disabled again.
    await act(async () => {
      popupReset.click();
    });
    expect(mountPoint.textContent).toContain('6/10 classes');
    expect(pctSpan()).toContain('60 percent');
    expect(pctSpan()).not.toContain('modified');
    expect(dialog.textContent).toContain('Upcoming');
    expect(dialog.textContent).not.toContain('Upcoming*');
    expect(popupReset.disabled).toBe(true);
    expect(calcReset.disabled).toBe(true);
  });

  it('sorts attendance courses low-to-high with unconducted courses last', () => {
    const mk = (
      id: string,
      title: string,
      attended: number,
      total: number,
    ): DetailedAttendanceCourse => ({
      slNo: id,
      courseCode: id,
      courseTitle: title,
      courseType: 'Theory',
      classType: 'TH',
      classDetail: 'A1',
      faculty: 'Dr. A',
      attended,
      total,
      percentage: total > 0 ? Math.round((attended / total) * 100) : 0,
      debarStatus: '-',
      semesterSubId: 'S1',
      courseId: id,
    });
    const sorted = sortCoursesLowToHigh([
      mk('1', 'Zeta', 10, 10),
      mk('2', 'Unconducted', 0, 0),
      mk('3', 'Alpha', 6, 10),
      mk('4', 'Beta', 9, 12),
    ]);
    expect(sorted.map((c) => c.courseTitle)).toEqual([
      'Alpha',
      'Beta',
      'Zeta',
      'Unconducted',
    ]);
  });

  it('dismisses the popup on backdrop click and Escape without canceling the close animation', async () => {
    const course: DetailedAttendanceCourse = {
      slNo: '1',
      courseCode: 'BCSE301L',
      courseTitle: 'Software Engineering',
      courseType: 'Theory',
      classType: 'TH',
      classDetail: 'F2',
      faculty: 'Dr. A',
      attended: 6,
      total: 10,
      percentage: 60,
      debarStatus: '-',
      semesterSubId: 'VL202627',
      courseId: 'C1',
    };
    const records: AttendanceRecord[] = [
      {
        slNo: '1',
        date: '19-12-2026',
        slot: 'F2',
        dayTime: 'Wednesday 16:00 - 16:50',
        status: 'Present',
      },
    ];

    const mountPoint = document.createElement('div');
    retopRoot.appendChild(mountPoint);
    root = createRoot(mountPoint);
    await act(async () => {
      root!.render(
        <CourseDetail
          course={course}
          records={records}
          recordsLoading={false}
          sortOrder="desc"
          onSortChange={() => {}}
          isNinePointer={false}
          compact={false}
          onBack={() => {}}
        />,
      );
    });

    const rowBtn = mountPoint.querySelector(
      'button[aria-expanded="false"]',
    ) as HTMLButtonElement;
    await act(async () => {
      rowBtn.click();
    });
    expect(retopRoot.querySelector('[role="dialog"]')).not.toBeNull();

    // Backdrop mousedown dismisses popup.
    const backdrop = retopRoot.querySelector(
      '[data-attendance-tile-popup-backdrop="true"]',
    ) as HTMLElement;
    await act(async () => {
      backdrop.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 290));
    });
    expect(retopRoot.querySelector('[role="dialog"]')).toBeNull();

    // Reopen and dismiss via Escape key.
    await act(async () => {
      rowBtn.click();
    });
    expect(retopRoot.querySelector('[role="dialog"]')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 290));
    });
    expect(retopRoot.querySelector('[role="dialog"]')).toBeNull();
  });
});
