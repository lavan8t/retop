import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MtrlIcon } from '../mtrl';
import type { CalendarEvent } from '../../types/vtop';
import {
  calendarMilestoneAnnotation,
  calendarPopupClassCountLabel,
  formatCalendarPopupTitle,
  type CalendarDayExtra,
  type CalendarTileCategory,
} from './calendarHelpers';

export interface SelectedCalendarPopupDay {
  key: string;
  day: CalendarEvent;
  extra?: CalendarDayExtra;
  category: CalendarTileCategory;
  classCount: number;
  labCount: number;
  anchorRect: DOMRect;
  anchorEl: HTMLElement | null;
}

const POPUP_MIN_WIDTH = 260;
const POPUP_MAX_WIDTH = 348;
const SAFE_MARGIN = 16;
const POPUP_GAP = 6;
const OPEN_DURATION_MS = 380;
const CLOSE_DURATION_MS = 200;

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const CATEGORY_SURFACE_CLASSES: Record<CalendarTileCategory, string> = {
  holiday:
    'bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container)',
  exam: 'bg-(--mtrl-sys-color-tertiary-container) text-(--mtrl-sys-color-on-tertiary-container)',
  instructional:
    'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)',
  event:
    'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)',
  plain:
    'bg-(--mtrl-sys-color-surface-variant) text-(--mtrl-sys-color-on-surface-variant)',
};

const groupedShape = (index: number, total: number): string => {
  if (total <= 1) return 'rounded-[18px]';
  if (index === 0) return 'rounded-t-[18px] rounded-b-[4px]';
  if (index === total - 1) return 'rounded-t-[4px] rounded-b-[18px]';
  return 'rounded-[4px]';
};

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function sampleSpring(
  dampingRatio: number,
  stiffness: number,
  durationMs: number,
  steps = 24,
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

const OPEN_SPRING = sampleSpring(0.8, 380, OPEN_DURATION_MS);

function resolvePortalContainer(anchorEl: HTMLElement | null): Element {
  if (anchorEl) {
    const root = anchorEl.getRootNode();
    if (root && 'getElementById' in root) {
      const retopRoot = (root as ShadowRoot).getElementById('retop-root');
      if (retopRoot) return retopRoot;
    }
    if (root && 'querySelector' in root) {
      const retopRoot = (root as Document | ShadowRoot).querySelector(
        '#retop-root',
      );
      if (retopRoot) return retopRoot;
    }
  }
  return document.body;
}

function calculatePlacement({
  anchorRect,
  popupWidth,
  popupHeight,
  viewportW,
  viewportH,
}: {
  anchorRect: DOMRect;
  popupWidth: number;
  popupHeight: number;
  viewportW: number;
  viewportH: number;
}): { x: number; y: number } {
  const centerX = anchorRect.left + anchorRect.width / 2;
  const rawX = Math.round(centerX - popupWidth / 2);
  const x = Math.max(
    SAFE_MARGIN,
    Math.min(rawX, Math.max(SAFE_MARGIN, viewportW - popupWidth - SAFE_MARGIN)),
  );

  const spaceBelow = viewportH - SAFE_MARGIN - (anchorRect.bottom + POPUP_GAP);
  const spaceAbove = anchorRect.top - POPUP_GAP - SAFE_MARGIN;

  let y: number;
  if (spaceBelow >= popupHeight || spaceBelow >= spaceAbove) {
    y = Math.round(anchorRect.bottom + POPUP_GAP);
  } else {
    y = Math.round(anchorRect.top - POPUP_GAP - popupHeight);
  }
  y = Math.max(
    SAFE_MARGIN,
    Math.min(y, Math.max(SAFE_MARGIN, viewportH - popupHeight - SAFE_MARGIN)),
  );
  return { x, y };
}

interface PopupRow {
  title: string;
  subtitle?: string;
  icon?: string;
  onClick?: () => void;
}

/**
 * Desktop replica of retop-app's CalendarDayPopup.kt:
 * Portals directly into #retop-root (above VTOP corner button),
 * anchors above/below the clicked day tile with expressive spring motion,
 * displays exams, DAs, scheduled class count, and milestone chip in grouped rows.
 */
export const CalendarDayPopup = ({
  selected,
  onNavigate,
  onClose,
}: {
  selected: SelectedCalendarPopupDay;
  onNavigate: (
    view: 'examSchedule' | 'digitalAssignments' | 'timetable',
  ) => void;
  onClose: () => void;
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);
  const closingRef = useRef(false);
  const closedRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const anchorElRef = useRef(selected.anchorEl);
  anchorElRef.current = selected.anchorEl;

  const [pos, setPos] = useState<{ x: number; y: number; width: number }>(
    () => {
      const viewportW =
        typeof window !== 'undefined' ? window.innerWidth : 1280;
      const viewportH =
        typeof window !== 'undefined' ? window.innerHeight : 720;
      const width = Math.max(
        POPUP_MIN_WIDTH,
        Math.min(POPUP_MAX_WIDTH, viewportW - SAFE_MARGIN * 2),
      );
      const placed = calculatePlacement({
        anchorRect: selected.anchorRect,
        popupWidth: width,
        popupHeight: 160,
        viewportW,
        viewportH,
      });
      return { x: placed.x, y: placed.y, width };
    },
  );

  const portalTarget = resolvePortalContainer(selected.anchorEl);
  const { day, extra, category, classCount, labCount } = selected;
  const weekdayShort =
    day.dateObj instanceof Date && !isNaN(day.dateObj.getTime())
      ? SHORT_WEEKDAYS[day.dateObj.getDay()]
      : '';
  const headerTitle = formatCalendarPopupTitle(day, extra);
  const milestoneLabel = calendarMilestoneAnnotation(day.info, day.subInfo);

  const finishClose = () => {
    if (closedRef.current) return;
    closedRef.current = true;
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    anchorElRef.current?.focus?.({ preventScroll: true });
    onCloseRef.current();
  };

  const requestClose = () => {
    if (closingRef.current || closedRef.current) return;
    closingRef.current = true;
    const el = cardRef.current;
    if (!el || prefersReducedMotion() || typeof el.animate !== 'function') {
      finishClose();
      return;
    }
    const cs = getComputedStyle(el);
    const currentTransform =
      cs.transform === 'none'
        ? 'translate3d(0px, 0px, 0px) scale(1)'
        : cs.transform;
    const currentOpacity = cs.opacity || '1';
    animRef.current?.cancel();
    const anim = el.animate(
      [
        { transform: currentTransform, opacity: currentOpacity },
        { transform: 'translate3d(0px, 0px, 0px) scale(0.86)', opacity: 0 },
      ],
      {
        duration: CLOSE_DURATION_MS,
        easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
        fill: 'forwards',
      },
    );
    animRef.current = anim;
    anim.finished?.catch?.(() => {});
    anim.onfinish = () => finishClose();
    closeTimerRef.current = setTimeout(finishClose, CLOSE_DURATION_MS + 60);
  };

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const width = Math.max(
      POPUP_MIN_WIDTH,
      Math.min(POPUP_MAX_WIDTH, viewportW - SAFE_MARGIN * 2),
    );
    const popupHeight = Math.max(
      120,
      Math.round(el.getBoundingClientRect().height),
    );
    const placed = calculatePlacement({
      anchorRect: selected.anchorRect,
      popupWidth: width,
      popupHeight,
      viewportW,
      viewportH,
    });
    setPos({ x: placed.x, y: placed.y, width });

    if (prefersReducedMotion() || typeof el.animate !== 'function') return;

    const anchorCx = selected.anchorRect.left + selected.anchorRect.width / 2;
    const anchorCy = selected.anchorRect.top + selected.anchorRect.height / 2;
    const targetCx = placed.x + width / 2;
    const targetCy = placed.y + popupHeight / 2;
    const dx = Math.round(anchorCx - targetCx);
    const dy = Math.round(anchorCy - targetCy);

    animRef.current?.cancel();
    const anim = el.animate(
      OPEN_SPRING.map((t) => {
        const tx = dx * (1 - t);
        const ty = dy * (1 - t);
        const sc = 0.8 + 0.2 * t;
        return {
          transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0px) scale(${sc.toFixed(4)})`,
          opacity: Math.min(1, Math.max(0, t * 1.6)),
        };
      }),
      { duration: OPEN_DURATION_MS, easing: 'linear' },
    );
    animRef.current = anim;
    anim.finished?.catch?.(() => {});
  }, [selected.key, selected.anchorRect]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        requestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);

  useEffect(
    () => () => {
      if (closeTimerRef.current !== null) {
        clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      animRef.current?.cancel();
    },
    [],
  );

  const rows: PopupRow[] = [];
  if (extra?.exams) {
    for (const exam of extra.exams) {
      const sub = [exam.examType, exam.examTime, exam.venue]
        .filter((s) => s && s !== '-')
        .join(', ');
      rows.push({
        title: exam.courseTitle || exam.courseCode || exam.examType || 'Exam',
        subtitle: sub || undefined,
        onClick: () => {
          finishClose();
          onNavigate('examSchedule');
        },
      });
    }
  }
  if (extra?.das) {
    for (const da of extra.das) {
      rows.push({
        title: da.title,
        subtitle: da.course || undefined,
        onClick: () => {
          finishClose();
          onNavigate('digitalAssignments');
        },
      });
    }
  }
  const hasExam = Boolean(day.isExam || (extra && extra.exams.length > 0));
  if (day.isInstructional && !hasExam) {
    const total = classCount + labCount;
    rows.push({
      title: calendarPopupClassCountLabel(classCount, labCount),
      icon: total > 0 ? 'schedule' : undefined,
      onClick: () => {
        finishClose();
        onNavigate('timetable');
      },
    });
  }
  const cleanSub = (day.subInfo || '').replace(/[()]/g, '').trim();
  if (
    cleanSub &&
    cleanSub.toLowerCase() !== headerTitle.toLowerCase() &&
    !rows.some((r) => r.title.toLowerCase() === cleanSub.toLowerCase())
  ) {
    rows.push({ title: cleanSub });
  }

  return createPortal(
    <div
      className="fixed inset-0"
      style={{ zIndex: 9500 }}
      data-calendar-day-popup-backdrop="true"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="false"
        aria-label={`${day.dayNumber} ${weekdayShort}, ${headerTitle}`}
        style={{
          zIndex: 9501,
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: `${pos.width}px`,
          transformOrigin: 'center center',
        }}
        className={`fixed rounded-[24px] shadow-[0_8px_28px_rgba(0,0,0,0.38)] pb-3 flex flex-col max-h-[calc(100vh-32px)] overflow-y-auto ${CATEGORY_SURFACE_CLASSES[category]}`}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle matching CalendarDayPopup.kt */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 mb-1.5 h-1 w-8 rounded-full bg-current opacity-25"
        />

        {/* Header: day + short weekday on left, title on right */}
        <div className="flex items-center gap-2.5 px-3 py-1.5">
          <div className="w-[46px] h-[46px] shrink-0 flex flex-col items-center justify-center">
            <span className="text-[19px] font-bold leading-[21px] text-center">
              {day.dayNumber}
            </span>
            {weekdayShort && (
              <span className="text-[10px] font-bold leading-[11px] opacity-75 text-center">
                {weekdayShort}
              </span>
            )}
          </div>
          <span className="min-w-0 flex-1 text-[16px] font-bold leading-snug break-words">
            {headerTitle}
          </span>
        </div>

        {(milestoneLabel || rows.length > 0) && (
          <div className="flex flex-col gap-2 px-3 pt-1">
            {milestoneLabel && (
              <span className="self-start rounded-lg bg-current/12 px-2 py-0.5 text-xs font-bold">
                {milestoneLabel}
              </span>
            )}

            {rows.length > 0 && (
              <div className="flex flex-col gap-[2px]">
                {rows.map((row, idx) => {
                  const shape = groupedShape(idx, rows.length);
                  const inner = (
                    <>
                      {row.icon && (
                        <MtrlIcon
                          name={row.icon}
                          className="mr-2 text-[18px] shrink-0"
                        />
                      )}
                      <span className="min-w-0 flex-1 flex flex-col gap-0.5 text-left">
                        <span className="text-[14px] font-medium leading-snug break-words">
                          {row.title}
                        </span>
                        {row.subtitle && (
                          <span className="text-xs font-medium opacity-75 leading-snug break-words">
                            {row.subtitle}
                          </span>
                        )}
                      </span>
                    </>
                  );

                  if (row.onClick) {
                    return (
                      <button
                        key={`${row.title}-${idx}`}
                        type="button"
                        onClick={row.onClick}
                        className={`flex w-full items-center border-0 bg-current/10 hover:bg-current/15 px-3 py-2.5 text-current transition-colors cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-current ${shape}`}
                      >
                        {inner}
                      </button>
                    );
                  }
                  return (
                    <div
                      key={`${row.title}-${idx}`}
                      className={`flex w-full items-center bg-current/10 px-3 py-2.5 text-current ${shape}`}
                    >
                      {inner}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>,
    portalTarget,
  );
};
