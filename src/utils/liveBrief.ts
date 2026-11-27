import type { Assignment } from '../types/vtop';
import type { ExamGroup } from '../parsers/exam-schedule';
import type { UpcomingClass } from './timetable-slots';

export type LiveBriefState =
  | 'ongoing-class'
  | 'assignment-today'
  | 'upcoming-class'
  | 'upcoming-exam'
  | 'future-assignment'
  | 'holiday'
  | 'all-clear';

export interface LiveBrief {
  state: LiveBriefState;
  title: string;
  subtitle: string;
  badge: string;
  icon: 'class' | 'assignment' | 'exam' | 'holiday' | 'clear';
  nav: { title: string; url: string; category: string };
}

export interface LiveBriefInput {
  now?: Date;
  classes: UpcomingClass[];
  assignments: Assignment[];
  exams: ExamGroup[];
  holidays: string[];
}

// shortcut: assumes the browser clock is IST, matching VIT timetable times;
// upgrade to an explicit Asia/Kolkata zone if non-IST users appear.
const midnight = (d: Date): Date => {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

const sameDay = (a: Date, b: Date): boolean => a.toDateString() === b.toDateString();

const parseDate = (value: string): Date | null => {
  if (!value) return null;
  const iso = value.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]);
  const parsed = new Date(value.replace(/[-/.]/g, ' '));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const minutesOf = (value: string): number | null => {
  const match = value.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!match) return null;
  let hours = +match[1] % 12;
  if (match[3]?.toUpperCase() === 'PM') hours += 12;
  return hours * 60 + +match[2];
};

const timeRange = (value: string): { start: number; end: number } | null => {
  const times = value.split('-').map((part) => minutesOf(part));
  if (times.length === 1 && times[0] !== null) {
    return { start: times[0], end: times[0] + 60 };
  }
  if (times[0] === null || times[1] === null) return null;
  return { start: times[0], end: times[1] };
};

const daysBetween = (a: Date, b: Date): number =>
  Math.round((midnight(a).getTime() - midnight(b).getTime()) / 86_400_000);

const durationBadge = (minutes: number): string => {
  const safe = Math.max(0, minutes);
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return hours > 0 ? `In ${hours}h ${rest}m` : `In ${rest}m`;
};

export const resolveLiveBrief = (input: LiveBriefInput): LiveBrief => {
  const now = input.now ?? new Date();
  const today = midnight(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  // 1. Ongoing class: five-minute grace before the scheduled start.
  for (const item of input.classes) {
    const range = timeRange(item.time);
    if (!range) continue;
    if (nowMinutes >= range.start - 5 && nowMinutes <= range.end) {
      const left = Math.max(0, range.end - nowMinutes);
      return {
        state: 'ongoing-class',
        title: item.course.title || item.course.code,
        subtitle: `${item.course.venue || 'Venue TBA'} · ${item.time}`,
        badge: left === 0 ? 'Ongoing' : `${left}m left`,
        icon: 'class',
        nav: { title: 'Timetable', url: 'academics/common/TimeTable', category: 'Academics' },
      };
    }
  }

  // 2. Assignment due today (23:59 cutoff).
  const pending = input.assignments.filter(
    (a) => !/submitted|graded/i.test(a.status || ''),
  );
  const dueToday = pending
    .map((a) => ({ assignment: a, date: parseDate(a.dueDate) }))
    .filter((entry) => entry.date && sameDay(entry.date, today));
  if (dueToday.length > 0) {
    const { assignment } = dueToday[0];
    const endOfDay = new Date(today);
    endOfDay.setHours(23, 59, 0, 0);
    return {
      state: 'assignment-today',
      title: `${assignment.title} (${assignment.course})`,
      subtitle: 'Due tonight',
      badge: durationBadge(
        Math.round((endOfDay.getTime() - now.getTime()) / 60_000),
      ),
      icon: 'assignment',
      nav: { title: 'Assignments', url: 'examinations/StudentDA', category: 'Examinations' },
    };
  }

  // 3. Next class today.
  const upcoming = input.classes
    .map((item) => ({ item, range: timeRange(item.time) }))
    .filter((entry) => entry.range && entry.range.start > nowMinutes)
    .sort((a, b) => a.range!.start - b.range!.start);
  if (upcoming.length > 0) {
    const { item, range } = upcoming[0];
    return {
      state: 'upcoming-class',
      title: item.course.title || item.course.code,
      subtitle: `${item.course.venue || 'Venue TBA'} · Starts at ${item.time}`,
      badge: durationBadge((range!.start - nowMinutes) * 60_000),
      icon: 'class',
      nav: { title: 'Timetable', url: 'academics/common/TimeTable', category: 'Academics' },
    };
  }

  // 4. Nearest upcoming exam.
  const exams = input.exams
    .flatMap((group) => group.entries.map((entry) => ({ group, entry })))
    .map(({ group, entry }) => ({ group, entry, date: parseDate(entry.examDate) }))
    .filter(({ date }) => date && date.getTime() >= today.getTime())
    .sort((a, b) => a.date!.getTime() - b.date!.getTime());
  if (exams.length > 0) {
    const { group, entry, date } = exams[0];
    const days = daysBetween(date!, today);
    return {
      state: 'upcoming-exam',
      title: `${entry.courseTitle} (${entry.courseCode})`,
      subtitle: `${group.examType} · ${entry.venue || 'Venue TBA'}`,
      badge: days <= 1 ? 'Tomorrow' : `In ${days} days`,
      icon: 'exam',
      nav: { title: 'Exam Schedule', url: 'examinations/ExamSchedule', category: 'Examinations' },
    };
  }

  // 5. Next assignment on a future date.
  const future = pending
    .map((assignment) => ({ assignment, date: parseDate(assignment.dueDate) }))
    .filter(({ date }) => date && date.getTime() > today.getTime())
    .sort((a, b) => a.date!.getTime() - b.date!.getTime());
  if (future.length > 0) {
    const { assignment, date } = future[0];
    return {
      state: 'future-assignment',
      title: assignment.title,
      subtitle: `${assignment.course} · ${assignment.dueDate}`,
      badge: `Due in ${daysBetween(date!, today)} days`,
      icon: 'assignment',
      nav: { title: 'Assignments', url: 'examinations/StudentDA', category: 'Examinations' },
    };
  }

  // 6. Academic holiday today.
  if (input.holidays.length > 0) {
    return {
      state: 'holiday',
      title: input.holidays[0],
      subtitle: 'No classes scheduled',
      badge: 'Holiday',
      icon: 'holiday',
      nav: { title: 'Academic Calendar', url: 'academics/common/CalendarPreview', category: 'Academics' },
    };
  }

  // 7. Fallback.
  return {
    state: 'all-clear',
    title: 'All Clear',
    subtitle: 'No classes or pending tasks remaining',
    badge: 'Done',
    icon: 'clear',
    nav: { title: 'Academic Calendar', url: 'academics/common/CalendarPreview', category: 'Academics' },
  };
};
