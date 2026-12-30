import React from 'react';
import { UpcomingClass } from '../../utils/timetable-slots';
import { Assignment, Event } from '../../types/vtop';
import {
  ScheduleRow,
  AssignmentRow,
  EventRow,
  ExamRow,
  HolidayRow,
} from './HomeRows';
import { ExamGroup, isSameDayExam } from '../../parsers/exam-schedule';
import { useDataStore } from '../../store/dataStore';
import {
  useSettingsStore,
  getMaterialThemeColor,
  getMaterialOnThemeColor,
} from '../../utils/settings-store';
import { useIsDark } from '../../hooks/useTheme';
import { parseVtopDate, TimeFormatMode } from '../../utils/formatting';
import { openAssignmentInDA } from '../../utils/daNavigation';

import { MtrlIcon } from '../mtrl';

interface LazyCalendarDayProps {
  d: Date;
  dIdx: number;
  calGridData: any[];
  eventFilter: 'all' | 'classes' | 'assignments' | 'events';
  assignments: Assignment[];
  events: Event[];
  examGroups?: ExamGroup[];
  getClassesForDate: (d: Date, calEvent: any) => UpcomingClass[];
  use24HourTime: TimeFormatMode;

  nowRef: React.RefObject<HTMLDivElement | null>;
  todayRef?: React.RefObject<HTMLDivElement | null>;
  onNavigate?: (link: any) => void;
}

export const LazyCalendarDay = React.memo(
  ({
    d,
    dIdx,
    calGridData,
    eventFilter,
    assignments,
    events,
    examGroups = [],
    getClassesForDate,
    use24HourTime,
    todayRef,
    nowRef,
    onNavigate,
  }: LazyCalendarDayProps) => {
    const calendarEventColor = useSettingsStore(
      (s) => s.settings.calendarEventColor,
    );
    const isDark = useIsDark();
    const [showCompleted, setShowCompleted] = React.useState(false);

    const calHolidayBg = getMaterialThemeColor('red', isDark);
    const calHolidayFg = getMaterialOnThemeColor('red', isDark);
    const calEventBg = getMaterialThemeColor(calendarEventColor, isDark);
    const calEventFg = getMaterialOnThemeColor(calendarEventColor, isDark);

    const isToday =
      d.toDateString() === new Date(2026, 10, 29, 9, 30, 0).toDateString();

    let calEvent: any = null;
    for (const monthData of calGridData) {
      for (const calDay of monthData.days) {
        if (
          calDay.dateObj &&
          new Date(calDay.dateObj).toDateString() === d.toDateString()
        ) {
          calEvent = calDay;
          break;
        }
      }
      if (calEvent) break;
    }

    const classesForDay = getClassesForDate(d, calEvent);

    const dayExams: { exam: any; groupType: string }[] = [];
    if (examGroups && examGroups.length > 0) {
      for (const grp of examGroups) {
        for (const entry of grp.entries) {
          if (entry.examDate && isSameDayExam(entry.examDate, d)) {
            dayExams.push({ exam: entry, groupType: grp.examType });
          }
        }
      }
    }

    const dayEvents: Array<
      | { type: 'class'; data: UpcomingClass }
      | { type: 'assignment'; data: Assignment }
      | { type: 'event'; data: Event }
      | { type: 'exam'; data: { exam: any; groupType: string } }
      | { type: 'calendar'; data: any }
    > = [];

    if (calEvent && (calEvent.info || calEvent.isHoliday)) {
      const isGenericInstructionalText =
        calEvent.info && /instructional\s*day/i.test(calEvent.info);
      if (!isGenericInstructionalText || calEvent.isHoliday) {
        dayEvents.push({ type: 'calendar', data: calEvent });
      }
    }

    if (
      eventFilter === 'all' ||
      eventFilter === 'events' ||
      eventFilter === 'classes'
    ) {
      dayExams.forEach((ex) => dayEvents.push({ type: 'exam', data: ex }));
    }

    if (eventFilter === 'all' || eventFilter === 'classes') {
      const shouldShowClasses = calEvent ? calEvent.isInstructional : true;
      if (shouldShowClasses) {
        classesForDay.forEach((c: any) =>
          dayEvents.push({ type: 'class', data: c }),
        );
      }
    }
    if (eventFilter === 'all' || eventFilter === 'assignments') {
      if (isToday) {
        assignments
          .toSorted((a: any, b: any) => {
            const parseDate = (dStr: string) => {
              const d = parseVtopDate(dStr);
              return d ? d.getTime() : NaN;
            };

            const dateA = parseDate(a.dueDate);
            const dateB = parseDate(b.dueDate);

            if (isNaN(dateA) && isNaN(dateB)) return 0;
            if (isNaN(dateA)) return 1;
            if (isNaN(dateB)) return -1;
            return dateA - dateB;
          })
          .forEach((a: any) => dayEvents.push({ type: 'assignment', data: a }));
      }
    }
    if (eventFilter === 'all' || eventFilter === 'events') {
      const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      events
        .filter((e: any) => e.date === dStr)
        .forEach((e: any) => dayEvents.push({ type: 'event', data: e }));
    }
    if (dayEvents.length === 0 && !isToday) {
      return null;
    }

    const calculateProgress = (evt: any): number => {
      const todayZero = new Date(2026, 10, 29);
      todayZero.setHours(0, 0, 0, 0);

      if (d < todayZero) return 1.0;
      if (!isToday) return 0.0;

      const now = new Date(2026, 10, 29, 9, 30, 0);
      const nowMins = now.getHours() * 60 + now.getMinutes();

      if (evt.type === 'class') {
        const timeParts = evt.data.time.split('-');
        const startStr = timeParts[0].trim();
        const endStr = timeParts.length > 1 ? timeParts[1].trim() : startStr;

        const [sH, sM] = startStr
          .split(':')
          .map((x: string) => parseInt(x, 10) || 0);
        const [eH, eM] = endStr
          .split(':')
          .map((x: string) => parseInt(x, 10) || 0);

        const startMins = sH * 60 + sM;
        const endMins = eH * 60 + eM;

        if (nowMins <= startMins) return 0;
        if (nowMins >= endMins) return 1;
        return (nowMins - startMins) / (endMins - startMins || 1);
      }

      if (evt.type === 'exam') {
        const timeStr = evt.data.exam?.examTime;
        if (timeStr && timeStr.includes('-')) {
          const parts = timeStr.split('-');
          const [sH, sM] = parts[0]
            .trim()
            .split(':')
            .map((x: string) => parseInt(x, 10) || 0);
          const [eH, eM] = parts[1]
            .trim()
            .split(':')
            .map((x: string) => parseInt(x, 10) || 0);

          const startMins = sH * 60 + sM;
          const endMins = eH * 60 + eM;

          if (nowMins <= startMins) return 0;
          if (nowMins >= endMins) return 1;
          return (nowMins - startMins) / (endMins - startMins || 1);
        }
      }

      return evt.isDone ? 1.0 : 0.0;
    };

    const eventsWithStatus = dayEvents.map((evt) => {
      const progress = calculateProgress(evt);
      const isDone = progress >= 1.0;
      return { ...evt, progress, isDone };
    });

    const calendarEvents = eventsWithStatus.filter(
      (e) => e.type === 'calendar',
    );
    const otherEvents = eventsWithStatus.filter((e) => e.type !== 'calendar');
    const doneEvents = otherEvents.filter((e) => e.isDone);
    const upcomingEvents = otherEvents.filter((e) => !e.isDone);

    return (
      <div
        ref={isToday ? todayRef : undefined}
        className="@container py-[2px] flex gap-2.5 items-start relative select-none animate-home-item"
        style={{ animationDelay: `${Math.min(dIdx, 8) * 40}ms` }}
      >
        {/* Left Date Column */}
        <div className="flex flex-col items-center shrink-0 min-w-[40px] pt-[2px] sticky top-4 h-fit z-10 select-none">
          <div
            className={`flex items-center justify-center font-bold tracking-normal transition-all min-w-8 h-8 px-1 rounded-full text-[14px] leading-5 ${
              isToday
                ? 'bg-(--mtrl-sys-color-tertiary-container) text-(--mtrl-sys-color-on-tertiary-container)'
                : 'bg-transparent text-(--mtrl-sys-color-on-surface)'
            }`}
          >
            {d.getDate()}
          </div>
          <div
            className={`text-[12px] leading-4 font-bold tracking-normal whitespace-nowrap ${
              isToday
                ? 'text-(--mtrl-sys-color-tertiary)'
                : 'text-(--mtrl-sys-color-on-surface-variant)'
            }`}
          >
            {d.toLocaleDateString('en-US', { weekday: 'short' })}
          </div>
        </div>
        {/* Right Content Area */}
        <div className="flex flex-col gap-[2px] flex-1 min-w-0">
          {/* Holiday row */}
          {calEvent?.isHoliday && (
            <HolidayRow
              text={
                calEvent.info
                  ? calEvent.info.replace(/^holiday\s*[:•\-]?\s*/i, '').trim()
                  : 'No Classes'
              }
            />
          )}

          {/* Exam Day line */}
          {dayExams.length > 0 ? (
            <div className="w-full text-left px-3 py-1 text-[12px] leading-4 font-medium tracking-normal text-(--accent-base) select-none">
              {dayExams[0]?.groupType
                ? `${dayExams[0].groupType} Examination`
                : 'Examination Day'}
            </div>
          ) : (
            calEvent?.info &&
            /exam|cat\s*\d|fat|mid\s*term/i.test(calEvent.info) && (
              <div className="w-full text-left px-3 py-1 text-[12px] leading-4 font-medium tracking-normal text-(--accent-base) select-none">
                {calEvent.info.trim()}
              </div>
            )
          )}

          {isToday && dayEvents.length === 0 && (
            <div className="w-full text-left py-2 text-xs font-medium text-(--text-muted) select-none">
              No events
            </div>
          )}

          {(() => {
            const renderGroupedEvents = (
              eventList: any[],
              keyPrefix: string,
            ) => {
              const groups: Array<{ type: string; items: any[] }> = [];
              eventList.forEach((item) => {
                const lastGroup = groups[groups.length - 1];
                if (lastGroup && lastGroup.type === item.type) {
                  lastGroup.items.push(item);
                } else {
                  groups.push({ type: item.type, items: [item] });
                }
              });

              return groups.map((group, gIdx) => (
                <div
                  key={`${keyPrefix}-group-${gIdx}`}
                  className="flex flex-col gap-[2px]"
                >
                  {group.items.map((evt, i) => {
                    const radiusClass = 'rounded-[14px]';
                    return (
                      <div
                        key={`${keyPrefix}-${gIdx}-${i}`}
                        className={
                          evt.isDone || keyPrefix.includes('done')
                            ? 'opacity-40 grayscale contrast-75 saturate-0'
                            : 'opacity-100'
                        }
                      >
                        {evt.type === 'class' ? (
                          <ScheduleRow
                            item={evt.data as UpcomingClass}
                            onClick={() => {
                              if ((evt.data as UpcomingClass)?.course?.code) {
                                useDataStore
                                  .getState()
                                  .setHighlightedCourseCode(
                                    (evt.data as UpcomingClass).course.code,
                                  );
                              }
                              onNavigate &&
                                onNavigate({
                                  title: 'Timetable',
                                  url: 'academics/common/StudentTimeTable',
                                  category: 'Academics',
                                });
                            }}
                            use24HourTime={use24HourTime}
                            progress={evt.progress}
                            className={radiusClass}
                          />
                        ) : evt.type === 'assignment' ? (
                          <AssignmentRow
                            assignment={evt.data as Assignment}
                            onClick={(assignment) =>
                              onNavigate &&
                              openAssignmentInDA(assignment, onNavigate)
                            }
                            progress={evt.progress}
                            className={radiusClass}
                          />
                        ) : evt.type === 'exam' ? (
                          <ExamRow
                            exam={(evt.data as any).exam}
                            groupType={(evt.data as any).groupType}
                            showGroupPill={false}
                            onClick={() =>
                              onNavigate &&
                              onNavigate({
                                title: 'Exam Schedule',
                                url: 'examinations/StudExamSchedule',
                                category: 'Examinations',
                              })
                            }
                            use24HourTime={use24HourTime}
                            progress={evt.progress}
                            className={radiusClass}
                          />
                        ) : evt.type === 'calendar' ? (
                          evt.data.isHoliday ? (
                            <React.Fragment />
                          ) : (
                            <div
                              className={`w-full text-left px-3 py-2 flex flex-col gap-0.5 tracking-normal ${radiusClass}`}
                              style={{
                                backgroundColor: calEventBg,
                                color: calEventFg,
                              }}
                            >
                              <span className="text-[14px] leading-[18px] font-medium tracking-normal truncate">
                                {evt.data.info}
                              </span>
                              {evt.data.subInfo && (
                                <span className="text-[12px] leading-4 font-medium tracking-normal text-(--text-muted) truncate">
                                  {evt.data.subInfo}
                                </span>
                              )}
                            </div>
                          )
                        ) : (
                          <EventRow
                            event={evt.data as Event}
                            progress={evt.progress}
                            className={radiusClass}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              ));
            };

            return (
              <>
                {isToday && doneEvents.length > 0 ? (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowCompleted((v) => !v)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[14px] text-[12px] leading-4 font-semibold tracking-normal text-(--mtrl-sys-color-on-surface-variant) hover:text-(--mtrl-sys-color-on-surface) transition-colors cursor-pointer bg-transparent border-0"
                    >
                      <span>Completed · {doneEvents.length}</span>
                      <MtrlIcon
                        name="keyboard_arrow_down"
                        className={`text-[18px] shrink-0 transition-transform duration-200 ${showCompleted ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {showCompleted && (
                      <div className="mt-[2px] flex flex-col gap-[2px]">
                        {renderGroupedEvents(doneEvents, 'done')}
                      </div>
                    )}
                  </div>
                ) : (
                  renderGroupedEvents(doneEvents, 'done')
                )}

                {isToday && <div ref={nowRef} className="scroll-mt-[40vh]" />}

                {renderGroupedEvents(upcomingEvents, 'upcoming')}
              </>
            );
          })()}
        </div>
      </div>
    );
  },
);
