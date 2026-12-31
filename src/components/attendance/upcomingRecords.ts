import type {
  AttendanceRecord,
  CalendarEvent,
  DetailedAttendanceCourse,
  TimetableCourse,
} from '../../types/vtop';
import { normalizeCourseCode } from '../../utils/courseCodeMatching';
import { extractDayOrder } from '../../utils/semesterContinuity';
import {
  getCampusSlots,
  getCampusSlotTimings,
  getClassesForDate,
} from '../../utils/timetable-slots';
import { isLabCourse, parseRecordDate } from './attendanceView';

const WEEKDAY_LONG = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const WEEKDAY_EXPANDED: Record<string, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
};

const pad2 = (n: number): string => String(n).padStart(2, '0');

export const dayKeyFromDate = (date: Date): number =>
  date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

export const recordDayKey = (record: AttendanceRecord): number | null => {
  const parsed = parseRecordDate(record.date);
  return parsed ? dayKeyFromDate(parsed) : null;
};

export const formatVtopDate = (date: Date): string =>
  `${pad2(date.getDate())}-${pad2(date.getMonth() + 1)}-${date.getFullYear()}`;

export function splitAttendanceSlotTokens(slot: string): Set<string> {
  const out = new Set<string>();
  for (const part of (slot || '').split(/[+/, ]+/)) {
    const clean = part.trim().toUpperCase();
    if (clean) out.add(clean);
  }
  return out;
}

const TIME_TOKEN_REGEX = /\b(\d{1,2}):(\d{2})(?::\d{2})?(?:\s*([AaPp][Mm]))?\b/;

export function parseTimeToMinutes(raw: string): number | null {
  const match = TIME_TOKEN_REGEX.exec(raw || '');
  if (!match) return null;
  let hour = parseInt(match[1], 10);
  const minute = parseInt(match[2], 10);
  const meridiem = match[3]?.toUpperCase();
  if (isNaN(hour) || isNaN(minute) || minute < 0 || minute > 59) return null;
  if (meridiem) {
    if (hour === 12) hour = meridiem === 'AM' ? 0 : 12;
    else if (meridiem === 'PM') hour += 12;
  }
  if (hour < 0 || hour > 23) return null;
  return hour * 60 + minute;
}

/** Matches retop-app's formatHistoryRowTime(): "4:00PM" (no space) or "16:00". */
export function formatHistoryRowTime(
  record: AttendanceRecord,
  use24Hour = false,
): string {
  const mins = parseTimeToMinutes(record.dayTime || '');
  if (mins === null) return '';
  const hour24 = Math.floor(mins / 60);
  const min = pad2(mins % 60);
  if (use24Hour) {
    return `${pad2(hour24)}:${min}`;
  }
  const hour12 = hour24 % 12 || 12;
  const suffix = hour24 >= 12 ? 'PM' : 'AM';
  return `${hour12}:${min}${suffix}`;
}

function extractWeekdayToken(raw: string): string | null {
  const explicitOrder = extractDayOrder(raw);
  if (explicitOrder) return explicitOrder;
  const match =
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun)\b/i.exec(
      raw || '',
    );
  if (!match) return null;
  return WEEKDAY_EXPANDED[match[1].toLowerCase().slice(0, 3)] ?? null;
}

/**
 * Exact port of retop-app's ClassHistoryModels.kt parseFullWeekday():
 * Saturday classes running on a weekday day order format as
 * "Saturday (Wednesday day order)".
 */
export function parseFullWeekday(
  record: AttendanceRecord,
  calendarDayOrders?: ReadonlyMap<number, string>,
): string {
  const recordedDay = extractWeekdayToken(record.dayTime || '');
  const parsedDate = parseRecordDate(record.date);
  const calendarDayOrder =
    parsedDate && calendarDayOrders
      ? calendarDayOrders.get(dayKeyFromDate(parsedDate)) || null
      : null;
  const dayOrder =
    recordedDay && recordedDay !== 'Saturday' && recordedDay !== 'Sunday'
      ? recordedDay
      : calendarDayOrder;

  if (parsedDate) {
    const actualWeekday = WEEKDAY_LONG[parsedDate.getDay()];
    if (actualWeekday === 'Saturday') {
      if (dayOrder && dayOrder !== 'Saturday' && dayOrder !== 'Sunday') {
        return `Saturday (${dayOrder} day order)`;
      }
      return 'Saturday';
    }
    return dayOrder || recordedDay || actualWeekday;
  }
  return dayOrder || recordedDay || '';
}

export function formatHistoryRowLabel(
  record: AttendanceRecord,
  calendarDayOrders?: ReadonlyMap<number, string>,
  use24Hour = false,
): string {
  const timeText = formatHistoryRowTime(record, use24Hour);
  const weekdayText = parseFullWeekday(record, calendarDayOrders);
  if (timeText && weekdayText) return `${timeText}, ${weekdayText}`;
  return timeText || weekdayText;
}

export function flattenCalendarEvents(calGridData: unknown): CalendarEvent[] {
  if (!Array.isArray(calGridData)) return [];
  const out: CalendarEvent[] = [];
  for (const month of calGridData) {
    const days = (month as any)?.days;
    if (!Array.isArray(days)) continue;
    for (const day of days) {
      if (!day) continue;
      const rawDate = day.dateObj ?? day.dateStr;
      const dateObj =
        rawDate instanceof Date
          ? rawDate
          : typeof rawDate === 'string'
            ? parseRecordDate(rawDate) || new Date(rawDate)
            : null;
      if (!dateObj || isNaN(dateObj.getTime())) continue;
      out.push({
        dayNumber: String(day.dayNumber ?? dateObj.getDate()),
        info: String(day.info ?? ''),
        subInfo: String(day.subInfo ?? ''),
        isHoliday: Boolean(day.isHoliday),
        isInstructional: Boolean(day.isInstructional),
        isExam: Boolean(day.isExam),
        dateObj,
      });
    }
  }
  return out;
}

export function buildCalendarDayOrderMap(
  calendarEvents: readonly CalendarEvent[],
): Map<number, string> {
  const out = new Map<number, string>();
  for (const ev of calendarEvents) {
    if (!ev.dateObj || isNaN(ev.dateObj.getTime())) continue;
    const order = extractDayOrder(`${ev.info || ''} ${ev.subInfo || ''}`);
    if (order) {
      out.set(dayKeyFromDate(ev.dateObj), order);
    }
  }
  return out;
}

function isSameClassOccurrence(
  recorded: AttendanceRecord,
  upcoming: AttendanceRecord,
): boolean {
  const recSlots = splitAttendanceSlotTokens(recorded.slot);
  const upSlots = splitAttendanceSlotTokens(upcoming.slot);
  if (recSlots.size > 0 && upSlots.size > 0) {
    for (const token of upSlots) {
      if (recSlots.has(token)) return true;
    }
  }
  const recStart = parseTimeToMinutes(recorded.dayTime);
  const upStart = parseTimeToMinutes(upcoming.dayTime);
  if (recStart !== null && upStart !== null && recStart === upStart) {
    return true;
  }
  return (
    (recSlots.size === 0 || upSlots.size === 0) &&
    (recStart === null || upStart === null)
  );
}

/**
 * Exact port of retop-app's filterUnrecordedUpcomingRecords():
 * drops synthetic upcoming entries whose calendar day & class (slot or start time)
 * already appear in recorded rows, and deduplicates identical upcoming occurrences.
 */
export function filterUnrecordedUpcomingRecords(
  upcoming: readonly AttendanceRecord[],
  recorded: readonly AttendanceRecord[],
): AttendanceRecord[] {
  if (upcoming.length === 0) return [];
  const recordedByDay = new Map<number, AttendanceRecord[]>();
  for (const rec of recorded) {
    const key = recordDayKey(rec);
    if (key === null) continue;
    const list = recordedByDay.get(key) ?? [];
    list.push(rec);
    recordedByDay.set(key, list);
  }

  const seenUpcoming = new Set<string>();
  return upcoming.filter((up) => {
    const dayKey = recordDayKey(up);
    if (dayKey !== null) {
      const sameDayRecorded = recordedByDay.get(dayKey);
      if (
        sameDayRecorded &&
        sameDayRecorded.some((rec) => isSameClassOccurrence(rec, up))
      ) {
        return false;
      }
    }
    const tokens = [...splitAttendanceSlotTokens(up.slot)].sort().join('+');
    const startMin = parseTimeToMinutes(up.dayTime) ?? '';
    const dedupKey = `${dayKey ?? ''}|${tokens}|${startMin}`;
    if (seenUpcoming.has(dedupKey)) return false;
    seenUpcoming.add(dedupKey);
    return true;
  });
}

function isTtCourseLab(course: TimetableCourse): boolean {
  const type = (course.type || '').toLowerCase();
  if (type.includes('lab') || type === 'ela' || type === 'lo') return true;
  return (course.slot || '')
    .split(/[+/, ]+/)
    .some((tok) => /^L\d+$/i.test(tok.trim()));
}

function slotStringForTime(
  ttCourse: TimetableCourse,
  dayName: string,
  timeRange: string,
  isLab: boolean,
): string {
  const dayConfig = getCampusSlots()[dayName];
  if (!dayConfig) return ttCourse.slot || '';
  const start = timeRange.split('-')[0]?.trim();
  const slotTimings = getCampusSlotTimings();
  const preferredMode = isLab ? 'Lab' : 'Theory';
  const ttTokens = splitAttendanceSlotTokens(ttCourse.slot);
  const mode: 'Theory' | 'Lab' = dayConfig[preferredMode].some((s) =>
    ttTokens.has((s || '').toUpperCase()),
  )
    ? preferredMode
    : 'Theory';
  const timings = slotTimings[mode];
  const slots = dayConfig[mode];
  const matchingIdx = timings.findIndex(
    (t, idx) =>
      t.start === start && ttTokens.has((slots[idx] || '').toUpperCase()),
  );
  if (matchingIdx === -1) return ttCourse.slot || '';
  // Collect contiguous lab/theory tokens for merged sessions (e.g. L1+L2).
  const end = timeRange.split('-')[1]?.trim();
  const picked: string[] = [];
  for (let i = matchingIdx; i < timings.length; i++) {
    const slotToken = slots[i];
    if (!slotToken || slotToken === '-') break;
    if (!ttTokens.has(slotToken.toUpperCase())) break;
    picked.push(slotToken);
    if (timings[i].end === end) break;
  }
  return picked.length > 0 ? picked.join('+') : ttCourse.slot || '';
}

/**
 * Generates deduplicated future AttendanceRecord entries (`status: 'Upcoming'`)
 * for a course from timetable + academic calendar + exam schedule.
 */
export function buildUpcomingAttendanceRecords({
  course,
  recordedRecords,
  ttCourses,
  calendarEvents,
  examGroups,
  now = new Date(),
}: {
  course: DetailedAttendanceCourse;
  recordedRecords: readonly AttendanceRecord[];
  ttCourses: readonly TimetableCourse[];
  calendarEvents: readonly CalendarEvent[];
  examGroups?: readonly any[];
  now?: Date;
}): AttendanceRecord[] {
  if (!calendarEvents.length || !ttCourses.length) return [];

  const targetCode = normalizeCourseCode(course.courseCode);
  if (!targetCode) return [];
  const wantLab = isLabCourse(course);

  const sameCode = ttCourses.filter(
    (tc) => normalizeCourseCode(tc.code) === targetCode,
  );
  if (sameCode.length === 0) return [];
  const componentMatches = sameCode.filter(
    (tc) => isTtCourseLab(tc) === wantLab,
  );
  const matchedCourses =
    componentMatches.length > 0 ? componentMatches : sameCode;

  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
  ).getTime();

  const sortedEvents = [...calendarEvents]
    .filter((ev) => {
      if (!ev.dateObj || isNaN(ev.dateObj.getTime())) return false;
      const evStart = new Date(
        ev.dateObj.getFullYear(),
        ev.dateObj.getMonth(),
        ev.dateObj.getDate(),
      ).getTime();
      return evStart >= todayStart;
    })
    .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

  const generated: AttendanceRecord[] = [];
  const seenDays = new Set<number>();

  for (const ev of sortedEvents) {
    const key = dayKeyFromDate(ev.dateObj);
    if (seenDays.has(key)) continue;
    seenDays.add(key);

    const classes = getClassesForDate(ev.dateObj, matchedCourses, ev, {
      currentCalendarEvents: calendarEvents as any,
      examGroups: (examGroups || []) as any,
    });
    if (classes.length === 0) continue;

    const orderOverride = extractDayOrder(
      `${ev.info || ''} ${ev.subInfo || ''}`,
    );
    const dayName = orderOverride || WEEKDAY_LONG[ev.dateObj.getDay()];
    const dateStr = formatVtopDate(ev.dateObj);

    for (const cls of classes) {
      const slotStr = slotStringForTime(
        cls.course,
        dayName,
        cls.time,
        Boolean(cls.isLab),
      );
      generated.push({
        slNo: '',
        date: dateStr,
        slot: slotStr,
        dayTime: `${dayName} ${cls.time}`,
        status: 'Upcoming',
      });
    }
  }

  return filterUnrecordedUpcomingRecords(generated, recordedRecords);
}
