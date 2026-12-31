import { TimetableCourse } from '../types/vtop';
import { parseVtopDate } from './formatting';
import { isSameDayExam, ExamGroup } from '../parsers/exam-schedule';
import { currentCampus } from './campus';
import type { VtopCampus } from './vtopClient';
import {
  ContinuityEvent,
  extractDayOrder,
  findLastInstructionalDay,
  isInstructionalDay,
  usesNextSemesterForDate,
} from './semesterContinuity';

// --- CONFIG ---
// We map standard VTOP slots to [DayIndex (0=Mon...6=LightMode), ColumnIndex (0-13)]
// Columns:
// 0: 08:00
// 1: 09:00
// 2: 10:00
// 3: 11:00
// 4: 12:00
// 5: 12:30 (Lab Only)
// 6: LUNCH
// 7: 14:00
// 8: 15:00
// 9: 16:00
// 10: 17:00
// 11: 18:00
// 12: 18:30 (Lab Only)
// 13: 19:00 (Theory Only)

export const CAMPUS_SLOT_TIMINGS: Record<
  'Theory' | 'Lab',
  { start: string; end: string }[]
> = {
  Theory: [
    { start: '08:00', end: '08:50' },
    { start: '09:00', end: '09:50' },
    { start: '10:00', end: '10:50' },
    { start: '11:00', end: '11:50' },
    { start: '12:00', end: '12:50' },
    { start: '-', end: '-' }, // 5: null (-)
    { start: '13:00', end: '14:00' }, // 6: Lunch
    { start: '14:00', end: '14:50' },
    { start: '15:00', end: '15:50' },
    { start: '16:00', end: '16:50' },
    { start: '17:00', end: '17:50' },
    { start: '18:00', end: '18:50' },
    { start: '18:51', end: '19:00' },
    { start: '19:01', end: '19:50' },
  ],
  Lab: [
    { start: '08:00', end: '08:50' },
    { start: '08:51', end: '09:40' },
    { start: '09:51', end: '10:40' },
    { start: '10:41', end: '11:30' },
    { start: '11:40', end: '12:30' },
    { start: '12:31', end: '13:20' },
    { start: '13:00', end: '14:00' }, // 6: Lunch
    { start: '14:00', end: '14:50' },
    { start: '14:51', end: '15:40' },
    { start: '15:51', end: '16:40' },
    { start: '16:41', end: '17:30' },
    { start: '17:40', end: '18:30' },
    { start: '18:31', end: '19:20' },
    { start: '-', end: '-' }, // 13: null (-)
  ],
};

export const CAMPUS_SLOTS: Record<string, { Theory: string[]; Lab: string[] }> =
  {
    Monday: {
      Theory: [
        'A1',
        'F1',
        'D1',
        'TB1',
        'TG1',
        '-',
        '-',
        'A2',
        'F2',
        'D2',
        'TB2',
        'TG2',
        '-',
        'V3',
      ],
      Lab: [
        'L1',
        'L2',
        'L3',
        'L4',
        'L5',
        'L6',
        '-',
        'L31',
        'L32',
        'L33',
        'L34',
        'L35',
        'L36',
        '-',
      ],
    },
    Tuesday: {
      Theory: [
        'B1',
        'G1',
        'E1',
        'TC1',
        'TAA1',
        '-',
        '-',
        'B2',
        'G2',
        'E2',
        'TC2',
        'TAA2',
        '-',
        'V4',
      ],
      Lab: [
        'L7',
        'L8',
        'L9',
        'L10',
        'L11',
        'L12',
        '-',
        'L37',
        'L38',
        'L39',
        'L40',
        'L41',
        'L42',
        '-',
      ],
    },
    Wednesday: {
      Theory: [
        'C1',
        'A1',
        'F1',
        'V1',
        'V2',
        '-',
        '-',
        'C2',
        'A2',
        'F2',
        'TD2',
        'TBB2',
        '-',
        'V5',
      ],
      Lab: [
        'L13',
        'L14',
        'L15',
        'L16',
        'L17',
        'L18',
        '-',
        'L43',
        'L44',
        'L45',
        'L46',
        'L47',
        'L48',
        '-',
      ],
    },
    Thursday: {
      Theory: [
        'D1',
        'B1',
        'G1',
        'TE1',
        'TCC1',
        '-',
        '-',
        'D2',
        'B2',
        'G2',
        'TE2',
        'TCC2',
        '-',
        'V6',
      ],
      Lab: [
        'L19',
        'L20',
        'L21',
        'L22',
        'L23',
        'L24',
        '-',
        'L49',
        'L50',
        'L51',
        'L52',
        'L53',
        'L54',
        '-',
      ],
    },
    Friday: {
      Theory: [
        'E1',
        'C1',
        'TA1',
        'TF1',
        'TD1',
        '-',
        '-',
        'E2',
        'C2',
        'TA2',
        'TF2',
        'TDD2',
        '-',
        'V7',
      ],
      Lab: [
        'L25',
        'L26',
        'L27',
        'L28',
        'L29',
        'L30',
        '-',
        'L55',
        'L56',
        'L57',
        'L58',
        'L59',
        'L60',
        '-',
      ],
    },
    Saturday: {
      Theory: [
        'V8',
        'X11',
        'X12',
        'Y11',
        'Y12',
        '-',
        '-',
        'X21',
        'Z21',
        'Y21',
        'W21',
        'W22',
        '-',
        'V9',
      ],
      Lab: [
        'L71',
        'L72',
        'L73',
        'L74',
        'L75',
        'L76',
        '-',
        'L77',
        'L78',
        'L79',
        'L80',
        'L81',
        'L82',
        '-',
      ],
    },
    Sunday: {
      Theory: [
        'V10',
        'Y11',
        'Y12',
        'X11',
        'X12',
        '-',
        '-',
        'Y21',
        'Z21',
        'X21',
        'W21',
        'W22',
        '-',
        'V11',
      ],
      Lab: [
        'L83',
        'L84',
        'L85',
        'L86',
        'L87',
        'L88',
        '-',
        'L89',
        'L90',
        'L91',
        'L92',
        'L93',
        'L94',
        '-',
      ],
    },
  };

export const BHOPAL_SLOT_TIMINGS: Record<
  'Theory' | 'Lab',
  { start: string; end: string }[]
> = {
  // Bhopal uses a single 90-minute grid (no separate lab row).
  Theory: [
    { start: '08:30', end: '10:00' },
    { start: '10:05', end: '11:35' },
    { start: '11:40', end: '13:10' },
    { start: '13:10', end: '13:15' }, // 3: Lunch
    { start: '13:15', end: '14:45' },
    { start: '14:50', end: '16:20' },
    { start: '16:25', end: '17:55' },
    { start: '18:00', end: '19:30' },
  ],
  Lab: [
    { start: '-', end: '-' },
    { start: '-', end: '-' },
    { start: '-', end: '-' },
    { start: '13:10', end: '13:15' }, // 3: Lunch
    { start: '-', end: '-' },
    { start: '-', end: '-' },
    { start: '-', end: '-' },
    { start: '-', end: '-' },
  ],
};

const EMPTY_BHOPAL_LAB_ROW = ['-', '-', '-', '-', '-', '-', '-', '-'];

export const BHOPAL_SLOTS: Record<string, { Theory: string[]; Lab: string[] }> =
  {
    Monday: {
      Theory: ['A11', 'B11', 'C11', '-', 'A21', 'A14', 'B21', 'C21'],
      Lab: EMPTY_BHOPAL_LAB_ROW,
    },
    Tuesday: {
      Theory: ['D11', 'E11', 'F11', '-', 'D21', 'E14', 'E21', 'F21'],
      Lab: EMPTY_BHOPAL_LAB_ROW,
    },
    Wednesday: {
      Theory: ['A12', 'B12', 'C12', '-', 'A22', 'B14', 'B22', 'A24'],
      Lab: EMPTY_BHOPAL_LAB_ROW,
    },
    Thursday: {
      Theory: ['D12', 'E12', 'F12', '-', 'D22', 'F14', 'E22', 'F22'],
      Lab: EMPTY_BHOPAL_LAB_ROW,
    },
    Friday: {
      Theory: ['A13', 'B13', 'C13', '-', 'A23', 'C14', 'B23', 'B24'],
      Lab: EMPTY_BHOPAL_LAB_ROW,
    },
    Saturday: {
      Theory: ['D13', 'E13', 'F13', '-', 'D23', 'D14', 'D24', 'E23'],
      Lab: EMPTY_BHOPAL_LAB_ROW,
    },
    Sunday: {
      Theory: EMPTY_BHOPAL_LAB_ROW,
      Lab: EMPTY_BHOPAL_LAB_ROW,
    },
  };

export const getCampusSlotTimings = (
  campus: VtopCampus = currentCampus(),
): Record<'Theory' | 'Lab', { start: string; end: string }[]> =>
  campus === 'bhopal' ? BHOPAL_SLOT_TIMINGS : CAMPUS_SLOT_TIMINGS;

export const getCampusSlots = (
  campus: VtopCampus = currentCampus(),
): Record<string, { Theory: string[]; Lab: string[] }> =>
  campus === 'bhopal' ? BHOPAL_SLOTS : CAMPUS_SLOTS;

export const getCampusLunchCol = (
  campus: VtopCampus = currentCampus(),
): number => (campus === 'bhopal' ? 3 : 6);

export const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export const getGridPositions = (
  slotString: string,
  campus: VtopCampus = currentCampus(),
): { day: number; col: number }[] => {
  const positions: { day: number; col: number }[] = [];
  const individualSlots = slotString.split('+').map((s) => s.trim());
  const slotsMap = getCampusSlots(campus);

  DAYS.forEach((dayName, dayIdx) => {
    const dayConfig = slotsMap[dayName];

    dayConfig.Theory.forEach((slot, colIdx) => {
      if (slot !== '-' && individualSlots.includes(slot))
        positions.push({ day: dayIdx, col: colIdx });
    });

    dayConfig.Lab.forEach((slot, colIdx) => {
      if (slot !== '-' && individualSlots.includes(slot))
        positions.push({ day: dayIdx, col: colIdx });
    });
  });
  return positions;
};

export const getCorrectDayName = (date: Date) => {
  const jsDay = date.getDay();
  // JS: 0=LightMode, 1=Mon...6=Sat
  // Our Array: 0=Mon, 5=Sat, 6=LightMode
  if (jsDay === 0) return 'Sunday';
  return DAYS[jsDay - 1];
};

export interface UpcomingClass {
  course: TimetableCourse;
  time: string;
  status: 'Now' | 'Next' | 'Later';
  isLab?: boolean;
}

export const getUpcomingClasses = (
  courses: TimetableCourse[],
  campus: VtopCampus = currentCampus(),
): UpcomingClass[] => {
  const now = new Date(2026, 10, 29, 9, 30, 0);
  const dayName = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ][now.getDay()];
  const currentHour = now.getHours();
  const slotsMap = getCampusSlots(campus);
  const timings = getCampusSlotTimings(campus);

  if (!slotsMap[dayName]) return [];

  const dayConfig = slotsMap[dayName];
  const upcoming: UpcomingClass[] = [];

  courses.forEach((course) => {
    const slots = course.slot.split('+').map((s) => s.trim());
    slots.forEach((slot) => {
      let col = dayConfig.Theory.indexOf(slot);
      let mode: 'Theory' | 'Lab' = 'Theory';
      if (col === -1) {
        col = dayConfig.Lab.indexOf(slot);
        mode = 'Lab';
      }

      if (col !== -1) {
        const start = timings[mode][col]?.start;
        if (!start || start === '-') return;
        const hour = parseInt(start.split(':')[0], 10);
        if (hour >= currentHour) {
          upcoming.push({
            course,
            time: start,
            status: hour === currentHour ? 'Now' : 'Next',
          });
        }
      }
    });
  });

  return upcoming.sort((a, b) => a.time.localeCompare(b.time)).slice(0, 5);
};

export interface ClassesForDateOptions {
  /** Next chronological semester's timetable, never written to the current selection. */
  nextCourses?: TimetableCourse[];
  nextCalendarEvents?: ContinuityEvent[];
  currentCalendarEvents?: ContinuityEvent[];
  examGroups?: ExamGroup[];
  campus?: VtopCampus;
}

const startOfDay = (d: Date): Date =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate());

const isAfterDay = (a: Date, b: Date): boolean =>
  startOfDay(a).getTime() > startOfDay(b).getTime();

/** A day blocks the old term's classes once its FAT exams begin. */
function isFatBoundary(date: Date, groups: ExamGroup[]): boolean {
  const fatDates: Date[] = [];
  let examToday = false;
  for (const group of groups) {
    for (const entry of group.entries) {
      if (isSameDayExam(entry.examDate, date)) examToday = true;
      if (!/fat/i.test(group.examType)) continue;
      const d = parseVtopDate(entry.examDate);
      if (d) fatDates.push(d);
    }
  }
  if (examToday) return true;
  if (fatDates.length === 0) return false;
  const earliest = fatDates.reduce((a, b) => (a < b ? a : b));
  return !isAfterDay(earliest, date);
}

export const getClassesForDate = (
  date: Date,
  ttCourses: TimetableCourse[],
  calEvent: any = null,
  options: ClassesForDateOptions = {},
): UpcomingClass[] => {
  const nextCourses = options.nextCourses || [];
  const nextEvents = options.nextCalendarEvents || [];
  const usesNext = usesNextSemesterForDate(
    date,
    nextEvents,
    nextCourses.length > 0,
  );
  const courses = usesNext ? nextCourses : ttCourses;

  const combined = `${calEvent?.info || ''} ${calEvent?.subInfo || ''}`;
  const override = extractDayOrder(combined);
  const hasCalendarEvents =
    !!calEvent || (options.currentCalendarEvents || []).length > 0;
  if (
    !isInstructionalDay(calEvent, {
      date,
      hasCalendarEvents,
      dayOrderOverride: override,
    })
  ) {
    return [];
  }

  // The previous term stops teaching after its last instructional day or when
  // FAT begins. A next-term calendar entry or a day-order override lifts both.
  if (!usesNext && !override) {
    const lastInst = findLastInstructionalDay(
      options.currentCalendarEvents || [],
    );
    if (lastInst && isAfterDay(date, lastInst)) return [];
    if (isFatBoundary(date, options.examGroups || [])) return [];
  }

  const jsDay = date.getDay();
  const naturalName =
    jsDay === 0
      ? 'Sunday'
      : [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
          'Sunday',
        ][jsDay - 1];
  const dName = override || naturalName;

  const campus = options.campus ?? currentCampus();
  const slotsMap = getCampusSlots(campus);
  const timings = getCampusSlotTimings(campus);
  if (!slotsMap[dName as keyof typeof slotsMap]) return [];
  const dayConfig = slotsMap[dName as keyof typeof slotsMap];

  const tempClasses: {
    course: any;
    startCol: number;
    endCol: number;
    type: 'Theory' | 'Lab';
  }[] = [];
  courses.forEach((course) => {
    const slots = course.slot.split('+').map((s: string) => s.trim());
    slots.forEach((slot: string) => {
      let col = dayConfig.Theory.indexOf(slot);
      let type: 'Theory' | 'Lab' = 'Theory';

      if (col === -1) {
        col = dayConfig.Lab.indexOf(slot);
        type = 'Lab';
      }

      if (col !== -1 && timings[type][col]) {
        tempClasses.push({ course, startCol: col, endCol: col, type });
      }
    });
  });

  tempClasses.sort((a, b) => a.startCol - b.startCol);

  const mergedClasses: typeof tempClasses = [];
  tempClasses.forEach((curr) => {
    if (mergedClasses.length === 0) {
      mergedClasses.push(curr);
    } else {
      const last = mergedClasses[mergedClasses.length - 1];
      if (
        curr.course.title === last.course.title &&
        curr.type === last.type &&
        curr.startCol === last.endCol + 1
      ) {
        last.endCol = curr.endCol;
      } else {
        mergedClasses.push(curr);
      }
    }
  });

  const dayClasses: UpcomingClass[] = mergedClasses.map((m) => {
    return {
      course: m.course,
      time: `${timings[m.type][m.startCol].start} - ${timings[m.type][m.endCol].end}`,
      status: 'Next',
      isLab: m.type === 'Lab',
    };
  });

  return dayClasses;
};
