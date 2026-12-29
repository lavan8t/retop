import { EventNote } from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import React, { useState, useEffect, useMemo, useRef } from 'react';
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
import { AttendanceRow, AssignmentRow } from '../components/home/HomeRows';
import { LazyCalendarDay } from '../components/home/LazyCalendarDay';
import { QuickLinksMenu } from '../components/home/QuickLinksMenu';
import { EmptyState } from '../components/EmptyState';
import { HomeWidgets } from '../components/home/HomeWidgets';
import { SpotlightSection } from '../components/home/SpotlightSection';
import { AppDownloadCard } from '../components/home/AppDownloadCard';
import { mergeAssignmentStatuses } from '../utils/daStatus';
import { openAssignmentInDA } from '../utils/daNavigation';
import { Campaign } from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { Card } from '../components/ui/Card';
import { parseVtopDate, TimeFormatMode } from '../utils/formatting';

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

export const HomeView: React.FC<HomeViewProps> = ({
  settings,
  stats,
  attendance,
  assignments,
  events,
  menuCategories,
  onNavigate,
  ttCourses,
  use24HourTime = '12h' as TimeFormatMode,

  calSemesters = [],
  calSelectedSem = '',
  pinnedLinks = [],
  handleTogglePin,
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
  const [isMobileSpotlightOpen, setIsMobileSpotlightOpen] = useState(false);
  const [isSpotlightClosing, setIsSpotlightClosing] = useState(false);
  const [sheetDragY, setSheetDragY] = useState(0);
  const touchStartYRef = useRef(0);
  const currentDragYRef = useRef(0);
  const isDraggingRef = useRef(false);
  const sheetContentRef = useRef<HTMLDivElement>(null);

  const closeSpotlight = () => {
    setIsSpotlightClosing(true);
    setTimeout(() => {
      setIsMobileSpotlightOpen(false);
      setIsSpotlightClosing(false);
      setSheetDragY(0);
    }, 150);
  };

  const handleHandleTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    touchStartYRef.current = e.touches[0].clientY;
    currentDragYRef.current = 0;
    isDraggingRef.current = true;
  };

  const handleHandleTouchMove = (e: React.TouchEvent) => {
    e.stopPropagation();
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - touchStartYRef.current;
    if (deltaY > 0) {
      currentDragYRef.current = deltaY;
      setSheetDragY(deltaY);
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
    currentDragYRef.current = 0;
    isDraggingRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const currentY = e.touches[0].clientY;
    const deltaY = currentY - touchStartYRef.current;
    const isAtTop =
      !sheetContentRef.current || sheetContentRef.current.scrollTop <= 0;

    if (deltaY > 0 && isAtTop) {
      isDraggingRef.current = true;
      currentDragYRef.current = deltaY;
      setSheetDragY(deltaY);
    }
  };

  const handleTouchEnd = () => {
    if (isDraggingRef.current) {
      if (currentDragYRef.current > 75) {
        closeSpotlight();
      } else {
        setSheetDragY(0);
      }
    }
    isDraggingRef.current = false;
  };

  const isScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<any>(null);

  // VTOP's dashboard payload has no upload status. Once the assignments page
  // has loaded a course we know which rows were submitted, so use that to keep
  // the home list honest for the rest of the session.
  const assignmentsWithStatus = useMemo(
    () => mergeAssignmentStatuses(assignments, daCourses, daAssignments),
    [assignments, daCourses, daAssignments],
  );

  const pendingAssignments = useMemo(() => {
    return assignmentsWithStatus
      .filter((a) => a.status !== 'submitted')
      .sort((a, b) => {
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
      });
  }, [assignmentsWithStatus]);

  const sortedAttendance = useMemo(() => {
    if (!attendance) return [];
    return attendance.toSorted((a, b) => {
      const valA = parseFloat(a.attendance);
      const valB = parseFloat(b.attendance);
      if (isNaN(valA) && isNaN(valB)) return 0;
      if (isNaN(valA)) return 1;
      if (isNaN(valB)) return -1;
      return valA - valB;
    });
  }, [attendance]);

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

  const calendarDays = useMemo(() => {
    const days: Date[] = [];
    const today = new Date(2026, 10, 29);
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

  const todayRef = useRef<HTMLDivElement | null>(null);
  const nowRef = useRef<HTMLDivElement | null>(null);

  return (
    <div className="h-full w-full flex flex-col lg:flex-row gap-0 py-0 px-2 md:px-6 lg:px-8 overflow-y-auto lg:overflow-hidden bg-(--bg-main) max-w-425 mx-auto relative custom-scrollbar">
      <QuickLinksMenu
        className="hidden lg:flex"
        menuCategories={menuCategories}
        onNavigate={onNavigate}
        pinnedLinks={pinnedLinks}
        handleTogglePin={handleTogglePin}
        attendance={attendance}
        ttCourses={ttCourses}
        spotlightCategories={spotlightCategories}
      />

      {/* CENTER PANE: Unified Event Calendar Feed & Mobile Feed */}
      <div className="flex-none lg:flex-1 w-full max-w-full flex flex-col gap-0 overflow-visible lg:overflow-hidden lg:h-full pl-1 md:pl-0 min-h-0 relative">
        <div className="hidden lg:flex flex-col items-center px-2 w-full relative z-95 pointer-events-auto">
          <div className="flex flex-wrap justify-between w-full items-center gap-y-1 px-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate({
                  title: 'Academic Calendar',
                  url: 'academics/common/CalendarPreview',
                  category: 'Academics',
                });
              }}
              className="text-base md:text-lg font-bold text-(--text-main) hover:text-(--accent-hover) cursor-pointer transition-colors text-left flex justify-start shrink-0 whitespace-nowrap focus:outline-none"
            >
              {monthDisplay.text}
            </button>

            {!calSelectedSem && calSemesters.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto max-w-[60%]">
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
                      className="text-[11px] font-bold px-3 py-1 rounded-full bg-(--md-sys-color-surface-container-high) text-(--md-sys-color-on-surface) hover:bg-(--md-sys-color-primary) hover:text-(--md-sys-color-on-primary) transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {sem.label}
                    </button>
                  ))}
              </div>
            )}

            {monthDisplay.semName ? (
              <span className="text-(--text-main) whitespace-nowrap inline-block text-sm md:text-base leading-none font-expanded font-bold select-none">
                {monthDisplay.semName}
              </span>
            ) : (
              <div />
            )}
          </div>
        </div>

        {/* Fade the timeline into the month / semester header. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-10 left-0 right-0 h-10 z-90 bg-linear-to-b from-(--bg-main) to-transparent"
        />

        <div
          onScroll={handleCalendarScroll}
          className="h-auto lg:h-full lg:flex-1 lg:min-h-0 overflow-visible lg:overflow-y-auto lg:overflow-x-hidden custom-scrollbar flex flex-col gap-[2px] pr-3 pb-8 mt-0 relative z-0 pointer-events-auto w-full max-w-full"
        >
          {/* MOBILE FEED HEADER (< lg screens): Carousel (Attendance & Assignments) -> CGPA/Credits -> Month & Sem Title */}
          <div className="flex lg:hidden flex-col gap-3 w-full max-w-full pt-1 pb-2 px-0 overflow-x-hidden">
            {(attendance.length > 0 || pendingAssignments.length > 0) && (
              <div className="w-full max-w-full flex overflow-x-auto snap-x snap-mandatory gap-2.5 hide-scrollbar pb-1 px-1 shrink-0">
                {attendance && attendance.length > 0 && (
                  <Card
                    onClick={() =>
                      onNavigate({
                        title: 'Class Attendance',
                        url: 'studentattendance',
                        category: 'Academics',
                      })
                    }
                    className="shrink-0 snap-start min-w-[270px] sm:min-w-[300px] w-[80vw] max-w-[360px] bg-(--md-sys-color-surface-container) rounded-3xl flex flex-col relative z-30 cursor-pointer overflow-hidden transition-all h-fit"
                  >
                    <div className="px-4 pt-3 pb-2 flex justify-start shrink-0">
                      <span className="text-sm font-medium capitalize text-(--text-main) leading-none">
                        Attendance
                      </span>
                    </div>
                    <div className="p-2 flex flex-col gap-0.5 rounded-2xl max-h-56 overflow-y-auto custom-scrollbar">
                      {sortedAttendance.map((c, i) => (
                        <AttendanceRow key={i} course={c} />
                      ))}
                    </div>
                  </Card>
                )}

                {pendingAssignments.length > 0 && (
                  <Card
                    onClick={() =>
                      onNavigate({
                        title: 'Assignments',
                        url: 'examinations/StudentDA',
                        category: 'Examinations',
                      })
                    }
                    className="shrink-0 snap-start min-w-[270px] sm:min-w-[300px] w-[80vw] max-w-[360px] bg-(--md-sys-color-surface-container) rounded-3xl flex flex-col relative z-30 cursor-pointer overflow-hidden transition-all h-fit"
                  >
                    <div className="px-4 pt-3 pb-2 flex justify-between items-center shrink-0">
                      <span className="text-[0.5625rem] font-expanded font-bold uppercase text-(--text-muted)">
                        Upcoming Assignments ({pendingAssignments.length})
                      </span>
                    </div>
                    <div className="p-2.5 flex flex-col gap-0.5 rounded-2xl max-h-56 overflow-y-auto custom-scrollbar">
                      {pendingAssignments.map((assignment, idx) => (
                        <AssignmentRow
                          key={idx}
                          assignment={assignment}
                          onClick={(assignment) =>
                            openAssignmentInDA(assignment, onNavigate)
                          }
                          className="rounded-sm first:rounded-t-2xl last:rounded-b-2xl"
                        />
                      ))}
                    </div>
                  </Card>
                )}
              </div>
            )}

            <HomeWidgets
              className="w-full flex lg:hidden"
              settings={settings}
              stats={stats}
              attendance={attendance}
              assignments={assignmentsWithStatus}
              onNavigate={onNavigate}
              isMobileFeed={true}
            />

            <div className="flex flex-col items-start w-full pt-2 pb-1 px-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onNavigate({
                    title: 'Academic Calendar',
                    url: 'academics/common/CalendarPreview',
                    category: 'Academics',
                  });
                }}
                className="text-left flex flex-col gap-0.5 cursor-pointer focus:outline-none"
              >
                <span className="text-xl sm:text-2xl font-black font-expanded text-(--text-main) leading-tight">
                  {monthDisplay.text}
                </span>
                {monthDisplay.semName && (
                  <span className="text-xs font-bold text-(--text-muted) leading-normal">
                    {monthDisplay.semName}
                  </span>
                )}
              </button>
            </div>
          </div>

          <AppDownloadCard />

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
      </div>

      <HomeWidgets
        settings={settings}
        stats={stats}
        attendance={attendance}
        assignments={assignmentsWithStatus}
        onNavigate={onNavigate}
      />

      {/* Mobile Sticky Left Edge Spotlight Pill Button & Bottom Sheet */}
      {spotlightCategories && spotlightCategories.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setIsMobileSpotlightOpen(true)}
            className="fixed left-1.5 top-1/2 -translate-y-1/2 z-90 lg:hidden px-2 py-3.5 rounded-full bg-(--accent-base) text-(--text-inverse) shadow-lg active:scale-95 transition-all flex flex-col items-center justify-center gap-1 cursor-pointer select-none"
            aria-label="Spotlight"
            title="Spotlight"
          >
            <Campaign className="w-4 h-4 shrink-0" />
            <span
              className="font-expanded font-bold text-[9px] uppercase text-center"
              style={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
              }}
            >
              Spotlight
            </span>
          </button>

          {isMobileSpotlightOpen && (
            <>
              <div
                className={`fixed inset-0 z-99998 bg-black/40 lg:hidden ${
                  isSpotlightClosing
                    ? 'animate-fade-out-150'
                    : 'animate-fade-in-150'
                }`}
                onClick={closeSpotlight}
              />

              <div className="fixed inset-x-0 bottom-0 z-99999 p-3 pb-6 sm:p-4 max-h-[85vh] flex flex-col justify-end pointer-events-none lg:hidden">
                <div
                  onTouchStart={handleTouchStart}
                  onTouchMove={handleTouchMove}
                  onTouchEnd={handleTouchEnd}
                  style={{
                    transform:
                      sheetDragY > 0
                        ? `translateY(${sheetDragY}px)`
                        : undefined,
                    transition: isDraggingRef.current
                      ? 'none'
                      : sheetDragY === 0 && !isSpotlightClosing
                        ? 'transform 150ms cubic-bezier(0.16, 1, 0.3, 1)'
                        : undefined,
                    animation: sheetDragY > 0 ? 'none' : undefined,
                  }}
                  className={`w-full max-w-lg mx-auto bg-(--md-sys-color-surface-container) rounded-[32px] p-4 sm:p-5 shadow-2xl flex flex-col gap-2 max-h-[80vh] overflow-hidden pointer-events-auto ${
                    isSpotlightClosing
                      ? 'animate-sheet-down'
                      : sheetDragY > 0
                        ? ''
                        : 'animate-sheet-up'
                  }`}
                >
                  <div
                    onTouchStart={handleHandleTouchStart}
                    onTouchMove={handleHandleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    className="w-full py-2 -mt-2 flex items-center justify-center cursor-grab active:cursor-grabbing select-none shrink-0 touch-none"
                  >
                    <div className="w-12 h-1.5 bg-(--border-main) rounded-full opacity-60 pointer-events-none" />
                  </div>

                  <div
                    ref={sheetContentRef}
                    className="overflow-y-auto flex-1 custom-scrollbar pt-1"
                  >
                    <SpotlightSection
                      spotlightCategories={spotlightCategories}
                    />
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
};
