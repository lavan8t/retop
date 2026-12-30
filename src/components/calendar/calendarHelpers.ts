import type {
  Assignment,
  CalendarEvent,
  TimetableCourse,
} from '../../types/vtop';
import { parseVtopDate } from '../../utils/formatting';
import { extractDayOrder } from '../../utils/semesterContinuity';
import { getClassesForDate } from '../../utils/timetable-slots';

export type CalendarTileCategory =
  'holiday' | 'exam' | 'instructional' | 'event' | 'plain';

export interface CalendarDayExam {
  courseCode: string;
  courseTitle: string;
  examType: string;
  examTime: string;
  venue: string;
}

export interface CalendarDayDA {
  title: string;
  course: string;
}

export interface CalendarDayExtra {
  exams: CalendarDayExam[];
  das: CalendarDayDA[];
}

export const calendarDayKey = (date: Date): number =>
  date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();

/** Matches retop-app's calendarCountLabel(): dot for 1, digit for 2..9, "9+" for 10+. */
export const calendarCountLabel = (count: number): string | null => {
  if (count <= 1) return null;
  if (count <= 9) return String(count);
  return '9+';
};

export const calendarDayOrderShort = (day: CalendarEvent): string | null => {
  const order = extractDayOrder(`${day.info || ''} ${day.subInfo || ''}`);
  return order ? order.slice(0, 3) : null;
};

/** Exact port of retop-app's CalendarPopupMath.kt calendarMilestoneAnnotation(). */
export function calendarMilestoneAnnotation(
  info: string,
  subInfo = '',
): string | null {
  const text = `${info || ''} ${subInfo || ''}`;
  const hasExamToken = [
    'fat',
    'final assessment',
    'examination',
    'exam',
    'assessment test',
    'cat',
  ].some((token) => text.toLowerCase().includes(token));

  if (/last\s+instruction(al)?(\s+day)?/i.test(text)) {
    return 'Last instructional day';
  }
  if (
    !hasExamToken &&
    /(commencement of|classes commence|re-?opening)/i.test(text)
  ) {
    return 'Commencement of classes';
  }
  return null;
}

export function calendarPopupClassCountLabel(
  classCount: number,
  labCount = 0,
): string {
  if (labCount <= 0 && classCount <= 0) return 'No classes';
  const parts: string[] = [];
  if (labCount > 0) parts.push(labCount === 1 ? '1 lab' : `${labCount} labs`);
  if (classCount > 0) {
    parts.push(classCount === 1 ? '1 class' : `${classCount} classes`);
  }
  return parts.join(', ');
}

export function buildCalendarDayExtras({
  assignments,
  examGroups,
}: {
  assignments?: readonly Assignment[];
  examGroups?: readonly any[];
}): Map<number, CalendarDayExtra> {
  const map = new Map<number, CalendarDayExtra>();
  const ensure = (key: number): CalendarDayExtra => {
    let entry = map.get(key);
    if (!entry) {
      entry = { exams: [], das: [] };
      map.set(key, entry);
    }
    return entry;
  };

  if (Array.isArray(examGroups)) {
    for (const group of examGroups) {
      const groupType = String(group?.examType || group?.title || 'Exam');
      const entries = Array.isArray(group?.entries) ? group.entries : [];
      for (const item of entries) {
        const rawDate = item?.examDate || item?.date || item?.dateStr;
        const parsed = rawDate ? parseVtopDate(String(rawDate)) : null;
        if (!parsed || isNaN(parsed.getTime())) continue;
        ensure(calendarDayKey(parsed)).exams.push({
          courseCode: String(item?.courseCode || item?.code || ''),
          courseTitle: String(item?.courseTitle || item?.title || ''),
          examType: String(item?.examTitle || groupType),
          examTime: String(item?.examTime || item?.time || ''),
          venue: String(item?.venue || ''),
        });
      }
    }
  }

  if (Array.isArray(assignments)) {
    for (const da of assignments) {
      const dateObj =
        typeof da.dueDateMs === 'number' && da.dueDateMs > 0
          ? new Date(da.dueDateMs)
          : parseVtopDate(da.dueDate || '');
      if (!dateObj || isNaN(dateObj.getTime())) continue;
      ensure(calendarDayKey(dateObj)).das.push({
        title: da.title || 'Assignment',
        course: da.course || '',
      });
    }
  }

  return map;
}

export function calendarTileCategory(
  day: CalendarEvent,
  extra?: CalendarDayExtra,
): CalendarTileCategory {
  const hasExam = Boolean(day.isExam || (extra && extra.exams.length > 0));
  const hasOrder = Boolean(calendarDayOrderShort(day));
  if (day.isHoliday) return 'holiday';
  if (hasExam) return 'exam';
  if (day.isInstructional || hasOrder) return 'instructional';
  if ((day.info || '').trim()) return 'event';
  return 'plain';
}

export function hasCalendarCellContent(
  day: CalendarEvent,
  extra?: CalendarDayExtra,
): boolean {
  return Boolean(
    day.isHoliday ||
    day.isExam ||
    day.isInstructional ||
    (day.info || '').trim() ||
    (day.subInfo || '').trim() ||
    (extra && (extra.exams.length > 0 || extra.das.length > 0)),
  );
}

export function formatCalendarPopupTitle(
  day: CalendarEvent,
  extra?: CalendarDayExtra,
): string {
  const raw = (day.info || '').trim();
  if (day.isHoliday) return raw || 'Holiday';
  if (day.isExam || (extra && extra.exams.length > 0)) {
    return raw || extra?.exams[0]?.examType || 'Exam Day';
  }
  if (day.isInstructional) {
    if (!raw || /^instructional\s+day$/i.test(raw)) return 'Instructional day';
    return raw;
  }
  if (raw) return raw;
  return calendarDayOrderShort(day) ? 'Instructional day' : 'Event';
}

export function computeDayScheduleCounts({
  day,
  ttCourses,
  allCalendarEvents,
  examGroups,
}: {
  day: CalendarEvent;
  ttCourses: readonly TimetableCourse[];
  allCalendarEvents: readonly CalendarEvent[];
  examGroups: readonly any[];
}): { classCount: number; labCount: number } {
  if (!ttCourses.length || !day.dateObj) {
    return { classCount: 0, labCount: 0 };
  }
  const classes = getClassesForDate(day.dateObj, [...ttCourses], day, {
    currentCalendarEvents: allCalendarEvents as any,
    examGroups: examGroups as any,
  });
  let classCount = 0;
  let labCount = 0;
  for (const cls of classes) {
    if (cls.isLab) labCount++;
    else classCount++;
  }
  return { classCount, labCount };
}
