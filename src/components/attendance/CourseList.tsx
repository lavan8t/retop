import { useMemo, type KeyboardEvent } from 'react';
import type { DetailedAttendanceCourse } from '../../types/vtop';
import { Badge } from '../ui/Badge';
import {
  attendanceTone,
  displayPercentage,
  TONE_LABEL,
  type AttendanceTone,
} from './attendanceView';

const TONE_TEXT: Record<AttendanceTone, string> = {
  na: 'text-(--mtrl-sys-color-on-surface-variant)',
  critical: 'text-(--att-danger)',
  warning: 'text-(--att-warn)',
  safe: 'text-(--att-safe)',
  neutral: 'text-(--mtrl-sys-color-on-surface-variant)',
};

export const courseKey = (course: DetailedAttendanceCourse): string =>
  `${course.courseId}-${course.classType}`;

/** Sorts courses from lowest to highest attendance %, placing unconducted (N/A) rows last. */
export const sortCoursesLowToHigh = (
  courses: readonly DetailedAttendanceCourse[],
): DetailedAttendanceCourse[] => {
  const pctOf = (c: DetailedAttendanceCourse): number => {
    if (c.total > 0) return (c.attended / c.total) * 100;
    return Number.isFinite(c.percentage) && c.total > 0
      ? c.percentage
      : Number.POSITIVE_INFINITY;
  };
  return [...courses].sort((a, b) => {
    const diff = pctOf(a) - pctOf(b);
    if (Math.abs(diff) > 1e-6) return diff;
    return (a.courseTitle || '').localeCompare(b.courseTitle || '');
  });
};

/**
 * Attendance overview list matching retop-app's AttendanceDetailCard:
 * - Sorted low-to-high attendance % (unconducted courses last)
 * - No course code on left rows (course title + attended/total ratio + optional Debarred badge)
 * - Bare bold expanded percentage on the right (no background pill)
 * - No .mtrl-list overflow clipping so every course scrolls cleanly without cutting the bottom row
 */
export const CourseList = ({
  courses,
  selectedKey,
  isNinePointer,
  onSelect,
}: {
  courses: DetailedAttendanceCourse[];
  selectedKey: string | null;
  isNinePointer: boolean;
  onSelect: (key: string) => void;
}) => {
  const sortedCourses = useMemo(() => sortCoursesLowToHigh(courses), [courses]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const idx = sortedCourses.findIndex((c) => courseKey(c) === selectedKey);
    if (sortedCourses.length === 0) return;
    let nextIdx = -1;
    if (event.key === 'ArrowDown') nextIdx = (idx + 1) % sortedCourses.length;
    else if (event.key === 'ArrowUp')
      nextIdx = (idx - 1 + sortedCourses.length) % sortedCourses.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = sortedCourses.length - 1;
    if (nextIdx >= 0) {
      event.preventDefault();
      onSelect(courseKey(sortedCourses[nextIdx]));
    }
  };

  return (
    <div
      role="listbox"
      aria-label="Courses"
      onKeyDown={handleKeyDown}
      className="flex shrink-0 flex-col gap-[2px] pt-1 overflow-visible"
    >
      {sortedCourses.map((course, idx) => {
        const key = courseKey(course);
        const tone = attendanceTone(
          course.percentage,
          isNinePointer,
          course.total,
        );
        const selected = key === selectedKey;
        const isFirst = idx === 0;
        const isLast = idx === sortedCourses.length - 1;
        const isBelow = course.debarStatus !== '-' || tone === 'critical';
        return (
          <button
            key={key}
            type="button"
            role="option"
            aria-selected={selected}
            aria-current={selected ? 'true' : undefined}
            aria-label={`${course.courseTitle}, ${displayPercentage(course.percentage, course.total)} attendance, ${TONE_LABEL[tone]}`}
            data-course-key={key}
            onClick={() => onSelect(key)}
            className={`group flex w-full shrink-0 items-center justify-between gap-3 px-4 py-3 text-left border-0 cursor-pointer active:scale-[0.99] transition-[transform,background-color] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) ${
              isFirst ? 'rounded-t-[18px]' : 'rounded-t-[4px]'
            } ${isLast ? 'rounded-b-[18px]' : 'rounded-b-[4px]'} ${
              selected
                ? 'bg-(--mtrl-sys-color-surface-container-highest) text-(--mtrl-sys-color-on-surface)'
                : 'bg-(--mtrl-sys-color-surface-container-high) hover:bg-(--mtrl-sys-color-surface-container-highest) text-(--mtrl-sys-color-on-surface)'
            }`}
          >
            <div className="flex flex-col min-w-0 flex-1 gap-0.5">
              <span className="text-[14px] font-medium leading-snug break-words">
                {course.courseTitle}
              </span>
              {(course.total > 0 || course.debarStatus !== '-') && (
                <span className="flex items-center gap-1.5 text-[11px]">
                  {course.total > 0 && (
                    <span
                      className={`font-medium ${
                        isBelow
                          ? 'text-(--att-danger)'
                          : 'text-(--mtrl-sys-color-on-surface-variant)'
                      }`}
                    >
                      {course.attended}/{course.total}
                    </span>
                  )}
                  {course.debarStatus !== '-' && (
                    <Badge tone="error">Debarred</Badge>
                  )}
                </span>
              )}
            </div>
            <span
              className={`shrink-0 pl-2 font-expanded font-extrabold text-[22px] leading-none whitespace-nowrap ${TONE_TEXT[tone]}`}
            >
              {displayPercentage(course.percentage, course.total)}
            </span>
          </button>
        );
      })}
    </div>
  );
};
