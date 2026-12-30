import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react';
import { createPortal } from 'react-dom';
import { MtrlIconButton, MtrlLoadingIndicator } from '../mtrl';
import { Badge, CourseTypeBadge } from '../ui/Badge';
import { WhatIfGradeCalculator } from '../course-page/WhatIfGradeCalculator';
import type { GradeCourse } from '../../types/vtop';
import type { VTOPNetwork } from '../../utils/network';
import {
  ABSOLUTE_DEFAULT_RANGE_MAP,
  buildSpectrumScale,
  cleanAssessmentTitle,
  formatCleanNum,
  formatCourseTypeAbbreviation,
  getEffectiveWeightageMark,
  gradeSpectrumFillVar,
  gradeSpectrumTextVar,
  normalizeGrade,
} from './gradeLogic';

/**
 * Sample a damped harmonic oscillator matching Jetpack Compose's
 * `MotionScheme.expressive().defaultSpatialSpec()` (dampingRatio=0.8, stiffness=380).
 */
function sampleSpring(
  dampingRatio: number,
  stiffness: number,
  durationMs: number,
  steps = 32,
): number[] {
  const omega0 = Math.sqrt(stiffness);
  const zeta = dampingRatio;
  const omegaD = omega0 * Math.sqrt(Math.max(0, 1 - zeta * zeta));
  const durationSec = durationMs / 1000;
  const values: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * durationSec;
    if (i === steps) {
      values.push(1);
      continue;
    }
    const env = Math.exp(-zeta * omega0 * t);
    const progress =
      zeta < 1
        ? 1 -
          env *
            (Math.cos(omegaD * t) +
              ((zeta * omega0) / omegaD) * Math.sin(omegaD * t))
        : 1 - env * (1 + omega0 * t);
    values.push(progress);
  }
  return values;
}

const OPEN_SPRING_DURATION_MS = 420;
const CLOSE_DURATION_MS = 220;
const OPEN_SPRING = sampleSpring(0.8, 380, OPEN_SPRING_DURATION_MS);
const START_SCALE = 0.86;

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const isTotalRow = (title: string): boolean => /total/i.test(title);

const formatTotalNum = (value: number, isFinal: boolean): string => {
  if (!Number.isFinite(value)) return '0';
  if (isFinal) return String(Math.ceil(value));
  return formatCleanNum(value) || '0';
};

interface GradeDetailDialogProps {
  course: GradeCourse;
  sourceEl: HTMLElement | null;
  sourceRect: DOMRect | null;
  sourceRadius: string;
  currentGrade: string;
  isPredicted: boolean;
  isFinal: boolean;
  isLoadingDetails: boolean;
  network: VTOPNetwork;
  selectedSem: string;
  isLatestSem: boolean;
  onGradePredicted: (grade: string | null) => void;
  renderGradeSelect?: React.ReactNode;
  onClose: () => void;
}

interface SpectrumBarProps {
  gradesRange?: Record<string, string>;
  isAbsolute: boolean;
  userScore: number;
  meanScore: number;
  isFinal: boolean;
}

const SpectrumBar: React.FC<SpectrumBarProps> = ({
  gradesRange,
  isAbsolute,
  userScore,
  meanScore,
  isFinal,
}) => {
  const effectiveRange =
    gradesRange && Object.keys(gradesRange).length > 0
      ? gradesRange
      : isAbsolute
        ? ABSOLUTE_DEFAULT_RANGE_MAP
        : undefined;

  const scale = useMemo(
    () => buildSpectrumScale(effectiveRange, isAbsolute, userScore, meanScore),
    [effectiveRange, isAbsolute, userScore, meanScore],
  );

  const userFraction = scale.fractionOf(userScore);
  const meanFraction = scale.fractionOf(meanScore);
  const scoreText = formatTotalNum(userScore, isFinal);
  const barInsetPx = 18;

  return (
    <div className="flex flex-col w-full pt-1 select-none">
      <div
        className="relative w-full h-[26px]"
        style={{ paddingLeft: barInsetPx, paddingRight: barInsetPx }}
      >
        <div className="relative w-full h-full">
          <div
            className="pointer-events-none absolute bottom-0 -translate-x-1/2 flex flex-col items-center"
            style={{ left: `${userFraction * 100}%` }}
          >
            <span className="rounded-[6px] bg-(--mtrl-sys-color-primary) px-[7px] py-[2px] text-[11px] font-bold leading-tight text-(--mtrl-sys-color-on-primary) whitespace-nowrap">
              {scoreText}
            </span>
            <svg
              width="8"
              height="5"
              viewBox="0 0 8 5"
              aria-hidden="true"
              className="block"
            >
              <path d="M0 0 H8 L4 5 Z" fill="var(--mtrl-sys-color-primary)" />
            </svg>
          </div>
        </div>
      </div>

      <div
        className="relative w-full"
        style={{ paddingLeft: barInsetPx, paddingRight: barInsetPx }}
      >
        <div className="relative h-[28px] w-full">
          <div
            role="img"
            aria-label={`Grade spectrum from F to S. Your total score ${scoreText}${!isAbsolute && meanScore > 0 ? `. Class mean ${formatCleanNum(meanScore)}` : ''}.`}
            className="flex h-full w-full overflow-hidden rounded-[6px]"
          >
            {scale.segments.map((seg) => (
              <div
                key={seg.grade}
                className="flex h-full items-center justify-center min-w-0"
                style={{
                  flexGrow: seg.weight,
                  flexBasis: 0,
                  backgroundColor: gradeSpectrumFillVar(seg.grade),
                }}
              >
                <span className="text-[11px] font-extrabold text-white leading-none whitespace-nowrap">
                  {seg.grade}
                </span>
              </div>
            ))}
          </div>

          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-[1px] -bottom-[1px] -translate-x-1/2 flex items-stretch justify-center"
            style={{ left: `${userFraction * 100}%` }}
          >
            <span className="w-[4px] h-full rounded-full bg-(--mtrl-sys-color-surface)/90 flex items-center justify-center">
              <span className="block w-[2px] h-full rounded-full bg-(--mtrl-sys-color-primary)" />
            </span>
          </div>
        </div>
      </div>

      {!isAbsolute && meanScore > 0 && (
        <div
          className="relative w-full h-[6px]"
          style={{ paddingLeft: barInsetPx, paddingRight: barInsetPx }}
        >
          <div className="relative w-full h-full">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 -translate-x-1/2"
              style={{ left: `${meanFraction * 100}%` }}
            >
              <svg width="7" height="6" viewBox="0 0 7 6" className="block">
                <path
                  d="M0 5.5 H7 L3.5 1 Z"
                  fill="var(--mtrl-sys-color-on-surface)"
                  fillOpacity="0.92"
                />
              </svg>
            </div>
          </div>
        </div>
      )}

      <div
        className="relative w-full h-[16px] mt-[3px]"
        style={{ paddingLeft: barInsetPx, paddingRight: barInsetPx }}
      >
        <div className="relative w-full h-full">
          {scale.segments.map((seg) =>
            seg.boundaryLabel ? (
              <span
                key={seg.grade}
                className="pointer-events-none absolute top-0 -translate-x-1/2 text-[11px] font-semibold leading-none text-(--mtrl-sys-color-on-surface)/88 whitespace-nowrap"
                style={{ left: `${scale.fractionOf(seg.start) * 100}%` }}
              >
                {seg.boundaryLabel}
              </span>
            ) : null,
          )}
        </div>
      </div>
    </div>
  );
};

export const GradeDetailDialog: React.FC<GradeDetailDialogProps> = ({
  course,
  sourceEl,
  sourceRect,
  currentGrade,
  isPredicted,
  isFinal,
  isLoadingDetails,
  network,
  selectedSem,
  isLatestSem,
  onGradePredicted,
  renderGradeSelect,
  onClose,
}) => {
  const scrimRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const activeAnimsRef = useRef<Animation[]>([]);
  const originDeltaRef = useRef({ dx: 0, dy: 0 });
  const mountedSettledRef = useRef(false);

  const portalTarget = useMemo(() => {
    if (typeof document === 'undefined') return null;
    const nodeRoot = sourceEl?.getRootNode?.();
    if (nodeRoot instanceof ShadowRoot) {
      return nodeRoot.getElementById('retop-root') ?? document.body;
    }
    const globalShadow = (globalThis as { __retopShadowRoot?: ShadowRoot })
      .__retopShadowRoot;
    if (globalShadow instanceof ShadowRoot) {
      return globalShadow.getElementById('retop-root') ?? document.body;
    }
    return document.body;
  }, [sourceEl]);

  const normalized = normalizeGrade(currentGrade);
  const typeTag = formatCourseTypeAbbreviation(course.type);
  const isLab = typeTag === 'LO' || typeTag === 'ELA';
  const isPassFail = Boolean(course.notIncludedInGpa);
  const isAbsolute =
    isLab ||
    /absolute/i.test(course.gradingType || '') ||
    (!course.mean && !course.sd);
  const displayGrade =
    normalized !== '-' && (isPredicted || (!isFinal && !isLab))
      ? `${normalized}*`
      : normalized;
  const cleanCredits = formatCleanNum(course.c || course.credits);

  const { nonTotalAssessments, scoredWeightage, maxWeightage } = useMemo(() => {
    const list = course.assessments || [];
    const regular = list
      .filter((a) => !isTotalRow(a.title || ''))
      .map((a) => ({
        ...a,
        title: cleanAssessmentTitle(a.title || ''),
      }));
    const totalRow = list.find((a) => isTotalRow(a.title || ''));

    let scored = 0;
    let max = 0;
    for (const a of regular) {
      const eff = getEffectiveWeightageMark(a);
      const w = parseFloat(
        String(a.weightage || '')
          .replace(/%/g, '')
          .trim(),
      );
      if (eff !== null) scored += eff;
      if (Number.isFinite(w)) max += w;
    }

    if (scored === 0 && totalRow) {
      const ts = getEffectiveWeightageMark(totalRow);
      if (ts !== null) scored = ts;
    }
    if (scored === 0 && course.grandTotal) {
      const gt = parseFloat(course.grandTotal);
      if (Number.isFinite(gt)) scored = gt;
    }
    return {
      nonTotalAssessments: regular,
      scoredWeightage: scored,
      maxWeightage: max > 0 ? max : scored > 0 ? 100 : 0,
    };
  }, [course.assessments, course.grandTotal]);

  const strengthText =
    course.classStrength && course.classStrength !== '-'
      ? course.gradingStrength && course.gradingStrength !== '-'
        ? `${formatCleanNum(course.gradingStrength)}/${formatCleanNum(course.classStrength)}`
        : formatCleanNum(course.classStrength)
      : null;
  const meanVal = parseFloat(
    String(course.mean || '')
      .replace(/%/g, '')
      .trim(),
  );
  const meanText =
    !isLab && course.mean && course.mean !== '-'
      ? formatCleanNum(course.mean)
      : null;
  const sdText =
    !isLab && course.sd && course.sd !== '-' ? formatCleanNum(course.sd) : null;
  const showStatMetrics =
    !isPassFail && !isLab && Boolean(strengthText || meanText || sdText);
  const showSpectrum =
    !isPassFail &&
    (scoredWeightage > 0 ||
      Boolean(
        course.gradesRange && Object.keys(course.gradesRange).length > 0,
      ) ||
      isAbsolute);
  const showStatsSection =
    normalized !== '-' || showStatMetrics || showSpectrum;

  const getSourceCardEl = useCallback((): HTMLElement | null => {
    if (!sourceEl) return null;
    return (sourceEl.closest?.('div') as HTMLElement | null) ?? sourceEl;
  }, [sourceEl]);

  const positionDialog = useCallback(
    (dialog: HTMLDivElement, smooth: boolean) => {
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const w = Math.min(vw - 32, 480);
      const maxH = Math.round(vh * 0.85);
      dialog.style.width = `${w}px`;
      dialog.style.maxHeight = `${maxH}px`;
      dialog.style.left = `${Math.round((vw - w) / 2)}px`;
      const h = Math.min(dialog.offsetHeight || 200, maxH);
      const targetTop = Math.max(20, Math.round((vh - h) / 2));
      dialog.style.transition = smooth
        ? 'top 220ms cubic-bezier(0.2, 0, 0, 1)'
        : 'none';
      dialog.style.top = `${targetTop}px`;
      return {
        left: Math.round((vw - w) / 2),
        top: targetTop,
        width: w,
        height: h,
      };
    },
    [],
  );

  // Gently dim the source row card while open (never vanishes into a blank hole).
  useLayoutEffect(() => {
    const rowEl = getSourceCardEl();
    if (!rowEl) return;
    const prevOpacity = rowEl.style.opacity;
    const prevTransition = rowEl.style.transition;
    rowEl.style.transition = 'opacity 180ms cubic-bezier(0.2, 0, 0, 1)';
    rowEl.style.opacity = '0.35';
    return () => {
      rowEl.style.opacity = prevOpacity;
      rowEl.style.transition = prevTransition;
      sourceEl?.focus?.({ preventScroll: true });
    };
  }, [getSourceCardEl, sourceEl]);

  // Smoothly re-center vertically when async assessments arrive without snapping.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (closingRef.current || !mountedSettledRef.current) return;
      positionDialog(dialog, true);
    });
    ro.observe(dialog);
    return () => ro.disconnect();
  }, [positionDialog]);

  // Single-element GPU transform + opacity open animation (zero clip-path flash, zero empty box).
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const scrim = scrimRef.current;
    if (!dialog) return;

    const target = positionDialog(dialog, false);
    const targetCx = target.left + target.width / 2;
    const targetCy = target.top + target.height / 2;

    const rawSrc = getSourceCardEl()?.isConnected
      ? getSourceCardEl()!.getBoundingClientRect()
      : sourceRect;

    const dx =
      rawSrc && rawSrc.width > 0
        ? Math.round(rawSrc.left + rawSrc.width / 2 - targetCx)
        : 0;
    const dy =
      rawSrc && rawSrc.height > 0
        ? Math.round(rawSrc.top + rawSrc.height / 2 - targetCy)
        : 16;
    originDeltaRef.current = { dx, dy };

    const reduced = prefersReducedMotion();
    const anims: Animation[] = [];

    if (scrim) {
      scrim.style.opacity = '0';
      if (typeof scrim.animate === 'function') {
        const sAnim = scrim.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: reduced ? 80 : 200,
          easing: 'cubic-bezier(0.2, 0, 0, 1)',
          fill: 'forwards',
        });
        sAnim.onfinish = () => {
          if (!closingRef.current && scrimRef.current) {
            scrimRef.current.style.opacity = '1';
          }
        };
        anims.push(sAnim);
      } else {
        scrim.style.opacity = '1';
      }
    }

    if (reduced || typeof dialog.animate !== 'function') {
      dialog.style.opacity = '1';
      dialog.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
      mountedSettledRef.current = true;
    } else {
      // Set exact frame-0 inline styles before starting WAAPI so frame 0 can never flash.
      dialog.style.opacity = '0';
      dialog.style.transform = `translate3d(${dx}px, ${dy}px, 0px) scale(${START_SCALE})`;

      const transformAnim = dialog.animate(
        OPEN_SPRING.map((t) => ({
          transform: `translate3d(${lerp(dx, 0, t).toFixed(2)}px, ${lerp(dy, 0, t).toFixed(2)}px, 0px) scale(${lerp(START_SCALE, 1, t).toFixed(4)})`,
        })),
        {
          duration: OPEN_SPRING_DURATION_MS,
          easing: 'linear',
          fill: 'forwards',
        },
      );
      const fadeAnim = dialog.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 180,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
        fill: 'forwards',
      });

      fadeAnim.onfinish = () => {
        if (!closingRef.current && dialogRef.current) {
          dialogRef.current.style.opacity = '1';
        }
      };
      transformAnim.onfinish = () => {
        if (!closingRef.current && dialogRef.current) {
          dialogRef.current.style.transform =
            'translate3d(0px, 0px, 0px) scale(1)';
          mountedSettledRef.current = true;
        }
      };

      anims.push(transformAnim, fadeAnim);
    }

    anims.forEach((a) => a.finished?.catch?.(() => {}));
    activeAnimsRef.current = anims;

    return () => {
      activeAnimsRef.current.forEach((a) => a.cancel());
      activeAnimsRef.current = [];
    };
    // Only run once per dialog mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleRequestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    mountedSettledRef.current = false;

    const dialog = dialogRef.current;
    const scrim = scrimRef.current;
    if (!dialog) {
      onClose();
      return;
    }

    dialog.setAttribute('aria-busy', 'true');
    dialog.style.pointerEvents = 'none';
    dialog.style.transition = 'none';

    const reduced = prefersReducedMotion();
    if (reduced || typeof dialog.animate !== 'function') {
      onClose();
      return;
    }

    // Read the live interpolated transform & opacity BEFORE cancelling open animations.
    const computed =
      typeof window !== 'undefined' ? window.getComputedStyle(dialog) : null;
    const startTransform =
      computed?.transform && computed.transform !== 'none'
        ? computed.transform
        : 'translate3d(0px, 0px, 0px) scale(1)';
    const startOpacity = parseFloat(computed?.opacity || '1') || 1;
    const scrimOpacity = scrim
      ? parseFloat(window.getComputedStyle(scrim).opacity || '1') || 1
      : 1;

    // Recompute destination delta against the row's current position in case of scroll/resize.
    const targetLeft = parseFloat(dialog.style.left || '0');
    const targetTop = parseFloat(dialog.style.top || '0');
    const targetCx = targetLeft + dialog.offsetWidth / 2;
    const targetCy = targetTop + dialog.offsetHeight / 2;
    const liveRow = getSourceCardEl();
    const rawDest =
      liveRow && liveRow.isConnected
        ? liveRow.getBoundingClientRect()
        : sourceRect;
    const endDx =
      rawDest && rawDest.width > 0
        ? Math.round(rawDest.left + rawDest.width / 2 - targetCx)
        : originDeltaRef.current.dx;
    const endDy =
      rawDest && rawDest.height > 0
        ? Math.round(rawDest.top + rawDest.height / 2 - targetCy)
        : originDeltaRef.current.dy;

    activeAnimsRef.current.forEach((a) => a.cancel());
    activeAnimsRef.current = [];

    dialog.style.transform = startTransform;
    dialog.style.opacity = String(startOpacity);

    const closeAnims: Animation[] = [];
    if (scrim && typeof scrim.animate === 'function') {
      closeAnims.push(
        scrim.animate([{ opacity: scrimOpacity }, { opacity: 0 }], {
          duration: CLOSE_DURATION_MS,
          easing: 'cubic-bezier(0.4, 0, 1, 1)',
          fill: 'forwards',
        }),
      );
    }

    const closeTransform = dialog.animate(
      [
        { transform: startTransform, opacity: startOpacity },
        {
          transform: `translate3d(${endDx}px, ${endDy}px, 0px) scale(${START_SCALE})`,
          opacity: 0,
        },
      ],
      {
        duration: CLOSE_DURATION_MS,
        easing: 'cubic-bezier(0.4, 0, 1, 1)',
        fill: 'forwards',
      },
    );
    closeAnims.push(closeTransform);
    closeAnims.forEach((a) => a.finished?.catch?.(() => {}));
    activeAnimsRef.current = closeAnims;

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onClose();
    };
    closeTransform.onfinish = finish;
    closeTransform.oncancel = finish;
  }, [getSourceCardEl, onClose, sourceRect]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleRequestClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleRequestClose]);

  const dialogTree = (
    <div className="fixed inset-0 z-10000">
      <div
        ref={scrimRef}
        aria-hidden="true"
        onClick={handleRequestClose}
        className="fixed inset-0 bg-black/52"
      />

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={course.title}
        aria-busy={isLoadingDetails}
        style={{
          position: 'fixed',
          willChange: 'transform, opacity',
        }}
        className="flex flex-col overflow-hidden rounded-[28px] bg-(--mtrl-sys-color-surface-container-highest) text-(--mtrl-sys-color-on-surface) shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Header matching CourseGradeDetailsDialog.kt */}
          <div className="flex items-center gap-2 pl-5 pr-2 pt-3.5 pb-2.5 shrink-0">
            <div className="min-w-0 flex-1 flex flex-col gap-0.5">
              <h2 className="text-[17px] font-bold leading-snug line-clamp-2 text-(--mtrl-sys-color-on-surface)">
                {course.title}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-(--mtrl-sys-color-on-surface-variant)">
                <span>{course.code}</span>
                <CourseTypeBadge type={course.type} />
                {isPassFail && <Badge tone="muted">NGCR</Badge>}
              </div>
            </div>

            {cleanCredits && (
              <span className="shrink-0 px-1 text-[16px] font-extrabold text-(--mtrl-sys-color-on-surface-variant)">
                {cleanCredits}
              </span>
            )}

            <div className="shrink-0">
              <MtrlIconButton
                icon="close"
                size="xs"
                variant="standard"
                ariaLabel="Close course details"
                onClick={handleRequestClose}
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-3.5 pb-3.5 pt-1 flex flex-col gap-2.5">
            {showStatsSection && (
              <div className="px-2 py-2 flex flex-col gap-1">
                <div
                  className={`flex items-center ${
                    showStatMetrics
                      ? 'justify-between gap-4'
                      : 'justify-center gap-2 py-2'
                  }`}
                >
                  {showStatMetrics ? (
                    <div className="flex items-center gap-4">
                      {strengthText && (
                        <div className="flex flex-col items-center">
                          <span className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface)/80">
                            Strength
                          </span>
                          <span className="text-[14px] font-bold text-(--mtrl-sys-color-on-surface)">
                            {strengthText}
                          </span>
                        </div>
                      )}
                      {meanText && (
                        <div className="flex flex-col items-center">
                          <span className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface)/80">
                            Mean
                          </span>
                          <span className="text-[14px] font-bold text-(--mtrl-sys-color-on-surface)">
                            {meanText}
                          </span>
                        </div>
                      )}
                      {sdText && (
                        <div className="flex flex-col items-center">
                          <span className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface)/80">
                            SD
                          </span>
                          <span className="text-[14px] font-bold text-(--mtrl-sys-color-on-surface)">
                            {sdText}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <span className="text-[16px] font-medium text-(--mtrl-sys-color-on-surface-variant)">
                      Grade
                    </span>
                  )}

                  {normalized !== '-' && (
                    <span
                      className="text-[22px] font-extrabold leading-none"
                      style={{ color: gradeSpectrumTextVar(normalized) }}
                    >
                      {displayGrade}
                    </span>
                  )}
                </div>

                {showSpectrum && (
                  <SpectrumBar
                    gradesRange={course.gradesRange}
                    isAbsolute={isAbsolute}
                    userScore={scoredWeightage}
                    meanScore={Number.isFinite(meanVal) ? meanVal : 0}
                    isFinal={isFinal}
                  />
                )}
              </div>
            )}

            {isLoadingDetails && nonTotalAssessments.length === 0 ? (
              <div
                className="rounded-[14px] bg-(--mtrl-sys-color-surface-container-low) px-4 py-4 flex items-center justify-center gap-2.5 text-sm text-(--mtrl-sys-color-on-surface-variant)"
                role="status"
                aria-label="Loading course details"
              >
                <MtrlLoadingIndicator
                  size={24}
                  ariaLabel="Loading course details"
                />
                <span>Loading course details</span>
              </div>
            ) : nonTotalAssessments.length === 0 ? (
              <div className="rounded-[14px] bg-(--mtrl-sys-color-surface-container-low) px-4 py-4 text-center text-sm text-(--mtrl-sys-color-on-surface-variant)">
                No assessments recorded yet.
              </div>
            ) : (
              <div className="flex flex-col gap-[2px]">
                {nonTotalAssessments.map((asm, idx) => {
                  const total = nonTotalAssessments.length;
                  const shape =
                    total <= 1
                      ? 'rounded-[14px]'
                      : idx === 0
                        ? 'rounded-t-[14px] rounded-b-[4px]'
                        : idx === total - 1
                          ? 'rounded-t-[4px] rounded-b-[14px]'
                          : 'rounded-[4px]';
                  const isAbsent = Boolean(
                    asm.status && /absent/i.test(asm.status),
                  );
                  const effWeight = getEffectiveWeightageMark(asm);
                  const scoredStr =
                    effWeight !== null ? formatCleanNum(effWeight) : '-';
                  const maxStr =
                    formatCleanNum(asm.weightage) ||
                    formatCleanNum(asm.maxMark) ||
                    '-';

                  return (
                    <div
                      key={idx}
                      className={`${shape} flex items-center justify-between gap-3 px-4 py-3 bg-(--mtrl-sys-color-surface-container-low)`}
                    >
                      <div className="min-w-0 flex-1 flex flex-col gap-1">
                        <span className="text-[14px] font-semibold leading-snug text-(--mtrl-sys-color-on-surface)">
                          {asm.title}
                        </span>
                        {isAbsent && <Badge tone="error">Absent</Badge>}
                      </div>

                      <div className="shrink-0 flex items-baseline">
                        <span
                          className={`text-[16px] font-extrabold leading-none ${
                            isAbsent
                              ? 'text-(--mtrl-sys-color-error)'
                              : 'text-(--mtrl-sys-color-on-surface)'
                          }`}
                        >
                          {scoredStr}
                        </span>
                        {maxStr !== '-' && (
                          <span className="ml-1 text-[12px] font-medium text-(--mtrl-sys-color-on-surface-variant) whitespace-nowrap">
                            / {maxStr}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {renderGradeSelect}

            {!isFinal && isLatestSem && (
              <WhatIfGradeCalculator
                network={network}
                courseCode={course.code}
                classId={course.courseId}
                selectedSem={selectedSem}
                isLatestSem={isLatestSem}
                onGradePredicted={onGradePredicted}
              />
            )}
          </div>

          {(nonTotalAssessments.length > 0 || scoredWeightage > 0) && (
            <div className="shrink-0 px-3.5 pb-3.5 pt-1">
              <div className="flex items-center justify-between rounded-[14px] bg-(--mtrl-sys-color-primary-container) px-4 py-3 text-(--mtrl-sys-color-on-primary-container)">
                <span className="text-[14px] font-bold">Total Marks</span>
                <div className="flex items-baseline">
                  <span className="text-[21px] font-extrabold leading-none">
                    {formatTotalNum(scoredWeightage, isFinal)}
                  </span>
                  {maxWeightage > 0 && (
                    <span className="ml-1 text-[13px] font-medium opacity-80 whitespace-nowrap">
                      / {formatTotalNum(maxWeightage, isFinal)}
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return portalTarget ? createPortal(dialogTree, portalTarget) : dialogTree;
};
