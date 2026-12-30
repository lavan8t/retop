import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { MtrlButton, MtrlButtonGroup, MtrlIcon } from '../mtrl';
import type { AttendanceRecord } from '../../types/vtop';
import {
  groupRecordsByMonth,
  historyStatusLabel,
  parseRecordDate,
  recordStatus,
  HISTORY_STATUS_TEXT_CLASS,
  type HistoryEntry,
} from './attendanceView';
import {
  AttendanceTilePopup,
  type SelectedAttendancePopupTile,
} from './AttendanceTilePopup';
import {
  effectiveTileCategory,
  historyEntryIdFor,
  isRecordAbsent,
  isRecordOnDuty,
  isRecordPresent,
  resolveEffectiveStatusLabel,
  type TileCategory,
  type TileOverrideStatus,
} from './tileOverrides';
import {
  filterUnrecordedUpcomingRecords,
  formatHistoryRowLabel,
} from './upcomingRecords';

export type { TileCategory };

/** Android toColorCategory(): upcoming, absent, duty/leave/excused, else attended. */
export const tileCategoryFor = (status: string): TileCategory => {
  const lower = (status || '').toLowerCase();
  if (lower.includes('upcoming')) return 'upcoming';
  if (isRecordAbsent(status)) return 'absent';
  if (
    isRecordOnDuty(status) ||
    lower.includes('leave') ||
    lower.includes('excused')
  ) {
    return 'other';
  }
  if (isRecordPresent(status)) return 'present';
  return 'other';
};

/* Token-only styles: the exact light/dark hexes live in attendance-tiles.css. */
const TILE_STYLES: Record<TileCategory, CSSProperties> = {
  present: {
    backgroundColor: 'var(--att-present-tile)',
    color: 'var(--att-on-present-tile)',
  },
  absent: {
    backgroundColor: 'var(--att-absent-tile)',
    color: 'var(--att-on-absent-tile)',
  },
  other: {
    backgroundColor: 'var(--att-other-tile)',
    color: 'var(--att-on-other-tile)',
  },
  upcoming: {
    backgroundColor: 'var(--att-upcoming-tile)',
    color: 'var(--att-on-upcoming-tile)',
  },
};

export const tileStyleFor = (statusOrCategory: string): CSSProperties => {
  if (
    statusOrCategory === 'present' ||
    statusOrCategory === 'absent' ||
    statusOrCategory === 'other' ||
    statusOrCategory === 'upcoming'
  ) {
    return TILE_STYLES[statusOrCategory];
  }
  return TILE_STYLES[tileCategoryFor(statusOrCategory)];
};

const listStatusTextClass = (category: TileCategory): string => {
  if (category === 'present') return HISTORY_STATUS_TEXT_CLASS.present;
  if (category === 'absent') return HISTORY_STATUS_TEXT_CLASS.absent;
  return HISTORY_STATUS_TEXT_CLASS.other;
};

/**
 * Sample a damped harmonic oscillator matching MotionScheme.expressive()
 * (dampingRatio=0.8, stiffness=380) for the grid <-> list tile FLIP morph.
 */
function sampleSpring(
  dampingRatio: number,
  stiffness: number,
  durationMs: number,
  steps = 28,
): number[] {
  const omega0 = Math.sqrt(stiffness);
  const zeta = dampingRatio;
  const omegaD = omega0 * Math.sqrt(Math.max(0, 1 - zeta * zeta));
  const durationSec = durationMs / 1000;
  const out: number[] = [];
  for (let i = 0; i <= steps; i++) {
    if (i === steps) {
      out.push(1);
      continue;
    }
    const t = (i / steps) * durationSec;
    const env = Math.exp(-zeta * omega0 * t);
    out.push(
      zeta < 1
        ? 1 -
            env *
              (Math.cos(omegaD * t) +
                ((zeta * omega0) / omegaD) * Math.sin(omegaD * t))
        : 1 - env * (1 + omega0 * t),
    );
  }
  return out;
}

const MORPH_MS = 440;
const MORPH_SPRING = sampleSpring(0.8, 380, MORPH_MS);

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const entryTimestamp = (record: AttendanceRecord): number =>
  parseRecordDate(record.date)?.getTime() ?? 0;

/** Canonical newest-first order so tile override IDs stay stable across sort flips. */
export function buildCanonicalCombinedRecords(
  records: readonly AttendanceRecord[] | null,
  upcomingRecords: readonly AttendanceRecord[] = [],
): AttendanceRecord[] {
  const recorded = records ? [...records] : [];
  const unrecorded = filterUnrecordedUpcomingRecords(upcomingRecords, recorded);
  return [...unrecorded, ...recorded].sort(
    (a, b) => entryTimestamp(b) - entryTimestamp(a),
  );
}

interface GridCellItem {
  kind: 'month' | 'tile';
  id: string;
  label?: string;
  entry?: HistoryEntry;
  effectiveCat?: TileCategory;
  mergeLeft?: boolean;
  mergeRight?: boolean;
}

const baseDayOf = (entry: HistoryEntry): string =>
  entry.date
    ? entry.date.toLocaleDateString('en-GB', { day: '2-digit' })
    : '--';

const monthShortOf = (
  entry: HistoryEntry,
  fallbackMonthLabel: string,
): string =>
  entry.date
    ? entry.date.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase()
    : fallbackMonthLabel.slice(0, 3).toUpperCase();

const baseRowStatusLabel = (record: AttendanceRecord): string => {
  const lower = (record.status || '').toLowerCase();
  if (lower.includes('upcoming')) return '';
  if (lower.includes('skipped')) return 'Skipped';
  const status = recordStatus(record.status);
  if (status === 'present') return 'Present';
  if (status === 'absent') return 'Absent';
  return historyStatusLabel(record.status);
};

export const ClassHistory = ({
  records,
  upcomingRecords = [],
  recordIdsByRef,
  calendarDayOrders,
  tileOverrides = {},
  onSetOverride,
  sortOrder,
  loading,
  noClasses = false,
  onSortChange,
}: {
  records: AttendanceRecord[] | null;
  upcomingRecords?: readonly AttendanceRecord[];
  recordIdsByRef?: ReadonlyMap<AttendanceRecord, string>;
  calendarDayOrders?: ReadonlyMap<number, string>;
  tileOverrides?: Readonly<Record<string, TileOverrideStatus>>;
  onSetOverride?: (entryId: string, status: TileOverrideStatus | null) => void;
  sortOrder: 'asc' | 'desc';
  loading: boolean;
  noClasses?: boolean;
  onSortChange: (order: 'asc' | 'desc') => void;
}) => {
  const [view, setView] = useState<'list' | 'tiles'>('list');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [popupTile, setPopupTile] =
    useState<SelectedAttendancePopupTile | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const morphingFromRef = useRef<'list' | 'tiles' | null>(null);

  const combined = useMemo(() => {
    const recorded = records ? [...records] : [];
    const unrecorded = filterUnrecordedUpcomingRecords(
      upcomingRecords,
      recorded,
    );
    return [...unrecorded, ...recorded];
  }, [records, upcomingRecords]);

  // Fallback stable IDs when ClassHistory is mounted standalone without CourseDetail.
  const localIdsByRef = useMemo(() => {
    if (recordIdsByRef) return recordIdsByRef;
    const desc = [...combined].sort(
      (a, b) => entryTimestamp(b) - entryTimestamp(a),
    );
    const seen = new Map<string, number>();
    const map = new Map<AttendanceRecord, string>();
    for (const rec of desc) {
      const baseKey = `${rec.date}|${rec.slot}|${rec.dayTime}|${rec.status}`;
      const occ = (seen.get(baseKey) ?? 0) + 1;
      seen.set(baseKey, occ);
      map.set(rec, historyEntryIdFor(rec, occ));
    }
    return map;
  }, [recordIdsByRef, combined]);

  const idFor = (record: AttendanceRecord, fallbackIdx: number): string =>
    localIdsByRef.get(record) ?? historyEntryIdFor(record, fallbackIdx + 1);

  const months = useMemo(
    () => (combined.length > 0 ? groupRecordsByMonth(combined, sortOrder) : []),
    [combined, sortOrder],
  );

  // Close popup when scrolling the enclosing pane so the anchored card never drifts.
  useEffect(() => {
    if (!popupTile) return;
    const node = containerRef.current;
    let scrollParent: HTMLElement | null = node?.parentElement ?? null;
    while (scrollParent) {
      const ov = getComputedStyle(scrollParent).overflowY;
      if (ov === 'auto' || ov === 'scroll') break;
      scrollParent = scrollParent.parentElement;
    }
    const closeOnScroll = () => setPopupTile(null);
    scrollParent?.addEventListener('scroll', closeOnScroll, { passive: true });
    return () => {
      scrollParent?.removeEventListener('scroll', closeOnScroll);
    };
  }, [popupTile]);

  // Build flat 7-column tile cells with inline month badges and merged same-status pill runs.
  const gridCells = useMemo<GridCellItem[]>(() => {
    const raw: GridCellItem[] = [];
    let counter = 0;
    for (const month of months) {
      const shortMonth = month.label.slice(0, 3).toUpperCase();
      raw.push({
        kind: 'month',
        id: `m-${month.key}`,
        label: shortMonth,
      });
      for (const entry of month.entries) {
        const id = idFor(entry.record, counter++);
        const baseCat = tileCategoryFor(entry.record.status);
        const effCat = effectiveTileCategory(baseCat, tileOverrides[id]);
        raw.push({
          kind: 'tile',
          id,
          entry,
          effectiveCat: effCat,
        });
      }
    }
    for (let i = 0; i < raw.length; i++) {
      const cur = raw[i];
      if (cur.kind !== 'tile') continue;
      // Match ClassHistoryModels.kt: upcoming plain tiles stay separate pills.
      const canMerge = cur.effectiveCat !== 'upcoming';
      const col = i % 7;
      const prev = col > 0 ? raw[i - 1] : null;
      const next = col < 6 ? raw[i + 1] : null;
      cur.mergeLeft = Boolean(
        canMerge &&
        prev &&
        prev.kind === 'tile' &&
        prev.effectiveCat === cur.effectiveCat,
      );
      cur.mergeRight = Boolean(
        canMerge &&
        next &&
        next.kind === 'tile' &&
        next.effectiveCat === cur.effectiveCat,
      );
    }
    return raw;
  }, [months, localIdsByRef, tileOverrides]);

  // List view displays recorded rows plus any upcoming row the user overrode.
  const listMonths = useMemo(() => {
    let counter = 0;
    const out: Array<{
      key: string;
      label: string;
      items: Array<{
        id: string;
        entry: HistoryEntry;
        baseCat: TileCategory;
        effectiveCat: TileCategory;
        baseStatusLabel: string;
        effectiveStatusLabel: string;
        overrideStatus: TileOverrideStatus | null;
      }>;
    }> = [];
    for (const month of months) {
      const items = [];
      for (const entry of month.entries) {
        const id = idFor(entry.record, counter++);
        const overrideStatus = tileOverrides[id] ?? null;
        const baseCat = tileCategoryFor(entry.record.status);
        const effectiveCat = effectiveTileCategory(baseCat, overrideStatus);
        const baseStatusLabel = baseRowStatusLabel(entry.record);
        const effectiveStatusLabel = resolveEffectiveStatusLabel(
          baseStatusLabel,
          overrideStatus,
        );
        if (!effectiveStatusLabel) continue;
        items.push({
          id,
          entry,
          baseCat,
          effectiveCat,
          baseStatusLabel,
          effectiveStatusLabel,
          overrideStatus,
        });
      }
      if (items.length > 0) {
        out.push({ key: month.key, label: month.label, items });
      }
    }
    return out;
  }, [months, localIdsByRef, tileOverrides]);

  const handleViewChange = (next: 'list' | 'tiles') => {
    if (next === view) return;
    setPopupTile(null);
    const root = containerRef.current;
    const rects = new Map<string, DOMRect>();
    if (root && !prefersReducedMotion()) {
      root.querySelectorAll<HTMLElement>('[data-morph-id]').forEach((el) => {
        const id = el.getAttribute('data-morph-id');
        if (id) rects.set(id, el.getBoundingClientRect());
      });
    }
    prevRectsRef.current = rects;
    morphingFromRef.current = view;
    setView(next);
  };

  useLayoutEffect(() => {
    const fromView = morphingFromRef.current;
    const prevRects = prevRectsRef.current;
    morphingFromRef.current = null;
    prevRectsRef.current = new Map();

    const root = containerRef.current;
    if (!root || !fromView || prevRects.size === 0 || prefersReducedMotion()) {
      return;
    }

    const anims: Animation[] = [];

    root.querySelectorAll<HTMLElement>('[data-morph-id]').forEach((el) => {
      const id = el.getAttribute('data-morph-id');
      if (!id) return;
      const from = prevRects.get(id);
      if (!from || from.width <= 0 || from.height <= 0) return;
      const to = el.getBoundingClientRect();
      if (to.width <= 0 || to.height <= 0) return;

      const dx = from.left - to.left;
      const dy = from.top - to.top;
      const sx = from.width / to.width;
      const sy = from.height / to.height;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && Math.abs(sx - 1) < 0.01) {
        return;
      }

      if (typeof el.animate === 'function') {
        el.style.zIndex = '10';
        const anim = el.animate(
          MORPH_SPRING.map((t) => {
            const x = dx * (1 - t);
            const y = dy * (1 - t);
            const curSx = sx + (1 - sx) * t;
            const curSy = sy + (1 - sy) * t;
            return {
              transformOrigin: 'top left',
              transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0px) scale(${curSx.toFixed(4)}, ${curSy.toFixed(4)})`,
            };
          }),
          { duration: MORPH_MS, easing: 'linear' },
        );
        anim.onfinish = () => {
          el.style.zIndex = '';
        };
        anims.push(anim);
      }
    });

    root.querySelectorAll<HTMLElement>('[data-morph-fade]').forEach((el) => {
      if (typeof el.animate !== 'function') return;
      const isBadge = el.dataset.morphFade === 'badge';
      const anim = el.animate(
        isBadge
          ? [
              { opacity: 0, transform: 'scale(0.85)' },
              { opacity: 1, transform: 'scale(1)' },
            ]
          : [
              { opacity: 0, transform: 'translateX(16px)' },
              { opacity: 1, transform: 'translateX(0px)' },
            ],
        {
          duration: isBadge ? 240 : 280,
          delay: isBadge ? 100 : 40,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'both',
        },
      );
      anims.push(anim);
    });

    anims.forEach((a) => a.finished?.catch?.(() => {}));
  }, [view]);

  const toggleMonth = (key: string) => {
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openTilePopup = (
    anchorEl: HTMLElement,
    id: string,
    entry: HistoryEntry,
    monthLabel: string,
  ) => {
    if (popupTile?.id === id) {
      setPopupTile(null);
      return;
    }
    const baseCat = tileCategoryFor(entry.record.status);
    setPopupTile({
      id,
      record: entry.record,
      dayNumber: baseDayOf(entry),
      monthShort: monthShortOf(entry, monthLabel),
      timeAndWeekday: formatHistoryRowLabel(entry.record, calendarDayOrders),
      baseStatusLabel: baseRowStatusLabel(entry.record),
      baseCategory: baseCat,
      anchorRect: anchorEl.getBoundingClientRect(),
      anchorEl,
    });
  };

  const isEmpty =
    months.length === 0 || (view === 'list' && listMonths.length === 0);

  return (
    <section className="flex flex-col gap-3" aria-label="Class history">
      <div className="flex items-center justify-between gap-2">
        <MtrlButton
          variant="text"
          size="s"
          icon={sortOrder === 'desc' ? 'arrow_downward' : 'arrow_upward'}
          text={sortOrder === 'desc' ? 'Newest first' : 'Oldest first'}
          onClick={() => {
            setPopupTile(null);
            onSortChange(sortOrder === 'desc' ? 'asc' : 'desc');
          }}
        />
        <MtrlButtonGroup
          ariaLabel="Class history layout"
          size="s"
          variant="tonal"
          options={[
            { value: 'list', label: 'List view', icon: 'list' },
            { value: 'tiles', label: 'Tiles view', icon: 'grid_view' },
          ]}
          value={view}
          onChange={handleViewChange}
        />
      </div>

      <div ref={containerRef} className="flex flex-col gap-2">
        {loading && !records ? (
          <div className="flex flex-col gap-2" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-12 rounded-xl bg-(--mtrl-sys-color-surface-container) animate-pulse"
              />
            ))}
          </div>
        ) : isEmpty ? (
          <p className="text-sm text-(--mtrl-sys-color-on-surface-variant) rounded-2xl bg-(--mtrl-sys-color-surface-container) px-4 py-6 text-center">
            {noClasses
              ? 'No classes conducted yet'
              : 'No history records found for this class.'}
          </p>
        ) : view === 'tiles' ? (
          <div className="grid grid-cols-7 gap-y-1.5 gap-x-0 w-full max-w-[392px]">
            {gridCells.map((cell) => {
              if (cell.kind === 'month') {
                return (
                  <div
                    key={cell.id}
                    data-morph-fade="badge"
                    className="h-[52px] w-full flex items-center justify-center text-[11px] font-bold tracking-wide text-(--mtrl-sys-color-on-surface-variant)"
                  >
                    {cell.label}
                  </div>
                );
              }
              const entry = cell.entry!;
              const overrideStatus = tileOverrides[cell.id] ?? null;
              const effCat = cell.effectiveCat ?? 'upcoming';
              const day = baseDayOf(entry);
              const style = tileStyleFor(effCat);
              const isSelected = popupTile?.id === cell.id;
              const leftRadius = cell.mergeLeft
                ? 'rounded-l-none'
                : 'rounded-l-[14px]';
              const rightRadius = cell.mergeRight
                ? 'rounded-r-none'
                : 'rounded-r-[14px]';
              const textColor = String(style.color || '');
              const effectiveLabel =
                resolveEffectiveStatusLabel(
                  baseRowStatusLabel(entry.record),
                  overrideStatus,
                ) || 'Upcoming';
              const rowSub = formatHistoryRowLabel(
                entry.record,
                calendarDayOrders,
              );
              const monthLong = entry.date
                ? entry.date.toLocaleDateString('en-GB', { month: 'long' })
                : '';
              return (
                <button
                  key={cell.id}
                  type="button"
                  data-morph-id={cell.id}
                  aria-label={`${day} ${monthLong}${rowSub ? `, ${rowSub}` : ''} — ${effectiveLabel}`}
                  aria-expanded={isSelected}
                  onClick={(ev) =>
                    openTilePopup(ev.currentTarget, cell.id, entry, monthLong)
                  }
                  style={{ opacity: isSelected ? 0.3 : 1 }}
                  className={`relative h-[52px] w-full p-0 m-0 border-0 bg-transparent flex items-center justify-center text-[15px] leading-none cursor-pointer outline-none focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) transition-opacity duration-150 ${
                    effCat === 'upcoming' && overrideStatus === null
                      ? 'font-normal'
                      : 'font-bold'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      backgroundColor: style.backgroundColor,
                      left: cell.mergeLeft ? '-1px' : '2px',
                      right: cell.mergeRight ? '-1px' : '2px',
                      boxShadow:
                        overrideStatus !== null
                          ? `inset 0 0 0 1.5px color-mix(in srgb, ${textColor} 70%, transparent)`
                          : undefined,
                    }}
                    className={`absolute inset-y-0 ${leftRadius} ${rightRadius} transition-colors duration-200`}
                  />
                  <span className="relative z-1" style={{ color: textColor }}>
                    {day}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          listMonths.map((month) => {
            const isCollapsed = collapsed.has(month.key);
            return (
              <div key={month.key} className="flex flex-col gap-1.5">
                <button
                  type="button"
                  data-morph-fade="row"
                  aria-expanded={!isCollapsed}
                  onClick={() => toggleMonth(month.key)}
                  className="self-start flex items-center gap-1 rounded-full px-1 py-1 text-xs font-bold text-(--mtrl-sys-color-on-surface-variant) bg-transparent border-0 outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) cursor-pointer hover:text-(--mtrl-sys-color-on-surface)"
                >
                  <MtrlIcon
                    name={isCollapsed ? 'chevron_right' : 'keyboard_arrow_down'}
                    className="text-[18px]"
                  />
                  {month.label}
                </button>
                {!isCollapsed && (
                  <div className="flex flex-col gap-[2px]">
                    {month.items.map((item, index) => {
                      const isFirst = index === 0;
                      const isLast = index === month.items.length - 1;
                      const day = baseDayOf(item.entry);
                      const tileColors = tileStyleFor(item.effectiveCat);
                      const textColor = String(tileColors.color || '');
                      const rowLabel = formatHistoryRowLabel(
                        item.entry.record,
                        calendarDayOrders,
                      );
                      const isSelected = popupTile?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={(ev) => {
                            const square =
                              ev.currentTarget.querySelector<HTMLElement>(
                                '[data-morph-id]',
                              ) || ev.currentTarget;
                            openTilePopup(
                              square,
                              item.id,
                              item.entry,
                              month.label,
                            );
                          }}
                          aria-expanded={isSelected}
                          className="flex items-center gap-1.5 p-0 m-0 border-0 bg-transparent text-left cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) rounded-[16px]"
                        >
                          <div
                            data-morph-id={item.id}
                            style={{
                              backgroundColor: tileColors.backgroundColor,
                              color: textColor,
                              opacity: isSelected ? 0.35 : 1,
                              boxShadow:
                                item.overrideStatus !== null
                                  ? `inset 0 0 0 1.5px color-mix(in srgb, ${textColor} 70%, transparent)`
                                  : undefined,
                            }}
                            className="w-11 h-11 shrink-0 rounded-[14px] flex items-center justify-center text-[15px] font-bold relative transition-colors duration-200"
                          >
                            {day}
                          </div>
                          <div
                            data-morph-fade="row"
                            className={`flex-1 min-w-0 h-11 flex items-center justify-between gap-3 px-4 bg-(--mtrl-sys-color-surface-container-high) hover:bg-(--mtrl-sys-color-surface-container-highest) transition-colors ${
                              isFirst ? 'rounded-t-[16px]' : 'rounded-t-[4px]'
                            } ${isLast ? 'rounded-b-[16px]' : 'rounded-b-[4px]'}`}
                          >
                            <span className="min-w-0 truncate text-[13px] font-bold text-(--mtrl-sys-color-on-surface)">
                              {rowLabel}
                            </span>
                            <span
                              className={`shrink-0 text-[13px] font-bold ${listStatusTextClass(item.effectiveCat)}`}
                            >
                              {item.effectiveStatusLabel}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {popupTile && (
        <AttendanceTilePopup
          tile={popupTile}
          overrideStatus={tileOverrides[popupTile.id] ?? null}
          onSetOverride={(entryId, status) => {
            onSetOverride?.(entryId, status);
          }}
          onClose={() => setPopupTile(null)}
        />
      )}
    </section>
  );
};
