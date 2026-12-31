import {
  TimetableCourse,
  CalendarEvent,
  CourseSummary,
  DetailedAttendanceCourse,
} from '../types/vtop';
import { normalizeCourseCode } from './courseCodeMatching';
import { parseVtopDate } from './formatting';
import { getCampusSlots, DAYS } from './timetable-slots';

export interface AttendanceForecast {
  futureScheduledClasses: number;
  safeSkips: number;
  requiredToPass: number;
  classesNeededBeforeExam: number;
  status: 'SAFE' | 'WARNING' | 'CRITICAL';
  examStartDate: Date | null;
  examName: string | null;
}

export interface ForecastBaseline {
  attended: number;
  total: number;
  source: 'detailed' | 'dashboard' | 'none';
}

/**
 * Detailed attendance is authoritative. Dashboard summary rows carry only a
 * percentage (total 0), so they are used solely when no real totals exist —
 * modelled as a 100-class baseline so 0/0 never reads as a critical deficit.
 */
export function resolveForecastBaseline(
  courseCode: string,
  detailed: DetailedAttendanceCourse[],
  dashboard: CourseSummary[],
): ForecastBaseline {
  const key = normalizeCourseCode(courseCode);
  if (!key) return { attended: 0, total: 0, source: 'none' };
  const matchesCode = (value: string): boolean =>
    normalizeCourseCode(value) === key;
  const matchesTitle = (value: string | undefined): boolean =>
    !!value && value.toLowerCase().includes(key);

  const detailedCourse = (detailed || []).find(
    (c) => matchesCode(c.courseCode) || matchesTitle(c.courseTitle),
  );
  if (detailedCourse && detailedCourse.total > 0) {
    return {
      attended: detailedCourse.attended || 0,
      total: detailedCourse.total,
      source: 'detailed',
    };
  }

  const summary = (dashboard || []).find(
    (c) => matchesCode(c.code) || matchesTitle(c.name),
  );
  const attendanceText = summary?.attendance?.trim() || '';
  const percentage = parseFloat(attendanceText);
  // Detailed-to-summary rows carry real counts even when their rounded display
  // is a bare '0'; only a zero total means "no classes conducted yet".
  if (typeof summary?.total === 'number' && summary.total > 0) {
    return {
      attended:
        typeof summary.attended === 'number'
          ? summary.attended
          : Math.round(percentage) || 0,
      total: summary.total,
      source: 'dashboard',
    };
  }
  const explicitZero = /^0(?:\.0+)?\s*%$/.test(attendanceText);
  const noConductedClasses =
    typeof summary?.total === 'number' && summary.total <= 0;
  if (
    !noConductedClasses &&
    Number.isFinite(percentage) &&
    (percentage > 0 || explicitZero)
  ) {
    return {
      attended: Math.round(percentage),
      total: 100,
      source: 'dashboard',
    };
  }

  return { attended: 0, total: 0, source: 'none' };
}

export const calculateAttendanceForecast = (
  courseCode: string,
  attended: number,
  total: number,
  timetable: TimetableCourse[],
  calendarEvents: CalendarEvent[],
  examGroups: any[] = [],
): AttendanceForecast => {
  const course = timetable.find(
    (c) => c.code === courseCode || c.title?.includes(courseCode),
  );

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  let examStartDate: Date | null = null;
  let examName: string | null = null;

  // 1. Check examGroups array first for course-specific exam
  if (Array.isArray(examGroups) && examGroups.length > 0) {
    examGroups.forEach((group: any) => {
      if (group.entries && Array.isArray(group.entries)) {
        group.entries.forEach((entry: any) => {
          if (entry.courseCode === courseCode || entry.code === courseCode) {
            const rawDate = entry.examDate || entry.date || entry.dateStr;
            const d = rawDate
              ? parseVtopDate(rawDate) || new Date(rawDate)
              : null;
            if (d && !isNaN(d.getTime()) && d >= today) {
              if (!examStartDate || d < examStartDate) {
                examStartDate = d;
                examName = group.title || entry.examTitle || 'Upcoming Exam';
              }
            }
          }
        });
      }
    });
  }

  // 2. Fallback to calendarEvents for generic exam date
  if (!examStartDate && calendarEvents && calendarEvents.length > 0) {
    const sortedEvents = [...calendarEvents]
      .filter((e) => e.dateObj && e.dateObj >= today)
      .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

    for (const event of sortedEvents) {
      if (event.isExam) {
        examStartDate = event.dateObj;
        examName = event.info || event.subInfo || 'Upcoming Exam';
        break;
      }
    }
    if (!examStartDate && sortedEvents.length > 0) {
      examStartDate = sortedEvents[sortedEvents.length - 1].dateObj;
      examName = 'End of Semester';
    }
  }

  // 3. Calculate weekly slots for this course
  let weeklyClassesCount = 0;
  const courseDays = new Set<string>();

  const slotsMap = getCampusSlots();
  if (course && course.slot) {
    const individualSlots = course.slot.split('+').map((s) => s.trim());
    DAYS.forEach((dayName) => {
      const dayConfig = slotsMap[dayName];
      if (!dayConfig) return;
      const matchingTheory = dayConfig.Theory.filter((s) =>
        individualSlots.includes(s),
      ).length;
      const matchingLab = dayConfig.Lab.filter((s) =>
        individualSlots.includes(s),
      ).length;
      const count = matchingTheory + matchingLab;
      if (count > 0) {
        courseDays.add(dayName);
        weeklyClassesCount += count;
      }
    });
  }

  // 4. Calculate future scheduled classes
  let futureScheduledClasses = 0;

  if (courseDays.size > 0 && course?.slot) {
    const individualSlots = course.slot.split('+').map((s) => s.trim());
    if (examStartDate && calendarEvents.length > 0) {
      calendarEvents.forEach((event) => {
        if (
          event.dateObj >= today &&
          event.dateObj < examStartDate! &&
          !event.isHoliday
        ) {
          const jsDay = event.dateObj.getDay();
          const dayName = jsDay === 0 ? 'Sunday' : DAYS[jsDay - 1];
          if (courseDays.has(dayName)) {
            const dayConfig = slotsMap[dayName];
            if (dayConfig) {
              const matchingTheory = dayConfig.Theory.filter((s) =>
                individualSlots.includes(s),
              ).length;
              const matchingLab = dayConfig.Lab.filter((s) =>
                individualSlots.includes(s),
              ).length;
              futureScheduledClasses += matchingTheory + matchingLab;
            }
          }
        }
      });
    } else {
      // Default: estimate ~6 remaining weeks of classes if calendar not full
      futureScheduledClasses = weeklyClassesCount * 6;
    }
  } else {
    // Basic estimate if timetable slot missing
    futureScheduledClasses = 10;
  }

  const futureTotal = total + futureScheduledClasses;
  const targetRequired = 0.75 * futureTotal;

  // Safe skips: how many classes can be skipped while staying >= 75%
  const safeSkipsFloat = attended + futureScheduledClasses - targetRequired;
  const safeSkips = Math.max(0, Math.floor(safeSkipsFloat));

  // Classes needed before exam to reach/maintain 75%
  const neededFloat = targetRequired - attended;
  const classesNeededBeforeExam = Math.max(0, Math.ceil(neededFloat));

  let status: 'SAFE' | 'WARNING' | 'CRITICAL' = 'SAFE';
  if (total <= 0) {
    // No conducted classes means there is no deficit to flag.
    status = 'SAFE';
  } else if (safeSkips > 2) status = 'SAFE';
  else if (safeSkips > 0) status = 'WARNING';
  else status = 'CRITICAL';

  let requiredToPass = 0;
  if (status === 'CRITICAL' || (total > 0 && attended / total < 0.75)) {
    // Current absolute deficit to reach 75% on past conducted classes
    requiredToPass = Math.max(0, Math.ceil(3 * total - 4 * attended));
  }

  return {
    futureScheduledClasses,
    safeSkips,
    requiredToPass,
    classesNeededBeforeExam,
    status,
    examStartDate,
    examName: examName || 'Exams',
  };
};
