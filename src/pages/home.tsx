import { EventNote } from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import React, { useEffect, useMemo, useRef } from 'react';
import { AppSettings } from '../utils/settings-store';
import {
  CourseSummary,
  Assignment,
  QuickLink,
  MenuCategory,
  TimetableCourse,
  Event as VTOPEvent,
  SpotlightCategoryGroup,
} from '../types/vtop';
import { UpcomingClass, getClassesForDate } from '../utils/timetable-slots';
import { useDataStore } from '../store/dataStore';
import { VTOPNetwork } from '../utils/network';
import { LazyCalendarDay } from '../components/home/LazyCalendarDay';
import { EmptyState } from '../components/EmptyState';
import { SpotlightSection } from '../components/home/SpotlightSection';
import {
  HomeIdCardPeek,
  HomeLiveBriefCarousel,
} from '../components/home/HomeLiveBriefCarousel';
import { HomeUtilitiesRow } from '../components/home/HomeUtilitiesRow';
import { mergeAssignmentStatuses } from '../utils/daStatus';
import { TimeFormatMode } from '../utils/formatting';

export type EventFilterType = 'all' | 'classes' | 'assignments' | 'events';

interface HomeViewProps {
  settings: AppSettings;
  stats: {
    cgpa: string;
    credits: string;
    totalCredits?: string;
    nonGraded?: string;
    placement?: string;
  };
  attendance: CourseSummary[];
  assignments: Assignment[];
  events: VTOPEvent[];
  upcoming: UpcomingClass[];
  dayName: string;
  menuCategories: MenuCategory[];
  onNavigate: (link: QuickLink) => void;
  ttCourses: TimetableCourse[];
  use24HourTime?: TimeFormatMode;

  calSemesters?: { id: string; label: string }[];
  calSelectedSem?: string;
  pinnedLinks?: QuickLink[];
  handleTogglePin?: (link: QuickLink) => void;
  spotlightCategories: SpotlightCategoryGroup[];
  network?: VTOPNetwork;
  onSync?: () => void;
}

/**
 * Single centered M3 Expressive feed matching RETOP Desktop (`LiveHomeScreen`):
 * ID peek pill -> 2-card Live Brief + Academic Stats carousel -> Utilities strip ->
 * Month & Semester header -> Borderless Timeline Day rows -> Spotlight links.
 */
export const HomeView: React.FC<HomeViewProps> = ({
  settings,
  stats,
  attendance,
  assignments,
  events,
  onNavigate,
  ttCourses,
  use24HourTime = '12h' as TimeFormatMode,
  calSemesters = [],
  calSelectedSem = '',
  spotlightCategories,
  network,
}) => {
  const {
    calGridData,
    examGroups,
    fetchExamSemesters,
    fetchDetailedAttendance,
    attSelectedSem,
    daCourses,
    daAssignments,
  } = useDataStore();

  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<any>(null);
  const todayRef = useRef<HTMLDivElement | null>(null);
  const nowRef = useRef<HTMLDivElement | null>(null);

  // VTOP's dashboard payload has no upload status. Once the assignments page
  // has loaded a course we know which rows were submitted, so use that to keep
  // the home list honest for the rest of the session.
  const assignmentsWithStatus = useMemo(
    () => mergeAssignmentStatuses(assignments, daCourses, daAssignments),
    [assignments, daCourses, daAssignments],
  );

  const pendingCount = useMemo(
    () => assignmentsWithStatus.filter((a) => a.status !== 'submitted').length,
    [assignmentsWithStatus],
  );

  useEffect(() => {
    if (!network) return;
    if (examGroups.length === 0) {
      fetchExamSemesters(network);
    }
    if (attendance.length === 0 && attSelectedSem) {
      fetchDetailedAttendance(network, attSelectedSem);
    }
  }, [
    network,
    examGroups.length,
    fetchExamSemesters,
    attendance.length,
    attSelectedSem,
    fetchDetailedAttendance,
  ]);

  const handleCalendarScroll = () => {
    isScrollingRef.current = true;
    if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    scrollTimeoutRef.current = setTimeout(() => {
      isScrollingRef.current = false;
    }, 150);
  };

  const handleCalendarNavigate = (link: QuickLink) => {
    if (isScrollingRef.current) return;
    onNavigate(link);
  };

  const progressInfo = useMemo(() => {
    let firstDay: Date | null = null;
    let lastDay: Date | null = null;

    for (const month of calGridData) {
      for (const day of month.days) {
        if (day.isInstructional && day.dateObj) {
          const d = new Date(day.dateObj);
          if (!firstDay || d < firstDay) firstDay = d;
          if (!lastDay || d > lastDay) lastDay = d;
        }
      }
    }

    if (!firstDay || !lastDay) return { percentage: 0, lastDay: null };

    const start = firstDay.getTime();
    const end = lastDay.getTime();
    const now = Date.now();

    if (now < start) return { percentage: 0, lastDay };
    if (now > end) return { percentage: 100, lastDay };
    return {
      percentage: Math.round(((now - start) / (end - start)) * 100),
      lastDay,
    };
  }, [calGridData]);

  const calendarDays = useMemo(() => {
    const days: Date[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 0; i < 15; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() + i);
      days.push(d);
    }
    return days;
  }, []);

  const hasCalendarEvents =
    ttCourses.length > 0 ||
    assignments.length > 0 ||
    events.length > 0 ||
    examGroups.length > 0 ||
    calGridData.some((month: any) =>
      (month?.days || []).some((day: any) => day?.info || day?.isHoliday),
    );

  const monthDisplay = useMemo(() => {
    if (calendarDays.length === 0) return { text: '', semName: '' };
    const startM = calendarDays[0].toLocaleDateString('en-US', {
      month: 'long',
    });
    const endM = calendarDays[calendarDays.length - 1].toLocaleDateString(
      'en-US',
      { month: 'long', year: 'numeric' },
    );

    const text = startM === endM.split(' ')[0] ? endM : `${startM} - ${endM}`;
    const semName =
      calSemesters.find((s) => s.id === calSelectedSem)?.label || '';
    return { text, semName };
  }, [calendarDays, calSemesters, calSelectedSem]);

  return (
    <div
      onScroll={handleCalendarScroll}
      className="h-full w-full overflow-y-auto overflow-x-hidden custom-scrollbar bg-(--bg-main)"
    >
      <div className="w-full max-w-[960px] mx-auto px-4 md:px-6 pt-2 pb-12 flex flex-col gap-5">
        <HomeIdCardPeek onNavigate={onNavigate} />

        <HomeLiveBriefCarousel
          settings={settings}
          stats={stats}
          attendance={attendance}
          assignments={assignmentsWithStatus}
          ttCourses={ttCourses}
          calGridData={calGridData}
          examGroups={examGroups}
          use24HourTime={use24HourTime}
          onNavigate={onNavigate}
        />

        <HomeUtilitiesRow
          pendingAssignmentsCount={pendingCount}
          onNavigate={onNavigate}
        />

        {/* Month & Semester Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 gap-y-1 pt-1 px-1">
          <button
            type="button"
            onClick={() =>
              onNavigate({
                title: 'Academic Calendar',
                url: 'academics/common/CalendarPreview',
                category: 'Academics',
              })
            }
            className="text-lg md:text-xl font-bold font-expanded text-(--text-main) hover:text-(--md-sys-color-primary) cursor-pointer transition-colors text-left shrink-0 whitespace-nowrap focus:outline-none"
          >
            {monthDisplay.text}
          </button>

          {!calSelectedSem && calSemesters.length > 0 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none max-w-full">
              {calSemesters
                .filter((s) => !/industry|\(ind\)/i.test(s.label))
                .slice(0, 3)
                .map((sem) => (
                  <button
                    key={sem.id}
                    type="button"
                    onClick={() => {
                      useDataStore.getState().setCalSelectedSem(sem.id);
                      useDataStore.getState().setTtSelectedSem(sem.id);
                    }}
                    className="text-xs font-semibold px-3 py-1 rounded-full bg-(--md-sys-color-surface-container-high) text-(--md-sys-color-on-surface) hover:bg-(--md-sys-color-primary) hover:text-(--md-sys-color-on-primary) transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {sem.label}
                  </button>
                ))}
            </div>
          ) : monthDisplay.semName ? (
            <div className="flex items-center gap-2 text-xs font-semibold text-(--md-sys-color-on-surface-variant) select-none">
              <span className="text-(--text-main) whitespace-nowrap inline-block">
                {monthDisplay.semName}
              </span>
              {progressInfo.percentage > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-(--md-sys-color-surface-container-high) text-(--md-sys-color-primary) tabular-nums">
                  {progressInfo.percentage}%
                </span>
              )}
            </div>
          ) : null}
        </div>

        {/* Unified Timeline Feed */}
        <div className="flex flex-col gap-3 w-full">
          {calendarDays.map((d, dIdx) => (
            <LazyCalendarDay
              key={dIdx}
              d={d}
              dIdx={dIdx}
              calGridData={calGridData}
              eventFilter="all"
              assignments={[]}
              events={events}
              examGroups={examGroups}
              getClassesForDate={(date: Date, evt: any) =>
                getClassesForDate(date, ttCourses, evt)
              }
              use24HourTime={use24HourTime}
              todayRef={todayRef}
              nowRef={nowRef}
              onNavigate={handleCalendarNavigate}
            />
          ))}

          {!hasCalendarEvents && (
            <EmptyState
              icon={EventNote}
              msg="No events to show"
              subMsg="Classes, assignments and exams appear here once your data is synced."
              size="md"
              className="bg-transparent"
            />
          )}
        </div>

        {spotlightCategories && spotlightCategories.length > 0 && (
          <SpotlightSection spotlightCategories={spotlightCategories} />
        )}
      </div>
    </div>
  );
};
