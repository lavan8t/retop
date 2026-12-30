import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState } from '../components/EmptyState';
import { refreshEventFor } from '../utils/routes';
import { OfflineNotSynced } from '../components/ui/OfflineNotSynced';
import { MtrlIcon } from '../components/mtrl';
import { VTOPNetwork } from '../utils/network';
import { ConnectedViewToggle } from '../components/ui/ConnectedViewToggle';
import { parseCalendarSemesters } from '../parsers/calendar';
import { CalendarEvent } from '../types/vtop';
import { useDataStore } from '../store/dataStore';
import { useAppStore } from '../store/appStore';
import {
  buildCalendarDayExtras,
  calendarCountLabel,
  calendarDayKey,
  calendarDayOrderShort,
  calendarTileCategory,
  computeDayScheduleCounts,
  hasCalendarCellContent,
  type CalendarTileCategory,
} from '../components/calendar/calendarHelpers';
import { CalendarTimelineMonth } from '../components/calendar/CalendarTimeline';
import {
  CalendarDayPopup,
  type SelectedCalendarPopupDay,
} from '../components/calendar/CalendarDayPopup';

interface CalendarPageProps {
  network: VTOPNetwork;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const TILE_CATEGORY_CLASSES: Record<CalendarTileCategory, string> = {
  holiday:
    'bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container)',
  exam: 'bg-(--mtrl-sys-color-tertiary-container) text-(--mtrl-sys-color-on-tertiary-container)',
  instructional:
    'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)',
  event:
    'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)',
  plain: 'bg-transparent text-(--mtrl-sys-color-on-surface-variant)/65',
};

const formatMonthHeading = (raw: string): string =>
  raw.replace(/\s*-\s*/, ' ').trim();

export const CalendarPage: React.FC<CalendarPageProps> = ({ network }) => {
  const calViewMode = useAppStore((s) => s.calViewMode);
  const setCalViewMode = useAppStore((s) => s.setCalViewMode);
  const setCurrentView = useAppStore((s) => s.setCurrentView);

  const calSemesters = useDataStore((s) => s.calSemesters);
  const setCalSemesters = useDataStore((s) => s.setCalSemesters);
  const calSelectedSem = useDataStore((s) => s.calSelectedSem);
  const setCalSelectedSem = useDataStore((s) => s.setCalSelectedSem);
  const calClassGroups = useDataStore((s) => s.calClassGroups);
  const calSelectedGroup = useDataStore((s) => s.calSelectedGroup);
  const calAvailableMonths = useDataStore((s) => s.calAvailableMonths);
  const calGridData = useDataStore((s) => s.calGridData);
  const calLoadingMonths = useDataStore((s) => s.calLoadingMonths);
  const calLoadingGrid = useDataStore((s) => s.calLoadingGrid);
  const fetchCalendarMonthsAndGroups = useDataStore(
    (s) => s.fetchCalendarMonthsAndGroups,
  );
  const fetchCalendarGrid = useDataStore((s) => s.fetchCalendarGrid);
  const assignments = useDataStore((s) => s.assignments || []);
  const examGroups = useDataStore((s) => s.examGroups || []);
  const ttCourses = useDataStore((s) => s.ttCourses || []);

  const [popupDay, setPopupDay] = useState<SelectedCalendarPopupDay | null>(
    null,
  );
  const scrollerRef = useRef<HTMLDivElement>(null);
  const todayRef = useRef<HTMLDivElement>(null);
  const initialScrollDone = useRef(false);

  const todayStr = useMemo(() => new Date().toDateString(), []);

  const dayExtras = useMemo(
    () => buildCalendarDayExtras({ assignments, examGroups }),
    [assignments, examGroups],
  );

  const allCalendarEvents = useMemo(
    () => calGridData.flatMap((m) => m.days),
    [calGridData],
  );

  // Fetch Semesters
  useEffect(() => {
    if (calSemesters.length > 0) return;
    const fetchSems = async () => {
      try {
        const html = await network.fetchWithCache('cal_semester_list', () =>
          network.fetchFragment('academics/common/CalendarPreview', {
            verifyMenu: 'true',
          }),
        );
        const sems =
          typeof html === 'string' ? parseCalendarSemesters(html) : html;
        setCalSemesters(Array.isArray(sems) ? sems : []);
        if (Array.isArray(sems) && sems.length > 0 && !calSelectedSem) {
          const defaultSem =
            sems.find((s: any) => s.selected)?.id || sems[0].id;
          setCalSelectedSem(defaultSem);
        }
      } catch (e) {
        console.error('Failed to fetch calendar semesters:', e);
      }
    };
    fetchSems();
  }, [
    network,
    calSemesters.length,
    setCalSemesters,
    calSelectedSem,
    setCalSelectedSem,
  ]);

  // Fetch Months and Class Groups
  useEffect(() => {
    if (!calSelectedSem) return;
    if (calAvailableMonths.length > 0 && calClassGroups.length > 0) return;
    fetchCalendarMonthsAndGroups(network, calSelectedSem);
  }, [
    calSelectedSem,
    network,
    fetchCalendarMonthsAndGroups,
    calAvailableMonths.length,
    calClassGroups.length,
  ]);

  // Fetch Grid Data
  useEffect(() => {
    if (calAvailableMonths.length === 0 || !calSelectedGroup || !calSelectedSem)
      return;
    if (calGridData.length > 0) return;
    fetchCalendarGrid(
      network,
      calSelectedSem,
      calSelectedGroup,
      calAvailableMonths,
    );
  }, [
    calAvailableMonths,
    calSelectedSem,
    calSelectedGroup,
    network,
    fetchCalendarGrid,
    calGridData.length,
  ]);

  useEffect(() => {
    const handleRefresh = () => {
      const state = useDataStore.getState();
      if (
        state.calSelectedSem &&
        state.calSelectedGroup &&
        state.calAvailableMonths.length > 0
      ) {
        state.fetchCalendarGrid(
          network,
          state.calSelectedSem,
          state.calSelectedGroup,
          state.calAvailableMonths,
          true,
        );
      } else if (state.calSelectedSem) {
        state.fetchCalendarMonthsAndGroups(network, state.calSelectedSem);
      }
    };
    const event = refreshEventFor('calendar');
    window.addEventListener(event, handleRefresh);
    return () => window.removeEventListener(event, handleRefresh);
  }, [network]);

  useEffect(() => {
    if (calGridData.length === 0 || initialScrollDone.current) return;
    const t = setTimeout(() => {
      if (todayRef.current) {
        todayRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        initialScrollDone.current = true;
      }
    }, 300);
    return () => clearTimeout(t);
  }, [calGridData]);

  // Close anchored popup when scrolling or switching views.
  useEffect(() => {
    setPopupDay(null);
  }, [calViewMode]);

  useEffect(() => {
    if (!popupDay) return;
    const el = scrollerRef.current;
    if (!el) return;
    const close = () => setPopupDay(null);
    el.addEventListener('scroll', close, { passive: true });
    return () => el.removeEventListener('scroll', close);
  }, [popupDay]);

  const openDayPopup = (
    el: HTMLElement,
    key: string,
    day: CalendarEvent,
    extra: ReturnType<typeof dayExtras.get>,
    category: CalendarTileCategory,
  ) => {
    if (popupDay?.key === key) {
      setPopupDay(null);
      return;
    }
    const { classCount, labCount } = computeDayScheduleCounts({
      day,
      ttCourses,
      allCalendarEvents,
      examGroups,
    });
    setPopupDay({
      key,
      day,
      extra,
      category,
      classCount,
      labCount,
      anchorRect: el.getBoundingClientRect(),
      anchorEl: el,
    });
  };

  return (
    <div className="h-full w-full flex flex-col bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface) overflow-hidden px-2 sm:px-4 md:px-6 lg:pr-14 max-w-5xl mx-auto">
      <div className="flex items-center justify-end py-2 shrink-0">
        <ConnectedViewToggle
          ariaLabel="Calendar view"
          options={[
            { value: 'grid', label: 'Grid View', icon: 'grid_view' },
            { value: 'list', label: 'List View', icon: 'list' },
          ]}
          value={calViewMode}
          onChange={setCalViewMode}
        />
      </div>

      {calLoadingMonths ? (
        <div className="flex-1 flex flex-col pb-8 px-2 animate-pulse min-h-0 h-full overflow-hidden">
          <div className="flex-1 grid grid-cols-7 gap-1.5 auto-rows-[minmax(44px,auto)] md:auto-rows-[minmax(96px,auto)]">
            {[...Array(28)].map((_, i) => (
              <div
                key={i}
                className="bg-(--mtrl-sys-color-surface-container) rounded-[16px]"
              />
            ))}
          </div>
        </div>
      ) : calAvailableMonths.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center">
          {typeof window !== 'undefined' &&
          (window as any).__RETOP_OFFLINE__ ? (
            <OfflineNotSynced pageName="Academic Calendar" />
          ) : (
            <EmptyState
              msg="No calendar data"
              subMsg="The calendar grid for this semester could not be fetched or does not exist yet."
              icon={() => (
                <MtrlIcon name="calendar_month" className="text-[40px]" />
              )}
            />
          )}
        </div>
      ) : (
        <div
          ref={scrollerRef}
          className="flex-1 min-h-0 overflow-y-auto custom-scrollbar pb-28 pt-1"
        >
          {calLoadingGrid ? (
            calViewMode === 'list' ? (
              <div className="flex flex-col gap-2 pt-2">
                {[...Array(10)].map((_, i) => (
                  <div
                    key={i}
                    className="h-14 bg-(--mtrl-sys-color-surface-container) rounded-[18px] animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5 auto-rows-[minmax(44px,auto)] md:auto-rows-[minmax(96px,auto)] pt-2">
                {[...Array(35)].map((_, i) => (
                  <div
                    key={i}
                    className="bg-(--mtrl-sys-color-surface-container) rounded-[16px] animate-pulse"
                  />
                ))}
              </div>
            )
          ) : calGridData.length > 0 ? (
            <div className="flex flex-col gap-8">
              {calGridData.map((data, mIdx) => {
                return (
                  <section
                    key={mIdx}
                    className={`flex flex-col gap-2 w-full mx-auto ${
                      calViewMode === 'list' ? 'max-w-2xl' : 'max-w-5xl'
                    }`}
                  >
                    <h2
                      className={`m-0 text-xl sm:text-2xl font-bold text-(--mtrl-sys-color-on-surface) ${
                        calViewMode === 'grid' ? 'text-center' : 'px-1'
                      }`}
                    >
                      {formatMonthHeading(data.month.label)}
                    </h2>

                    {calViewMode === 'list' ? (
                      <CalendarTimelineMonth
                        days={data.days}
                        todayStr={todayStr}
                        todayRef={todayRef}
                        dayExtras={dayExtras}
                        ttCourses={ttCourses}
                        allCalendarEvents={allCalendarEvents}
                        examGroups={examGroups}
                        onNavigate={(view) => setCurrentView(view)}
                      />
                    ) : (
                      <>
                        {/* Inline weekday labels matching retop-app */}
                        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 max-w-5xl mx-auto w-full px-0.5">
                          {WEEKDAYS.map((day, i) => (
                            <div
                              key={day}
                              className={`text-center text-xs font-semibold ${
                                i === 0
                                  ? 'text-(--mtrl-sys-color-error)'
                                  : 'text-(--mtrl-sys-color-on-surface-variant)'
                              }`}
                            >
                              {day}
                            </div>
                          ))}
                        </div>

                        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 md:gap-2 auto-rows-[minmax(44px,auto)] sm:auto-rows-[minmax(76px,auto)] md:auto-rows-[minmax(96px,auto)] lg:auto-rows-[minmax(120px,auto)] max-w-5xl mx-auto w-full p-0.5 sm:p-1">
                          {Array.from({ length: data.startOffset }).map(
                            (_, i) => (
                              <div
                                key={`empty-${i}`}
                                className="bg-transparent opacity-0 pointer-events-none"
                              />
                            ),
                          )}

                          {data.days.map((day, idx) => {
                            const key = `${mIdx}-${day.dayNumber}-${idx}`;
                            const extra =
                              day.dateObj instanceof Date &&
                              !isNaN(day.dateObj.getTime())
                                ? dayExtras.get(calendarDayKey(day.dateObj))
                                : undefined;
                            const category = calendarTileCategory(day, extra);
                            const interactive = hasCalendarCellContent(
                              day,
                              extra,
                            );
                            const isToday =
                              todayStr === new Date(day.dateObj).toDateString();
                            const isSelected = popupDay?.key === key;
                            const dayOrderShort = calendarDayOrderShort(day);

                            const examCount =
                              (extra?.exams.length ?? 0) +
                              (day.isExam && (extra?.exams.length ?? 0) === 0
                                ? 1
                                : 0);
                            const badgeTotal =
                              examCount + (extra?.das.length ?? 0);
                            const badgeText = calendarCountLabel(badgeTotal);

                            const hasNoEvent =
                              !day.info &&
                              !day.isHoliday &&
                              !day.isExam &&
                              !day.isInstructional;

                            const tileBase = isSelected
                              ? 'bg-transparent text-transparent'
                              : TILE_CATEGORY_CLASSES[category];

                            const todayRing =
                              isToday && !isSelected
                                ? 'ring-2 ring-(--mtrl-sys-color-primary) z-10'
                                : '';

                            const inner = (
                              <>
                                {/* Corner dot / count badge for exams & DAs matching retop-app */}
                                {badgeTotal > 0 && !isSelected && (
                                  <span
                                    aria-hidden="true"
                                    className={`absolute right-0.5 top-0.5 sm:right-1.5 sm:top-1.5 flex items-center justify-center rounded-full bg-(--mtrl-sys-color-tertiary) text-(--mtrl-sys-color-on-tertiary) font-bold leading-none ${
                                      badgeText
                                        ? 'min-w-[15px] h-[15px] px-0.5 text-[10px] sm:min-w-[18px] sm:h-[18px] sm:px-1 sm:text-[11px]'
                                        : 'w-1.5 h-1.5 sm:w-2 sm:h-2'
                                    }`}
                                  >
                                    {badgeText}
                                  </span>
                                )}

                                {/* Mobile: centered day number + optional day-order short */}
                                <div className="flex sm:hidden flex-col items-center justify-center my-auto pt-1">
                                  <span
                                    className={`text-sm leading-none ${
                                      isToday ? 'font-bold' : 'font-normal'
                                    }`}
                                  >
                                    {day.dayNumber}
                                  </span>
                                  {dayOrderShort && (
                                    <span className="mt-0.5 text-[11px] font-bold leading-none opacity-85">
                                      {dayOrderShort}
                                    </span>
                                  )}
                                </div>

                                {/* Desktop: roomy tile with day number, full unwrapped title & day-order pill */}
                                <div className="hidden sm:flex flex-col h-full w-full text-left">
                                  <div className="flex items-center gap-1.5 mb-1">
                                    <span
                                      className={`text-base md:text-lg leading-none ${
                                        isToday ? 'font-extrabold' : 'font-bold'
                                      }`}
                                    >
                                      {day.dayNumber}
                                    </span>
                                    {dayOrderShort && (
                                      <span className="rounded-md bg-current/15 px-1.5 py-0.5 text-[11px] font-bold leading-none">
                                        {dayOrderShort}
                                      </span>
                                    )}
                                  </div>

                                  {hasNoEvent && (
                                    <span className="text-xs md:text-sm leading-tight font-medium opacity-80 wrap-break-word">
                                      {[0, 6].includes(day.dateObj.getDay())
                                        ? 'Weekend'
                                        : 'No event'}
                                    </span>
                                  )}

                                  {day.info && (
                                    <span className="text-xs md:text-sm leading-tight font-semibold wrap-break-word line-clamp-2 md:line-clamp-3 lg:line-clamp-none">
                                      {day.info}
                                    </span>
                                  )}

                                  {day.subInfo && (
                                    <div className="mt-auto pt-1.5">
                                      <span className="inline-flex items-center text-[11px] font-bold px-2 py-0.5 rounded-lg leading-tight bg-current/15 max-w-full whitespace-normal break-words">
                                        {day.subInfo.replace(/[()]/g, '')}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </>
                            );

                            if (interactive) {
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  ref={(node) => {
                                    if (isToday && node) {
                                      todayRef.current =
                                        node as unknown as HTMLDivElement;
                                    }
                                  }}
                                  data-calendar-day-key={key}
                                  aria-label={`${day.dayNumber} ${formatMonthHeading(data.month.label)}${day.info ? `, ${day.info}` : ''}`}
                                  aria-expanded={isSelected}
                                  onClick={(ev) =>
                                    openDayPopup(
                                      ev.currentTarget,
                                      key,
                                      day,
                                      extra,
                                      category,
                                    )
                                  }
                                  style={
                                    isSelected ? { opacity: 0.25 } : undefined
                                  }
                                  className={`relative p-1.5 sm:p-2.5 md:p-3 flex flex-col rounded-[16px] border-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) transition-[background-color,color,opacity,transform] duration-150 active:scale-[0.98] ${TILE_CATEGORY_CLASSES[category]} ${todayRing}`}
                                >
                                  {inner}
                                </button>
                              );
                            }

                            return (
                              <div
                                key={key}
                                ref={isToday ? todayRef : null}
                                className={`relative p-1.5 sm:p-2.5 md:p-3 flex flex-col rounded-[16px] ${tileBase} ${todayRing}`}
                              >
                                {inner}
                              </div>
                            );
                          })}

                          {Array.from({
                            length:
                              (7 -
                                ((data.startOffset + data.days.length) % 7)) %
                              7,
                          }).map((_, i) => (
                            <div
                              key={`fill-${i}`}
                              className="bg-transparent opacity-0 pointer-events-none"
                            />
                          ))}
                        </div>
                      </>
                    )}
                  </section>
                );
              })}
            </div>
          ) : null}
        </div>
      )}

      {popupDay && (
        <CalendarDayPopup
          selected={popupDay}
          onNavigate={(view) => setCurrentView(view)}
          onClose={() => setPopupDay(null)}
        />
      )}
    </div>
  );
};
