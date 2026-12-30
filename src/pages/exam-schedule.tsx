import React, { useEffect, useState, useLayoutEffect, useRef } from 'react';
import { MtrlIcon } from '../components/mtrl';
import { Badge } from '../components/ui/Badge';
import { refreshEventFor } from '../utils/routes';
import { createPortal } from 'react-dom';
import { getAppRoot } from '../utils/bridge';
import { VTOPNetwork } from '../utils/network';
import { useDataStore } from '../store/dataStore';
import { formatDateStr } from '../utils/formatting';
import { EmptyState } from '../components/EmptyState';
import { OfflineNotSynced } from '../components/ui/OfflineNotSynced';
import { ExamEntry } from '../parsers/exam-schedule';

interface ExamSchedulePageProps {
  network: VTOPNetwork;
}

function parseTimeline(examTimeStr: string, reportingTimeStr: string) {
  let startTime = '';
  let endTime = '';
  let durationText = '';

  if (examTimeStr && examTimeStr.includes('-')) {
    const parts = examTimeStr.split('-').map((s) => s.trim());
    startTime = parts[0];
    endTime = parts[1];
  } else {
    startTime = examTimeStr || '';
  }

  const parseMins = (tStr: string) => {
    if (!tStr) return NaN;
    const clean = tStr.replace(/(AM|PM)/i, '').trim();
    const parts = clean.split(':');
    if (parts.length >= 2) {
      let h = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10);
      if (isNaN(h) || isNaN(m)) return NaN;
      if (tStr.toUpperCase().includes('PM') && h < 12) h += 12;
      if (tStr.toUpperCase().includes('AM') && h === 12) h = 0;
      return h * 60 + m;
    }
    return NaN;
  };

  const startMins = parseMins(startTime);
  const endMins = parseMins(endTime);

  if (!isNaN(startMins) && !isNaN(endMins) && endMins > startMins) {
    const diff = endMins - startMins;
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    if (hrs > 0 && mins > 0) durationText = `${hrs}h ${mins}m`;
    else if (hrs > 0) durationText = `${hrs} hr${hrs > 1 ? 's' : ''}`;
    else durationText = `${mins} mins`;
  }

  return {
    reportingTime: reportingTimeStr || 'N/A',
    startTime: startTime || 'TBA',
    endTime: endTime || '',
    durationText,
  };
}

export function parseSeatPosition(
  seatLocation: string = '',
  seatNo: string = '',
): { row: number; col: number; seatNumber: number } | null {
  const combined = `${seatLocation} ${seatNo}`.trim().toUpperCase();

  const rcMatch = combined.match(/R(\d+)\s*C(\d+)/i);
  if (rcMatch) {
    const row = parseInt(rcMatch[1], 10);
    const col = parseInt(rcMatch[2], 10);
    if (row >= 1 && row <= 7 && col >= 1 && col <= 10) {
      const seatNumber = (row - 1) * 10 + col;
      return { row, col, seatNumber };
    }
  }

  const numVal = parseInt(seatNo || seatLocation.replace(/\D/g, ''), 10);
  if (!isNaN(numVal) && numVal >= 1 && numVal <= 70) {
    const row = Math.ceil(numVal / 10);
    const col = ((numVal - 1) % 10) + 1;
    return { row, col, seatNumber: numVal };
  }

  return null;
}

const SeatMapPopoverCard = ({
  entry,
  seatPos,
  visible,
  triggerRef,
}: {
  entry: ExamEntry;
  seatPos: { row: number; col: number; seatNumber: number } | null;
  visible: boolean;
  triggerRef: React.RefObject<HTMLDivElement | null>;
}) => {
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    transformOrigin: string;
  }>({
    top: 0,
    left: 0,
    transformOrigin: 'bottom center',
  });

  useLayoutEffect(() => {
    if (visible && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const popoverHeight = 220;
      const popoverWidth = 260;

      const spaceAbove = rect.top;
      const spaceBelow = window.innerHeight - rect.bottom;

      let top = rect.top - popoverHeight - 8;
      let transformOrigin = 'bottom center';

      if (spaceAbove < popoverHeight && spaceBelow > spaceAbove) {
        top = rect.bottom + 8;
        transformOrigin = 'top center';
      }

      let left = rect.left + rect.width / 2 - popoverWidth / 2;
      if (left < 16) {
        left = 16;
      } else if (left + popoverWidth > window.innerWidth - 16) {
        left = window.innerWidth - 16 - popoverWidth;
      }

      setCoords({ top, left, transformOrigin });
    }
  }, [visible, triggerRef]);

  if (!visible) return null;

  const rows = [1, 2, 3, 4, 5, 6, 7];
  const colPairs = [
    [1, 2],
    [3, 4],
    [5, 6],
    [7, 8],
    [9, 10],
  ];

  return createPortal(
    <div
      style={{
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        transformOrigin: coords.transformOrigin,
      }}
      className="z-999999 p-3.5 rounded-2xl bg-(--bg-surface) border-2 border-(--border-main) popup-shadow shadow-2xl flex flex-col gap-2.5 w-65 text-(--text-main) pointer-events-none transition-all duration-150 ease-in-out animate-popup-open"
    >
      <div className="w-full text-center py-0.5 rounded bg-(--bg-main) border border-(--border-dim)/40 text-[8px] font-bold uppercase text-(--text-muted)">
        FRONT / BOARD
      </div>

      <div className="flex flex-col gap-0.5 w-full my-0.5">
        {rows.map((r) => (
          <div
            key={r}
            className="flex items-center justify-between gap-1 w-full"
          >
            <div className="flex items-center justify-between flex-1 gap-1">
              {colPairs.map((pair, pIdx) => (
                <div key={pIdx} className="flex items-center gap-0.5">
                  {pair.map((c) => {
                    const isUserSeat = seatPos?.row === r && seatPos?.col === c;
                    const seatNum = (r - 1) * 10 + c;

                    return (
                      <div
                        key={c}
                        className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[8px] font-mono font-bold transition-all ${
                          isUserSeat
                            ? 'bg-(--accent-base) text-(--text-inverse) scale-110 shadow-xs ring-2 ring-(--accent-base)/50 z-10'
                            : 'bg-(--bg-main) border border-(--border-dim)/40 text-transparent'
                        }`}
                      >
                        {isUserSeat ? seatNum : ''}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>,
    getAppRoot() || document.body,
  );
};

const ExamCardM3 = ({
  entry,
  isNext = false,
}: {
  entry: ExamEntry;
  isNext?: boolean;
}) => {
  const [showSeatMap, setShowSeatMap] = useState(false);
  const triggerRef = useRef<HTMLDivElement>(null);
  const timeline = parseTimeline(entry.examTime, entry.reportingTime);
  const seatPos = parseSeatPosition(entry.seatLocation, entry.seatNo);
  const parsedDate = (() => {
    const clean = (entry.examDate || '').trim();
    const parts = clean.split(/[-/\s]+/);
    if (parts.length >= 2) {
      const dayNum = parseInt(parts[0], 10);
      const mon = parts[1].slice(0, 3);
      if (!isNaN(dayNum)) return { day: String(dayNum), period: mon };
    }
    return {
      day: '--',
      period: formatDateStr(entry.examDate).slice(0, 3) || '--',
    };
  })();

  return (
    <div className="flex items-start gap-2.5 w-full">
      {/* Date rail matching retop-app ExamDateRail */}
      <div className="w-10 pt-3 flex flex-col items-center shrink-0 select-none">
        <div
          className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold ${
            isNext
              ? 'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)'
              : 'bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)'
          }`}
        >
          {parsedDate.day}
        </div>
        <span
          className={`text-[11px] font-bold mt-1 uppercase ${
            isNext
              ? 'text-(--mtrl-sys-color-primary)'
              : 'text-(--mtrl-sys-color-on-surface-variant)'
          }`}
        >
          {parsedDate.period}
        </span>
      </div>

      {/* Exam card matching retop-app ExamDetailCard */}
      <div
        className={`flex-1 min-w-0 rounded-[20px] p-4 flex flex-col gap-2.5 transition-colors ${
          isNext
            ? 'bg-(--mtrl-sys-color-surface-container-high)'
            : 'bg-(--mtrl-sys-color-surface-container) hover:bg-(--mtrl-sys-color-surface-container-high)'
        }`}
      >
        {/* Top row: Report by (left) and Exam time (right) */}
        <div className="flex items-center justify-between gap-2 text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
          <span className="font-medium truncate">
            {timeline.reportingTime && timeline.reportingTime !== 'N/A'
              ? `Report by ${timeline.reportingTime}`
              : ''}
          </span>
          {entry.examTime && (
            <span className="inline-flex items-center gap-1 font-semibold shrink-0">
              <MtrlIcon name="schedule" className="text-[14px]" />
              {entry.examTime}
            </span>
          )}
        </div>

        {/* Course title */}
        <h3 className="text-base font-semibold text-(--mtrl-sys-color-on-surface) leading-snug">
          {entry.courseTitle}
        </h3>

        {/* Subtle code / slot chips */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {entry.courseCode && <Badge>{entry.courseCode}</Badge>}
          {entry.slot && <Badge>{entry.slot.replace(/^SLOT:\s*/i, '')}</Badge>}
        </div>

        {/* Venue + seat number + coordinate chip */}
        <div
          ref={triggerRef}
          onMouseEnter={() => setShowSeatMap(true)}
          onMouseLeave={() => setShowSeatMap(false)}
          className="flex flex-wrap items-center gap-2.5 pt-1 cursor-pointer relative w-fit"
        >
          <span className="text-[15px] font-extrabold text-(--mtrl-sys-color-on-surface)">
            {entry.venue || 'Venue TBA'}
          </span>
          {(entry.seatNo || entry.seatLocation) && (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-[15px] font-black text-(--mtrl-sys-color-on-surface)">
                #{seatPos?.seatNumber || entry.seatNo}
              </span>
              {entry.seatLocation && (
                <Badge tone={isNext ? 'tertiary' : 'on-card'}>
                  {entry.seatLocation}
                </Badge>
              )}
            </span>
          )}

          {(seatPos || entry.seatNo) && (
            <SeatMapPopoverCard
              entry={entry}
              seatPos={seatPos}
              visible={showSeatMap}
              triggerRef={triggerRef}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export function getLatestUpcomingExamType(
  groups: { examType: string; entries: ExamEntry[] }[],
): string {
  if (!groups || groups.length === 0) return 'ALL';

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const parseExamDate = (dateStr: string): Date | null => {
    if (!dateStr) return null;
    const cleanStr = dateStr.replace(/[-/.]/g, ' ').trim();
    const d = new Date(cleanStr);
    if (!isNaN(d.getTime())) return d;

    const parts = cleanStr.split(/\s+/);
    if (parts.length >= 3) {
      let day = parseInt(parts[0], 10);
      let year = parseInt(parts[2], 10);
      let monthStr = parts[1].toLowerCase();
      if (parts[0].length === 4) {
        year = parseInt(parts[0], 10);
        day = parseInt(parts[2], 10);
      }
      const months = [
        'jan',
        'feb',
        'mar',
        'apr',
        'may',
        'jun',
        'jul',
        'aug',
        'sep',
        'oct',
        'nov',
        'dec',
      ];
      let monthIndex = months.indexOf(monthStr.slice(0, 3));
      if (monthIndex === -1 && !isNaN(parseInt(monthStr, 10))) {
        monthIndex = parseInt(monthStr, 10) - 1;
      }
      if (monthIndex >= 0 && monthIndex < 12 && !isNaN(day) && !isNaN(year)) {
        return new Date(year, monthIndex, day);
      }
    }
    return null;
  };

  let bestUpcomingGroupType: string | null = null;
  let minUpcomingDiff = Infinity;

  let latestPastGroupType: string | null = null;
  let maxPastTime = -Infinity;

  for (const group of groups) {
    for (const entry of group.entries) {
      const dateObj = parseExamDate(entry.examDate);
      if (!dateObj) continue;

      const time = dateObj.getTime();
      if (time >= now.getTime()) {
        const diff = time - now.getTime();
        if (diff < minUpcomingDiff) {
          minUpcomingDiff = diff;
          bestUpcomingGroupType = group.examType;
        }
      } else {
        if (time > maxPastTime) {
          maxPastTime = time;
          latestPastGroupType = group.examType;
        }
      }
    }
  }

  return (
    bestUpcomingGroupType || latestPastGroupType || groups[0]?.examType || 'ALL'
  );
}

export const ExamSchedulePage: React.FC<ExamSchedulePageProps> = ({
  network,
}) => {
  const {
    examSemesters,
    examGroups,
    examReportingNote,
    examLoading,
    status,
    fetchExamSemesters,
  } = useDataStore();

  const [selectedExamType, setSelectedExamType] = useState<string>(() =>
    getLatestUpcomingExamType(useDataStore.getState().examGroups),
  );
  const [showDone, setShowDone] = useState(
    () => localStorage.getItem('retop_show_done_exams') === 'true',
  );

  useEffect(() => {
    localStorage.setItem('retop_show_done_exams', String(showDone));
  }, [showDone]);

  useEffect(() => {
    if (examGroups.length > 0) {
      setSelectedExamType(getLatestUpcomingExamType(examGroups));
    }
  }, [examGroups]);

  useEffect(() => {
    if (status !== 'Demo Mode Active' && examSemesters.length === 0) {
      fetchExamSemesters(network);
    }

    const handleRefresh = () => {
      const sem = useDataStore.getState().examSelectedSem;
      if (sem) {
        useDataStore.getState().fetchExamSchedule(network, sem);
      } else {
        useDataStore.getState().fetchExamSemesters(network);
      }
    };
    const event = refreshEventFor('examSchedule');
    window.addEventListener(event, handleRefresh);
    return () => window.removeEventListener(event, handleRefresh);
  }, [status, examSemesters.length, fetchExamSemesters, network]);

  const totalExamCount = examGroups.reduce(
    (acc, grp) => acc + grp.entries.length,
    0,
  );

  const visibleGroups =
    selectedExamType === 'ALL'
      ? examGroups
      : examGroups.filter((grp) => grp.examType === selectedExamType);

  const parseExamDate = (s: string): Date | null => {
    if (!s) return null;
    const c = s.replace(/[-/.]/g, ' ').trim();
    const d = new Date(c);
    if (!isNaN(d.getTime())) return d;
    const parts = c.split(/\s+/);
    if (parts.length >= 3) {
      let day = parseInt(parts[0], 10);
      let year = parseInt(parts[2], 10);
      let monthStr = parts[1].toLowerCase();
      if (parts[0].length === 4) {
        year = parseInt(parts[0], 10);
        day = parseInt(parts[2], 10);
      }
      const months = [
        'jan',
        'feb',
        'mar',
        'apr',
        'may',
        'jun',
        'jul',
        'aug',
        'sep',
        'oct',
        'nov',
        'dec',
      ];
      let mi = months.indexOf(monthStr.slice(0, 3));
      if (mi === -1 && !isNaN(parseInt(monthStr, 10)))
        mi = parseInt(monthStr, 10) - 1;
      if (mi >= 0 && !isNaN(day) && !isNaN(year))
        return new Date(year, mi, day);
    }
    return null;
  };

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (status === 'Offline - Not Synced') {
    return <OfflineNotSynced pageName="Exam Schedule" />;
  }

  return (
    <div className="h-full w-full flex flex-col lg:flex-row gap-6 py-3 px-4 md:px-6 lg:px-8 overflow-y-auto lg:overflow-hidden bg-(--bg-main) text-(--text-main) max-w-6xl mx-auto relative">
      {/* LEFT COLUMN: Grouped tonal exam type selector */}
      <div className="w-full lg:w-64 shrink-0 flex flex-col h-auto lg:h-full overflow-y-auto custom-scrollbar pb-4 gap-4">
        {examGroups.length > 0 && (
          <div className="hidden lg:flex flex-col gap-[2px]">
            {[
              { id: 'ALL', label: 'All Exams' },
              ...examGroups.map((grp) => ({
                id: grp.examType,
                label: grp.examType,
              })),
            ].map((item, idx, arr) => {
              const active = selectedExamType === item.id;
              const shape =
                arr.length <= 1
                  ? 'rounded-[18px]'
                  : idx === 0
                    ? 'rounded-t-[18px] rounded-b-[4px]'
                    : idx === arr.length - 1
                      ? 'rounded-t-[4px] rounded-b-[18px]'
                      : 'rounded-[4px]';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedExamType(item.id)}
                  className={`w-full px-4 py-3 ${shape} text-left text-sm font-semibold border-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                      : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-high)'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        {/* Exam Reporting Note */}
        {examReportingNote && (
          <div className="p-4 rounded-2xl bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) flex items-start gap-3">
            <MtrlIcon
              name="info"
              className="text-[20px] text-(--mtrl-sys-color-primary) shrink-0 mt-0.5"
            />
            <div className="flex flex-col gap-0.5 flex-1 min-w-0">
              <h4 className="text-xs font-bold text-(--mtrl-sys-color-on-surface)">
                Exam Reporting Time
              </h4>
              <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) leading-relaxed">
                {examReportingNote.replace(/^[^:]+:\s*/i, '').trim()}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT COLUMN: Date-rail exam timeline */}
      <div className="flex-1 flex flex-col min-w-0 h-auto lg:h-full">
        <div className="w-full max-w-2xl h-full overflow-y-auto custom-scrollbar pb-20 pr-2">
          {/* Mobile Top Category Tabs (lg:hidden) */}
          {examGroups.length > 0 && (
            <div className="lg:hidden flex items-center gap-2 overflow-x-auto custom-scrollbar pb-2 mb-4 shrink-0">
              <button
                onClick={() => setSelectedExamType('ALL')}
                className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 border-0 cursor-pointer ${
                  selectedExamType === 'ALL'
                    ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                    : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface-variant)'
                }`}
              >
                All
              </button>
              {examGroups.map((grp) => (
                <button
                  key={grp.examType}
                  onClick={() => setSelectedExamType(grp.examType)}
                  className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors shrink-0 border-0 cursor-pointer ${
                    selectedExamType === grp.examType
                      ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                      : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface-variant)'
                  }`}
                >
                  {grp.examType}
                </button>
              ))}
            </div>
          )}

          {examLoading && examGroups.length === 0 ? (
            <div className="flex flex-col gap-3 max-w-2xl">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-32 rounded-[20px] bg-(--mtrl-sys-color-surface-container) animate-pulse"
                />
              ))}
            </div>
          ) : visibleGroups.length > 0 ? (
            <div className="flex flex-col gap-3 max-w-2xl">
              {(() => {
                const allEntries = visibleGroups.flatMap((group) =>
                  group.entries.map((entry) => ({ group, entry })),
                );
                const doneEntries = allEntries.filter(({ entry }) => {
                  const d = parseExamDate(entry.examDate);
                  return d !== null && d < today;
                });
                const upcomingEntries = allEntries.filter(({ entry }) => {
                  const d = parseExamDate(entry.examDate);
                  return d === null || d >= today;
                });

                const renderCards = (
                  list: typeof allEntries,
                  highlightFirst = false,
                ) =>
                  list.flatMap(({ group, entry }, idx) => {
                    const items: React.ReactNode[] = [];
                    if (idx > 0) {
                      const prevEntry = list[idx - 1].entry;
                      const prevDate = parseExamDate(prevEntry.examDate);
                      const currDate = parseExamDate(entry.examDate);
                      if (prevDate && currDate) {
                        const diffDays = Math.round(
                          (currDate.getTime() - prevDate.getTime()) / 86400000,
                        );
                        if (diffDays > 1) {
                          items.push(
                            <div
                              key={`gap-${group.examType}-${idx}`}
                              className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant) text-center py-0.5 pl-12"
                            >
                              {diffDays - 1}{' '}
                              {diffDays - 1 === 1 ? 'day' : 'days'} free
                            </div>,
                          );
                        }
                      }
                    }
                    items.push(
                      <ExamCardM3
                        key={`${group.examType}-${idx}-${entry.courseCode}`}
                        entry={entry}
                        isNext={highlightFirst && idx === 0}
                      />,
                    );
                    return items;
                  });

                return (
                  <>
                    {doneEntries.length > 0 && (
                      <button
                        onClick={() => setShowDone((v) => !v)}
                        className="flex items-center gap-2 text-xs text-(--mtrl-sys-color-on-surface-variant) hover:text-(--mtrl-sys-color-on-surface) cursor-pointer py-2 group w-full max-w-2xl transition-colors bg-transparent border-0"
                      >
                        <span className="flex-1 h-px bg-(--mtrl-sys-color-outline-variant)/50" />
                        <span className="shrink-0 font-semibold">
                          {showDone
                            ? 'Hide completed exams'
                            : `${doneEntries.length} ${doneEntries.length === 1 ? 'completed exam' : 'completed exams'}`}
                        </span>
                        <MtrlIcon
                          name="keyboard_arrow_down"
                          className={`text-[16px] shrink-0 transition-transform duration-150 ${showDone ? 'rotate-180' : ''}`}
                        />
                        <span className="flex-1 h-px bg-(--mtrl-sys-color-outline-variant)/50" />
                      </button>
                    )}
                    {showDone && renderCards(doneEntries, false)}
                    {renderCards(upcomingEntries, true)}
                  </>
                );
              })()}
            </div>
          ) : (
            <EmptyState
              icon={() => (
                <MtrlIcon name="event_note" className="text-[40px]" />
              )}
              msg="No exams scheduled"
              subMsg="Could not find any exam schedule entries for the selected category or semester."
            />
          )}
        </div>
      </div>
    </div>
  );
};
