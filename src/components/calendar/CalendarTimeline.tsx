import React from 'react';
import { Badge } from '../ui/Badge';
import type { CalendarEvent, TimetableCourse } from '../../types/vtop';
import { getClassesForDate } from '../../utils/timetable-slots';
import {
  calendarDayKey,
  calendarDayOrderShort,
  calendarMilestoneAnnotation,
  type CalendarDayExtra,
} from './calendarHelpers';

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const formatShortDate = (date: Date): string =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const formatRange = (start: Date, end: Date): string => {
  const sameDay =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth() &&
    start.getDate() === end.getDate();
  if (sameDay) return formatShortDate(start);
  if (
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth()
  ) {
    return `${start.getDate()}–${end.getDate()} ${start.toLocaleDateString('en-GB', { month: 'short' })}`;
  }
  return `${formatShortDate(start)} – ${formatShortDate(end)}`;
};

const groupedShape = (index: number, total: number): string => {
  if (total <= 1) return 'rounded-[16px]';
  if (index === 0) return 'rounded-t-[16px] rounded-b-[4px]';
  if (index === total - 1) return 'rounded-t-[4px] rounded-b-[16px]';
  return 'rounded-[4px]';
};

type TimelineItem =
  | {
      kind: 'merged';
      key: string;
      startDate: Date;
      endDate: Date;
      title: string;
      isHoliday: boolean;
      hasToday: boolean;
      milestone: string | null;
    }
  | {
      kind: 'day';
      key: string;
      day: CalendarEvent;
      extra?: CalendarDayExtra;
      isToday: boolean;
      title: string;
      milestone: string | null;
      dayOrderShort: string | null;
      classes: ReturnType<typeof getClassesForDate>;
    };

function buildTimelineItems({
  days,
  todayStr,
  dayExtras,
  ttCourses,
  allCalendarEvents,
  examGroups,
}: {
  days: CalendarEvent[];
  todayStr: string;
  dayExtras: ReadonlyMap<number, CalendarDayExtra>;
  ttCourses: readonly TimetableCourse[];
  allCalendarEvents: readonly CalendarEvent[];
  examGroups: readonly any[];
}): TimelineItem[] {
  const items: TimelineItem[] = [];
  let pendingMerged: Extract<TimelineItem, { kind: 'merged' }> | null = null;

  const flushMerged = () => {
    if (pendingMerged) {
      items.push(pendingMerged);
      pendingMerged = null;
    }
  };

  for (const day of days) {
    const dateObj =
      day.dateObj instanceof Date ? day.dateObj : new Date(day.dateObj);
    if (isNaN(dateObj.getTime())) continue;
    const isToday = dateObj.toDateString() === todayStr;
    const extra = dayExtras.get(calendarDayKey(dateObj));
    const hasExams = Boolean(day.isExam || (extra && extra.exams.length > 0));
    const hasDas = Boolean(extra && extra.das.length > 0);
    const dayOrderShort = calendarDayOrderShort(day);
    const milestone = calendarMilestoneAnnotation(day.info, day.subInfo);
    const rawInfo = (day.info || '').trim();
    const isSunday = dateObj.getDay() === 0;
    const isSundayBlank =
      isSunday &&
      (!rawInfo || /^sunday$/i.test(rawInfo)) &&
      !day.isHoliday &&
      !hasExams &&
      !hasDas;

    if (!isToday && isSundayBlank) {
      flushMerged();
      continue;
    }

    const title =
      rawInfo ||
      (day.isHoliday
        ? 'Holiday'
        : hasExams
          ? extra?.exams[0]?.examType || 'Exam Day'
          : day.isInstructional
            ? 'Instructional day'
            : '');

    const hasDetailedContent =
      isToday ||
      hasExams ||
      hasDas ||
      Boolean(dayOrderShort) ||
      Boolean(milestone);

    if (!title && !hasDetailedContent) {
      flushMerged();
      continue;
    }

    // Pure event / holiday / quiet instructional days merge directly on the surface (no giant slabs).
    if (!hasDetailedContent && title) {
      const prevEnd = pendingMerged?.endDate;
      const diffDays = prevEnd
        ? Math.round((dateObj.getTime() - prevEnd.getTime()) / 86_400_000)
        : 0;
      if (
        pendingMerged &&
        diffDays === 1 &&
        pendingMerged.title.toLowerCase() === title.toLowerCase() &&
        pendingMerged.isHoliday === Boolean(day.isHoliday)
      ) {
        pendingMerged.endDate = dateObj;
        pendingMerged.hasToday = pendingMerged.hasToday || isToday;
      } else {
        flushMerged();
        pendingMerged = {
          kind: 'merged',
          key: `m-${calendarDayKey(dateObj)}`,
          startDate: dateObj,
          endDate: dateObj,
          title,
          isHoliday: Boolean(day.isHoliday),
          hasToday: isToday,
          milestone,
        };
      }
      continue;
    }

    flushMerged();
    const classes =
      (day.isInstructional || dayOrderShort) &&
      !hasExams &&
      ttCourses.length > 0
        ? getClassesForDate(dateObj, [...ttCourses], day, {
            currentCalendarEvents: allCalendarEvents as any,
            examGroups: examGroups as any,
          })
        : [];
    items.push({
      kind: 'day',
      key: `d-${calendarDayKey(dateObj)}`,
      day: { ...day, dateObj },
      extra,
      isToday,
      title,
      milestone,
      dayOrderShort,
      classes,
    });
  }

  flushMerged();
  return items;
}

/**
 * Desktop port of retop-app's SharedTimelineFeed.kt:
 * - Constrained max-w-2xl centered reading column (never full-width colored slabs)
 * - Merged holidays/vacations/quiet runs centered directly on surface (MergedCalendarDaysRow)
 * - Single day rows with 42px date/weekday rail on left and grouped compact cards on right
 */
export const CalendarTimelineMonth = ({
  days,
  todayStr,
  todayRef,
  dayExtras,
  ttCourses,
  allCalendarEvents,
  examGroups,
  onNavigate,
}: {
  days: CalendarEvent[];
  todayStr: string;
  todayRef: React.RefObject<HTMLDivElement | null>;
  dayExtras: ReadonlyMap<number, CalendarDayExtra>;
  ttCourses: readonly TimetableCourse[];
  allCalendarEvents: readonly CalendarEvent[];
  examGroups: readonly any[];
  onNavigate: (
    view: 'examSchedule' | 'digitalAssignments' | 'timetable',
  ) => void;
}) => {
  const items = React.useMemo(
    () =>
      buildTimelineItems({
        days,
        todayStr,
        dayExtras,
        ttCourses,
        allCalendarEvents,
        examGroups,
      }),
    [days, todayStr, dayExtras, ttCourses, allCalendarEvents, examGroups],
  );

  if (items.length === 0) {
    return (
      <div className="py-4 px-4 rounded-[18px] bg-(--mtrl-sys-color-surface-container) text-xs font-medium text-(--mtrl-sys-color-on-surface-variant) text-center">
        No scheduled events or instructional days for this month.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {items.map((item) => {
        if (item.kind === 'merged') {
          const rangeText = formatRange(item.startDate, item.endDate);
          return (
            <div
              key={item.key}
              ref={item.hasToday ? todayRef : null}
              className="flex items-center gap-2.5 py-2"
            >
              <span aria-hidden="true" className="w-[42px] shrink-0" />
              <div className="flex-1 min-w-0 flex flex-col items-center gap-0.5 text-center">
                <span
                  className={`text-xs font-medium ${
                    item.hasToday
                      ? 'text-(--mtrl-sys-color-tertiary)'
                      : 'text-(--mtrl-sys-color-on-surface-variant)'
                  }`}
                >
                  {item.hasToday ? `${rangeText} (Today)` : rangeText}
                </span>
                <span
                  className={`text-sm font-medium ${
                    item.isHoliday
                      ? 'text-(--mtrl-sys-color-error)'
                      : 'text-(--mtrl-sys-color-primary)'
                  }`}
                >
                  {item.title}
                </span>
                {item.milestone && (
                  <span className="mt-0.5 rounded-lg bg-(--mtrl-sys-color-secondary-container) px-2 py-0.5 text-[11px] font-bold text-(--mtrl-sys-color-on-secondary-container)">
                    {item.milestone}
                  </span>
                )}
              </div>
            </div>
          );
        }

        const weekday = SHORT_WEEKDAYS[item.day.dateObj.getDay()] || '';
        const exams = item.extra?.exams ?? [];
        const das = item.extra?.das ?? [];
        const totalCards =
          (item.day.isHoliday ? 1 : 0) +
          exams.length +
          das.length +
          item.classes.length;
        let cardIdx = 0;

        return (
          <div
            key={item.key}
            ref={item.isToday ? todayRef : null}
            className="flex items-start gap-2.5 py-0.5"
          >
            {/* Left fixed 42px date rail */}
            <div className="w-[42px] shrink-0 flex flex-col items-center pt-0.5">
              <span
                className={`min-w-8 min-h-8 px-1 rounded-full flex items-center justify-center text-sm font-bold leading-none ${
                  item.isToday
                    ? 'bg-(--mtrl-sys-color-tertiary-container) text-(--mtrl-sys-color-on-tertiary-container)'
                    : 'text-(--mtrl-sys-color-on-surface)'
                }`}
              >
                {item.day.dayNumber}
              </span>
              <span
                className={`text-xs font-bold leading-tight ${
                  item.isToday
                    ? 'text-(--mtrl-sys-color-tertiary)'
                    : 'text-(--mtrl-sys-color-on-surface-variant)'
                }`}
              >
                {weekday}
              </span>
            </div>

            {/* Right stacked content */}
            <div className="flex-1 min-w-0 flex flex-col gap-[2px]">
              {!item.day.isHoliday &&
                (item.title || item.dayOrderShort || item.milestone) && (
                  <div className="px-3 py-1.5 flex flex-wrap items-center gap-2 text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
                    <span>
                      {item.title || 'Instructional day'}
                      {item.dayOrderShort &&
                        item.day.subInfo &&
                        ` · ${item.day.subInfo.replace(/[()]/g, '')}`}
                    </span>
                    {item.milestone && (
                      <Badge tone="on-surface">{item.milestone}</Badge>
                    )}
                  </div>
                )}

              {item.day.isHoliday && (
                <div
                  className={`px-3.5 py-2.5 bg-(--mtrl-sys-color-surface-container-high) text-sm font-medium text-(--mtrl-sys-color-error) ${groupedShape(cardIdx++, totalCards)}`}
                >
                  {item.title || 'Holiday'}
                </div>
              )}

              {exams.map((exam, idx) => (
                <button
                  key={`ex-${idx}`}
                  type="button"
                  onClick={() => onNavigate('examSchedule')}
                  className={`flex w-full items-center justify-between gap-3 border-0 bg-(--mtrl-sys-color-tertiary-container) px-3.5 py-2.5 text-left text-(--mtrl-sys-color-on-tertiary-container) cursor-pointer hover:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-tertiary) ${groupedShape(cardIdx++, totalCards)}`}
                >
                  <span className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <span className="text-[13px] font-semibold leading-snug truncate">
                      {exam.courseTitle || exam.courseCode || exam.examType}
                    </span>
                    {exam.examTime && (
                      <span className="text-xs font-medium opacity-80">
                        {exam.examTime}
                      </span>
                    )}
                  </span>
                  {exam.venue && exam.venue !== '-' && (
                    <span className="shrink-0 text-sm font-bold">
                      {exam.venue}
                    </span>
                  )}
                </button>
              ))}

              {das.map((da, idx) => (
                <button
                  key={`da-${idx}`}
                  type="button"
                  onClick={() => onNavigate('digitalAssignments')}
                  className={`flex w-full items-center justify-between gap-3 border-0 bg-(--mtrl-sys-color-secondary-container) px-3.5 py-2.5 text-left text-(--mtrl-sys-color-on-secondary-container) cursor-pointer hover:opacity-95 outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-secondary) ${groupedShape(cardIdx++, totalCards)}`}
                >
                  <span className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <span className="text-[13px] font-semibold leading-snug truncate">
                      {da.title}
                    </span>
                    {da.course && (
                      <span className="text-xs font-medium opacity-80 truncate">
                        {da.course}
                      </span>
                    )}
                  </span>
                  <Badge tone="on-surface">Due</Badge>
                </button>
              ))}

              {item.classes.map((cls, idx) => (
                <button
                  key={`cls-${idx}`}
                  type="button"
                  onClick={() => onNavigate('timetable')}
                  className={`flex w-full items-center justify-between gap-3 border-0 bg-(--mtrl-sys-color-surface-variant) hover:bg-(--mtrl-sys-color-surface-container-highest) px-3.5 py-2 text-left text-(--mtrl-sys-color-on-surface) cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) ${groupedShape(cardIdx++, totalCards)}`}
                >
                  <span className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <span className="flex items-center gap-1.5 text-xs text-(--mtrl-sys-color-on-surface-variant)">
                      <span className="font-bold text-(--mtrl-sys-color-secondary)">
                        {cls.course.slot}
                      </span>
                      <span>{cls.time}</span>
                    </span>
                    <span className="flex items-center gap-1.5 min-w-0">
                      <Badge tone="on-surface">{cls.course.code}</Badge>
                      <span className="text-[13px] font-medium truncate">
                        {cls.course.title}
                      </span>
                    </span>
                    {cls.course.venue && (
                      <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
                        {cls.course.venue}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};
