import React, { useMemo, useState, useEffect } from 'react';
import { TimetableCourse, CourseSummary } from '../../types/vtop';
import {
  getGridPositions,
  getCampusSlotTimings,
  DAYS,
} from '../../utils/timetable-slots';
import { currentCampus } from '../../utils/campus';
import { Pill } from '../ui/Pill';
import { MtrlButtonGroup, MtrlIcon } from '../mtrl';
import {
  getCourseAcronym,
  formatTimeStr,
  TimeFormatMode,
} from '../../utils/formatting';

import { useDataStore } from '../../store/dataStore';

export const TimetableWeek = React.memo(
  ({
    courses,
    attendance,
    use24HourTime = '12h' as TimeFormatMode,

    onSelectCourse,
  }: {
    courses: TimetableCourse[];
    attendance: CourseSummary[];
    use24HourTime?: TimeFormatMode;

    onSelectCourse?: (code: string) => void;
  }) => {
    const campus = currentCampus();
    const slotTimings = getCampusSlotTimings(campus);

    const activeDays = useMemo(() => {
      const hasSaturday = courses.some((c) =>
        getGridPositions(c.slot, campus).some((p) => p.day === 5),
      );
      return hasSaturday ? DAYS.slice(0, 6) : DAYS.slice(0, 5);
    }, [courses, campus]);

    const [now, setNow] = useState(new Date());
    // Clamp into the rendered buttons: Saturdays only exist when a course
    // uses day 5, so without one the last active day (Friday) wins.
    const currentDayIndex = Math.max(
      0,
      Math.min(activeDays.length - 1, now.getDay() - 1),
    );
    const [selectedDay, setSelectedDay] = useState(currentDayIndex);

    const [selectedCourse, setSelectedCourse] = useState<{
      data: TimetableCourse;
      position: { x: number; y: number };
    } | null>(null);

    useEffect(() => {
      const timer = setInterval(() => setNow(new Date()), 60000);
      return () => clearInterval(timer);
    }, []);

    useEffect(() => {
      const handleDocumentClick = (e: MouseEvent) => {
        const target = e.target as HTMLElement | null;
        const isTileButton =
          target && typeof target.closest === 'function'
            ? target.closest('button[data-tile="true"]')
            : null;
        if (isTileButton) return;
        setSelectedCourse(null);
      };
      window.addEventListener('click', handleDocumentClick);
      return () => window.removeEventListener('click', handleDocumentClick);
    }, []);

    const schedule = useMemo(() => {
      const map: Record<number, Record<number, TimetableCourse>> = {};
      activeDays.forEach((_, i) => (map[i] = {}));

      courses.forEach((course) => {
        const positions = getGridPositions(course.slot, campus);
        positions.forEach((pos) => {
          if (map[pos.day]) {
            map[pos.day][pos.col] = course;
          }
        });
      });
      return map;
    }, [courses, activeDays, campus]);

    const formatSlotRange = (
      startCol: number,
      endCol: number,
      course: TimetableCourse,
    ) => {
      const mode =
        course.type.includes('Lab') && slotTimings.Lab[startCol]?.start !== '-'
          ? 'Lab'
          : 'Theory';
      const start = slotTimings[mode][startCol]?.start || '';
      const end = slotTimings[mode][endCol]?.end || '';
      return { start, end };
    };

    const mergeEvents = (
      events: { col: number; course: TimetableCourse }[],
    ) => {
      const merged: {
        startCol: number;
        endCol: number;
        course: TimetableCourse;
      }[] = [];
      events.forEach((evt) => {
        if (merged.length === 0) {
          merged.push({
            startCol: evt.col,
            endCol: evt.col,
            course: evt.course,
          });
        } else {
          const last = merged[merged.length - 1];
          if (
            last.course.code === evt.course.code &&
            last.course.type === evt.course.type &&
            evt.col === last.endCol + 1
          ) {
            last.endCol = evt.col;
          } else {
            merged.push({
              startCol: evt.col,
              endCol: evt.col,
              course: evt.course,
            });
          }
        }
      });
      return merged;
    };

    const mobileActiveEvents = useMemo(() => {
      const rawEvents = Object.entries(schedule[selectedDay] || {})
        .map(([colStr, course]) => ({
          col: parseInt(colStr),
          course,
        }))
        .sort((a, b) => a.col - b.col);
      return mergeEvents(rawEvents);
    }, [schedule, selectedDay]);

    return (
      <div className="flex flex-col h-full w-full bg-(--bg-main) overflow-hidden relative">
        {/* --- MOBILE VIEW (Fully Rounded Pills) --- */}
        <div className="md:hidden flex flex-col h-full w-full">
          {/* Day Tabs */}
          <div className="p-3 bg-(--mtrl-sys-color-surface-container) shrink-0 overflow-x-auto custom-scrollbar">
            <MtrlButtonGroup
              ariaLabel="Week day"
              className="w-full"
              size="s"
              options={activeDays.map((day, i) => ({
                value: String(i),
                label: day,
                text: day.substring(0, 3),
              }))}
              value={String(selectedDay)}
              onChange={(next) => setSelectedDay(Number(next))}
            />
          </div>

          {/* Classes List */}
          <div className="flex-1 overflow-y-auto p-4 pb-32 space-y-3 custom-scrollbar relative">
            <>
              {mobileActiveEvents.length === 0 ? (
                <div
                  key="empty"
                  className="flex flex-col items-center justify-center h-full text-(--mtrl-sys-color-on-surface-variant) py-20"
                >
                  <MtrlIcon
                    name="event_busy"
                    className="text-[48px] opacity-50 mb-3"
                  />
                  <span className="font-expanded font-bold text-xs uppercase">
                    No Classes Scheduled
                  </span>
                </div>
              ) : (
                <div key="timeline" className="space-y-3">
                  {mobileActiveEvents.map(
                    ({ startCol, endCol, course }, idx) => {
                      const isLab = course.type.includes('Lab');
                      const { start, end } = formatSlotRange(
                        startCol,
                        endCol,
                        course,
                      );
                      const lastCharMatch = course.code.match(/[a-zA-Z]+$/);
                      const courseBadge = lastCharMatch
                        ? lastCharMatch[0].slice(-1).toUpperCase()
                        : isLab
                          ? 'P'
                          : 'L';

                      return (
                        <button
                          data-tile="true"
                          key={`${selectedDay}-${startCol}`}
                          onClick={(e) => {
                            const rect =
                              e.currentTarget.getBoundingClientRect();
                            setSelectedCourse({
                              data: course,
                              position: { x: rect.left, y: rect.bottom + 10 },
                            });
                          }}
                          className="bg-(--bg-surface) hover:bg-(--bg-highlight) rounded-3xl p-4 flex gap-4 w-full text-left cursor-pointer border-0 shadow-xs transition-colors"
                        >
                          {/* Timing Column */}
                          <div className="w-22 shrink-0 flex flex-col items-center justify-center bg-(--bg-main) px-2 py-3 rounded-2xl">
                            <span className="font-black font-mono text-xs text-(--text-main) text-center whitespace-nowrap">
                              {formatTimeStr(start, use24HourTime)}
                            </span>
                            {end && end !== '-' && (
                              <>
                                <span className="text-[10px] text-(--text-muted) font-bold my-0.5">
                                  to
                                </span>
                                <span className="font-black font-mono text-xs text-(--text-muted) text-center whitespace-nowrap">
                                  {formatTimeStr(end, use24HourTime)}
                                </span>
                              </>
                            )}
                          </div>

                          {/* Details Column */}
                          <div className="flex-1 min-w-0 flex flex-col justify-center gap-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <Pill variant={isLab ? 'main' : 'accent'}>
                                {courseBadge} · {course.type}
                              </Pill>
                              <Pill variant="surface">{course.code}</Pill>
                            </div>

                            <h4 className="text-sm font-black font-expanded text-(--text-main) leading-snug truncate">
                              {course.title}
                            </h4>

                            <Pill variant="main" className="w-fit">
                              <MtrlIcon
                                name="location_on"
                                className="text-[14px] text-(--mtrl-sys-color-primary) shrink-0"
                              />
                              <span className="truncate max-w-36">
                                {course.venue}
                              </span>
                            </Pill>
                          </div>
                        </button>
                      );
                    },
                  )}
                </div>
              )}
            </>
          </div>
        </div>

        {/* --- DESKTOP VIEW (Borderless M3 Day Columns) --- */}
        <div className="hidden md:flex h-full w-full bg-(--mtrl-sys-color-surface) gap-3 p-4 overflow-hidden">
          {activeDays.map((day, i) => {
            const dayEvents = mergeEvents(
              Object.entries(schedule[i] || {})
                .map(([colStr, course]) => ({
                  col: parseInt(colStr),
                  course,
                }))
                .sort((a, b) => a.col - b.col),
            );

            return (
              <div
                key={day}
                className="flex-1 flex flex-col h-full min-w-0 bg-(--mtrl-sys-color-surface-container) rounded-3xl overflow-hidden"
              >
                {/* Day Header */}
                <div className="bg-(--mtrl-sys-color-surface-container-high) p-3.5 text-center border-b border-(--mtrl-sys-color-outline-variant)/40 shrink-0">
                  <span className="font-expanded font-bold text-xs lg:text-sm uppercase text-(--mtrl-sys-color-on-surface) tracking-wider">
                    {day.substring(0, 3)}
                  </span>
                </div>

                {/* Day Classes */}
                <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 pb-16">
                  {dayEvents.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-(--mtrl-sys-color-on-surface-variant) opacity-45">
                      <MtrlIcon
                        name="event_busy"
                        className="text-[32px] mb-2"
                      />
                      <span className="text-xs font-bold uppercase tracking-wider">
                        Free
                      </span>
                    </div>
                  ) : (
                    dayEvents.map(({ startCol, endCol, course }) => {
                      const isLab = course.type.includes('Lab');
                      const { start } = formatSlotRange(
                        startCol,
                        endCol,
                        course,
                      );
                      return (
                        <button
                          key={`${day}-${startCol}`}
                          data-tile="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (course?.code) {
                              useDataStore
                                .getState()
                                .setHighlightedCourseCode(course.code);
                              onSelectCourse?.(course.code);
                            }
                          }}
                          className={`w-full text-left p-3 rounded-2xl flex flex-col gap-2 cursor-pointer border-0 transition-colors ${
                            isLab
                              ? 'bg-(--mtrl-sys-color-secondary-container) hover:brightness-110 text-(--mtrl-sys-color-on-secondary-container)'
                              : 'bg-(--mtrl-sys-color-surface-container-highest) hover:bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)'
                          }`}
                        >
                          <div className="flex justify-between items-start w-full gap-2">
                            <span className="font-bold font-expanded text-xs lg:text-sm truncate flex-1">
                              {getCourseAcronym(course.title)}
                            </span>
                            <span className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface-variant) shrink-0">
                              {formatTimeStr(start, use24HourTime)}
                            </span>
                          </div>

                          <div className="flex justify-between items-center w-full pt-0.5">
                            <Pill variant={isLab ? 'main' : 'accent'}>
                              {isLab ? 'P' : 'L'}
                            </Pill>
                            <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) flex items-center gap-1 truncate max-w-[65%]">
                              <MtrlIcon
                                name="location_on"
                                className="text-[14px] text-(--mtrl-sys-color-primary) shrink-0"
                              />
                              <span className="truncate">{course.venue}</span>
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  },
);
