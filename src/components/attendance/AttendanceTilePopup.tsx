import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MtrlButtonGroup, MtrlIconButton } from '../mtrl';
import type { AttendanceRecord } from '../../types/vtop';
import { tileStyleFor } from './ClassHistory';
import {
  defaultOverrideStatusForRecord,
  effectiveTileCategory,
  resolveEffectiveStatusLabel,
  TILE_OVERRIDE_OPTIONS,
  type TileCategory,
  type TileOverrideStatus,
} from './tileOverrides';

export interface SelectedAttendancePopupTile {
  id: string;
  record: AttendanceRecord;
  dayNumber: string;
  monthShort: string;
  timeAndWeekday: string;
  baseStatusLabel: string;
  baseCategory: TileCategory;
  anchorRect: DOMRect;
  anchorEl: HTMLElement | null;
}

const POPUP_MIN_WIDTH = 248;
const POPUP_MAX_WIDTH = 312;
const SAFE_MARGIN = 16;
const POPUP_GAP = 6;
const OPEN_DURATION_MS = 380;
const CLOSE_DURATION_MS = 200;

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

/**
 * Desktop replica of retop-app's AttendanceTilePopup.kt:
 * Portals directly into #retop-root (escaping app.tsx's containing blocks),
 * anchors above/below the tapped tile with expressive spring motion,
 * lets users toggle Present / Absent / OD with live color transition,
 * and shows Reset when overridden.
 */
export const AttendanceTilePopup = ({
  tile,
  overrideStatus,
  onSetOverride,
  onClose,
}: {
  tile: SelectedAttendancePopupTile;
  overrideStatus: TileOverrideStatus | null;
  onSetOverride: (entryId: string, status: TileOverrideStatus | null) => void;
  onClose: () => void;
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<Animation | null>(null);
  const closingRef = useRef(false);
  const closedRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const anchorElRef = useRef(tile.anchorEl);
  anchorElRef.current = tile.anchorEl;
  const [positioned, setPositioned] = useState(false);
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
        anchorRect: tile.anchorRect,
        popupWidth: width,
        popupHeight: 168,
        viewportW,
        viewportH,
      });
      return { x: placed.x, y: placed.y, width };
    },
  );

  const portalTarget = resolvePortalContainer(tile.anchorEl);
  const effectiveCategory = effectiveTileCategory(
    tile.baseCategory,
    overrideStatus,
  );
  const colors = tileStyleFor(effectiveCategory);
  const bgColor = String(colors.backgroundColor || '');
  const textColor = String(colors.color || '');
  const statusLabel =
    resolveEffectiveStatusLabel(tile.baseStatusLabel, overrideStatus) ||
    (tile.baseCategory === 'upcoming' ? 'Upcoming' : '');
  const selectedToggle: TileOverrideStatus | null =
    overrideStatus ?? defaultOverrideStatusForRecord(tile.record);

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
    // Fallback guarantees dismissal even if the compositor drops onfinish.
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
    const rect = el.getBoundingClientRect();
    const popupHeight = Math.max(140, Math.round(rect.height));
    const placed = calculatePlacement({
      anchorRect: tile.anchorRect,
      popupWidth: width,
      popupHeight,
      viewportW,
      viewportH,
    });
    setPos({ x: placed.x, y: placed.y, width });
    const rafId = requestAnimationFrame(() => setPositioned(true));

    if (prefersReducedMotion() || typeof el.animate !== 'function') {
      return () => cancelAnimationFrame(rafId);
    }

    const anchorCx = tile.anchorRect.left + tile.anchorRect.width / 2;
    const anchorCy = tile.anchorRect.top + tile.anchorRect.height / 2;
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
    return () => cancelAnimationFrame(rafId);
  }, [tile.id, tile.anchorRect]);

  // Re-clamp placement when the viewport resizes.
  useEffect(() => {
    const onResize = () => {
      const el = cardRef.current;
      if (!el || !tile.anchorEl) return;
      const anchor = tile.anchorEl.getBoundingClientRect();
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const width = Math.max(
        POPUP_MIN_WIDTH,
        Math.min(POPUP_MAX_WIDTH, viewportW - SAFE_MARGIN * 2),
      );
      const placed = calculatePlacement({
        anchorRect: anchor,
        popupWidth: width,
        popupHeight: Math.max(
          140,
          Math.round(el.getBoundingClientRect().height),
        ),
        viewportW,
        viewportH,
      });
      setPos({ x: placed.x, y: placed.y, width });
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [tile.anchorEl]);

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

  const toggleTintVars = {
    '--mtrl-sys-color-secondary-container': `color-mix(in srgb, ${textColor} 12%, transparent)`,
    '--mtrl-sys-color-on-secondary-container': textColor,
    '--mtrl-sys-color-secondary': textColor,
    '--mtrl-sys-color-on-secondary': bgColor,
    '--mtrl-toolbar-item-selected-tonal-container': textColor,
    '--mtrl-toolbar-item-selected-tonal-color': bgColor,
    '--mtrl-sys-color-on-surface': textColor,
    '--mtrl-sys-color-on-surface-variant': textColor,
    '--mtrl-sys-color-outline': `color-mix(in srgb, ${textColor} 20%, transparent)`,
    width: '100%',
  } as React.CSSProperties;

  const headerSub =
    tile.timeAndWeekday || tile.record.slot || tile.record.date || '';

  return createPortal(
    <div
      className="fixed inset-0"
      style={{ zIndex: 9500 }}
      data-attendance-tile-popup-backdrop="true"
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
        aria-label={`Attendance entry ${tile.dayNumber} ${tile.monthShort}`}
        style={{
          zIndex: 9501,
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: `${pos.width}px`,
          backgroundColor: bgColor,
          color: textColor,
          borderColor:
            overrideStatus !== null
              ? `color-mix(in srgb, ${textColor} 65%, transparent)`
              : 'transparent',
          transformOrigin: 'center center',
          transition: positioned
            ? 'background-color 260ms cubic-bezier(0.2, 0, 0, 1), color 260ms cubic-bezier(0.2, 0, 0, 1), border-color 220ms cubic-bezier(0.2, 0, 0, 1), top 200ms cubic-bezier(0.2, 0, 0, 1)'
            : 'none',
        }}
        className="fixed rounded-[24px] border-[1.5px] shadow-[0_8px_28px_rgba(0,0,0,0.38)] pb-3 flex flex-col max-h-[calc(100vh-32px)] overflow-y-auto"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag handle matching AttendanceTilePopup.kt */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 mb-1.5 h-1 w-8 rounded-full"
          style={{
            backgroundColor: `color-mix(in srgb, ${textColor} 25%, transparent)`,
          }}
        />

        {/* Header row: day + month short on left, time/weekday + status on center, fixed Reset icon slot on top-right */}
        <div className="flex items-start gap-2.5 pl-3 pr-2 py-1.5">
          <div className="w-[46px] h-[46px] shrink-0 flex flex-col items-center justify-center">
            <span className="text-[19px] font-bold leading-[21px] text-center">
              {tile.dayNumber}
            </span>
            <span
              className="text-[10px] font-bold leading-[11px] uppercase tracking-wide text-center"
              style={{ opacity: 0.75 }}
            >
              {tile.monthShort}
            </span>
          </div>
          <div className="min-w-0 flex-1 flex flex-col gap-0.5 pt-0.5">
            <span className="text-[13px] font-bold leading-snug line-clamp-2">
              {headerSub}
            </span>
            {statusLabel && (
              <span
                className="text-[12px] font-semibold leading-tight"
                style={{ opacity: 0.85 }}
              >
                {statusLabel}
                {overrideStatus !== null ? '*' : ''}
              </span>
            )}
          </div>
          <div
            className="w-9 h-9 shrink-0 flex items-center justify-center transition-opacity duration-150"
            style={
              {
                opacity: overrideStatus !== null ? 1 : 0,
                pointerEvents: overrideStatus !== null ? 'auto' : 'none',
                '--mtrl-sys-color-on-surface': textColor,
                '--mtrl-sys-color-on-surface-variant': textColor,
              } as React.CSSProperties
            }
            aria-hidden={overrideStatus === null}
          >
            <MtrlIconButton
              icon="restart_alt"
              variant="standard"
              size="s"
              ariaLabel="Reset"
              tooltip="Reset"
              disabled={overrideStatus === null}
              onClick={() => onSetOverride(tile.id, null)}
            />
          </div>
        </div>

        {/* Connected Material button group: Present | Absent | OD */}
        <div
          className="px-3 pt-2 [&_.mtrl-button-group]:w-full [&_.mtrl-button-group]:flex [&_.mtrl-button-group>*]:flex-1"
          style={toggleTintVars}
        >
          <MtrlButtonGroup<TileOverrideStatus>
            ariaLabel="Override attendance status"
            size="s"
            variant="tonal"
            allowEmpty
            options={TILE_OVERRIDE_OPTIONS.map((opt) => ({
              value: opt.value,
              label: opt.label,
              text: opt.label,
            }))}
            value={selectedToggle}
            onChange={(next) => onSetOverride(tile.id, next)}
            className="w-full"
          />
        </div>
      </div>
    </div>,
    portalTarget,
  );
};
