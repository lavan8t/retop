import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { MtrlActionButtonGroup, MtrlIconButton } from '../mtrl';
import type {
  AttendanceRecord,
  CalendarEvent,
  DetailedAttendanceCourse,
} from '../../types/vtop';
import { useCourseAttendanceForecast } from '../../hooks/useCourseAttendanceForecast';
import {
  attendanceTone,
  isLabCourse,
  TONE_LABEL,
  TONE_TEXT_CLASS,
} from './attendanceView';
import {
  applyTileOverrides,
  calculatorMissText,
  countClassesBeforeExam,
  formatAttendancePercent,
  formatRawPercent,
  resolveUpcomingExamMilestone,
  type TileOverrideStatus,
} from './tileOverrides';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const OdometerChar = ({
  char,
  isIncreasing,
}: {
  char: string;
  isIncreasing: boolean;
}) => {
  const prevRef = useRef(char);
  const inRef = useRef<HTMLSpanElement>(null);
  const outRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const prev = prevRef.current;
    if (prev === char) return;
    prevRef.current = char;
    if (prefersReducedMotion()) return;
    const enterFrom = isIncreasing ? '65%' : '-65%';
    const exitTo = isIncreasing ? '-65%' : '65%';

    if (outRef.current && typeof outRef.current.animate === 'function') {
      outRef.current.textContent = prev;
      outRef.current.style.opacity = '1';
      const anim = outRef.current.animate(
        [
          { transform: 'translateY(0%)', opacity: 1 },
          { transform: `translateY(${exitTo})`, opacity: 0 },
        ],
        {
          duration: 200,
          easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
          fill: 'forwards',
        },
      );
      anim.finished?.catch?.(() => {});
      anim.onfinish = () => {
        if (outRef.current) outRef.current.style.opacity = '0';
      };
    }
    if (inRef.current && typeof inRef.current.animate === 'function') {
      const anim = inRef.current.animate(
        [
          { transform: `translateY(${enterFrom})`, opacity: 0 },
          { transform: 'translateY(0%)', opacity: 1 },
        ],
        {
          duration: 260,
          easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
          fill: 'both',
        },
      );
      anim.finished?.catch?.(() => {});
    }
  }, [char, isIncreasing]);

  return (
    <span className="relative inline-grid place-items-center overflow-hidden px-[0.04em] -mx-[0.04em]">
      <span
        ref={outRef}
        aria-hidden="true"
        className="col-start-1 row-start-1 pointer-events-none select-none"
        style={{ opacity: 0 }}
      >
        {char}
      </span>
      <span ref={inRef} className="col-start-1 row-start-1">
        {char}
      </span>
    </span>
  );
};

const OdometerNumber = ({
  value,
  className = '',
}: {
  value: string;
  className?: string;
}) => {
  const num = parseFloat(value.replace(/[^\d.]/g, ''));
  const prevRef = useRef(Number.isFinite(num) ? num : 0);
  const isIncreasing = (Number.isFinite(num) ? num : 0) >= prevRef.current;

  useEffect(() => {
    if (Number.isFinite(num)) prevRef.current = num;
  }, [num]);

  return (
    <span className={`inline-flex items-baseline justify-center ${className}`}>
      {value.split('').map((ch, idx) =>
        /\d/.test(ch) ? (
          <OdometerChar
            key={`d-${idx}`}
            char={ch}
            isIncreasing={isIncreasing}
          />
        ) : (
          <span key={`c-${idx}`} aria-hidden="true">
            {ch}
          </span>
        ),
      )}
    </span>
  );
};

const Stepper = ({
  label,
  actionLabel,
  labelClass,
  value,
  max,
  tintVars,
  onChange,
}: {
  label: string;
  actionLabel: string;
  labelClass: string;
  value: number;
  max: number;
  tintVars: React.CSSProperties;
  onChange: (next: number) => void;
}) => (
  <div className="flex flex-col items-center gap-2">
    <span className={`text-xs font-bold ${labelClass}`}>{label}</span>
    <span
      className="text-[28px] font-extrabold leading-none text-(--mtrl-sys-color-on-surface)"
      aria-live="polite"
      aria-label={`${label}: ${value} classes`}
    >
      <OdometerNumber value={String(value)} />
    </span>
    <div style={tintVars}>
      <MtrlActionButtonGroup
        ariaLabel={`${actionLabel} classes`}
        size="s"
        variant="tonal"
        items={[
          {
            id: 'dec',
            icon: 'remove',
            ariaLabel: `Decrease ${actionLabel}`,
            disabled: value === 0,
          },
          {
            id: 'inc',
            icon: 'add',
            ariaLabel: `Increase ${actionLabel}`,
            disabled: value >= max,
          },
        ]}
        onAction={(id) =>
          onChange(
            id === 'dec' ? Math.max(0, value - 1) : Math.min(max, value + 1),
          )
        }
      />
    </div>
  </div>
);

/**
 * Attendance calculator matching retop-app's AttendanceCalculator.kt:
 * - No card background (sits directly on surface)
 * - No background behind %
 * - Rolling odometer digits for Attend, Miss, and %
 * - Connected tonal button groups tinted safe/danger for Attend/Miss
 * - Exact calculatorMissText sentence (semester + upcoming exam milestone)
 * - Live tile override integration + Reset clears steppers and overrides
 */
export const WhatIfCalculator = ({
  course,
  isNinePointer,
  upcomingRecords = [],
  recordsByEntryId,
  tileOverrides,
  calendarEvents = [],
  examGroups = [],
  onResetTileOverrides,
}: {
  course: DetailedAttendanceCourse;
  isNinePointer: boolean;
  upcomingRecords?: readonly AttendanceRecord[];
  recordsByEntryId?: ReadonlyMap<string, AttendanceRecord>;
  tileOverrides?: Readonly<Record<string, TileOverrideStatus>>;
  calendarEvents?: readonly CalendarEvent[];
  examGroups?: readonly any[];
  onResetTileOverrides?: () => void;
}) => {
  const forecast = useCourseAttendanceForecast(course.courseCode);
  const [attendCount, setAttendCount] = useState(0);
  const [bunkCount, setBunkCount] = useState(0);

  useEffect(() => {
    setAttendCount(0);
    setBunkCount(0);
  }, [course.courseId, course.classType]);

  const lab = isLabCourse(course);
  const weight = lab ? 2 : 1;

  const overrideStats = useMemo(() => {
    if (!recordsByEntryId || !tileOverrides) {
      const baseAtt = course.attended || 0;
      const baseTot = course.total || 0;
      const raw = baseTot > 0 ? Math.min(100, (baseAtt / baseTot) * 100) : 0;
      return {
        attended: baseAtt,
        total: baseTot,
        rawPercent: raw,
        rawPercentLabel: baseTot <= 0 ? 'N/A' : formatRawPercent(raw),
        portalDisplayPercent: baseTot > 0 ? formatAttendancePercent(raw) : 0,
        overrideCount: 0,
      };
    }
    return applyTileOverrides({
      baseAttended: course.attended || 0,
      baseTotal: course.total || 0,
      recordsByEntryId,
      overrides: tileOverrides,
      weight,
    });
  }, [course.attended, course.total, recordsByEntryId, tileOverrides, weight]);

  const remainingUpcoming =
    upcomingRecords.length > 0
      ? upcomingRecords.length
      : (forecast?.futureScheduledClasses ?? 0);

  const milestone = useMemo(
    () =>
      resolveUpcomingExamMilestone({
        courseCode: course.courseCode,
        isLab: lab,
        examGroups,
        calendarEvents,
      }),
    [course.courseCode, lab, examGroups, calendarEvents],
  );

  const remainingBeforeExam = useMemo(
    () => countClassesBeforeExam(upcomingRecords, milestone),
    [upcomingRecords, milestone],
  );

  const projectedAttended = overrideStats.attended + attendCount * weight;
  const projectedConducted =
    overrideStats.total + (attendCount + bunkCount) * weight;
  const hasTileOverrides = overrideStats.overrideCount > 0;
  const hasChanged = attendCount > 0 || bunkCount > 0 || hasTileOverrides;

  const rawProjectedPct =
    projectedConducted > 0
      ? Math.min(100, (projectedAttended / projectedConducted) * 100)
      : 0;
  const invalid =
    projectedConducted > 0 && projectedAttended > projectedConducted;
  const displayPct =
    projectedConducted <= 0 ? 0 : formatAttendancePercent(rawProjectedPct);
  const showCliffNote =
    projectedConducted > 0 &&
    rawProjectedPct >= 74.01 &&
    rawProjectedPct < 75.0;

  const noClasses = projectedConducted <= 0;
  const tone = noClasses
    ? 'na'
    : attendanceTone(displayPct, isNinePointer, projectedConducted);
  const unitLabel = lab ? 'labs' : 'classes';

  const curRemaining = Math.max(0, remainingUpcoming - attendCount - bunkCount);
  const curExamRemaining = Math.max(
    0,
    remainingBeforeExam - attendCount - bunkCount,
  );
  const missSentence = calculatorMissText({
    attended: projectedAttended,
    conducted: projectedConducted,
    remainingUpcoming,
    curRemaining,
    weight,
    targetName:
      upcomingRecords.length > 0 ? milestone?.name : forecast?.examName,
    examRemainingUpcoming: remainingBeforeExam,
    curExamRemaining,
  });

  const maxAttend = Math.max(0, remainingUpcoming - bunkCount);
  const maxBunk = Math.max(0, remainingUpcoming - attendCount);

  const reset = () => {
    setAttendCount(0);
    setBunkCount(0);
    onResetTileOverrides?.();
  };

  const attendTint = {
    '--mtrl-sys-color-secondary-container': 'var(--att-present-tile)',
    '--mtrl-sys-color-on-secondary-container': 'var(--att-on-present-tile)',
  } as React.CSSProperties;
  const missTint = {
    '--mtrl-sys-color-secondary-container': 'var(--att-absent-tile)',
    '--mtrl-sys-color-on-secondary-container': 'var(--att-on-absent-tile)',
  } as React.CSSProperties;

  return (
    <section
      className="flex flex-col gap-4 bg-transparent py-2"
      aria-label="What-if attendance calculator"
    >
      {noClasses ? (
        <div className="flex flex-col items-center gap-3">
          <div className="grid grid-cols-[36px_minmax(0,1fr)_36px] items-center gap-2 w-full max-w-xl min-h-[40px]">
            <span aria-hidden="true" className="w-9 h-9" />
            <p
              role="status"
              className="text-sm font-semibold text-(--mtrl-sys-color-on-surface-variant) text-center"
            >
              No {unitLabel} conducted yet
            </p>
            <div
              className="w-9 h-9 flex items-center justify-center transition-opacity duration-150"
              style={{
                opacity: hasChanged ? 1 : 0,
                pointerEvents: hasChanged ? 'auto' : 'none',
              }}
              aria-hidden={!hasChanged}
            >
              <MtrlIconButton
                icon="restart_alt"
                variant="tonal"
                size="s"
                ariaLabel="Reset"
                tooltip="Reset"
                disabled={!hasChanged}
                onClick={reset}
              />
            </div>
          </div>
          {remainingUpcoming > 0 && (
            <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
              <Stepper
                label="Attend"
                actionLabel="Attend"
                labelClass="text-(--att-safe)"
                value={attendCount}
                max={maxAttend}
                tintVars={attendTint}
                onChange={setAttendCount}
              />
              <Stepper
                label="Miss"
                actionLabel="Miss"
                labelClass="text-(--att-danger)"
                value={bunkCount}
                max={maxBunk}
                tintVars={missTint}
                onChange={setBunkCount}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 sm:gap-8 w-full max-w-xl">
            <Stepper
              label="Attend"
              actionLabel="Attend"
              labelClass="text-(--att-safe)"
              value={attendCount}
              max={maxAttend}
              tintVars={attendTint}
              onChange={setAttendCount}
            />
            <div className="flex flex-col items-center justify-center shrink-0 px-2">
              <span
                className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant) mb-0.5"
                aria-live="polite"
              >
                {projectedAttended}/{projectedConducted} {unitLabel}
              </span>
              <span
                className={`relative inline-flex items-baseline font-expanded font-extrabold text-[40px] sm:text-[46px] leading-none ${TONE_TEXT_CLASS[tone]}`}
                aria-label={`Projected attendance ${displayPct} percent${hasChanged ? ', modified' : ''}, ${TONE_LABEL[tone]}`}
              >
                {invalid ? (
                  '>100%'
                ) : (
                  <OdometerNumber value={`${displayPct}%`} />
                )}
                <span
                  aria-hidden="true"
                  className="absolute left-full top-0 ml-0.5 text-[0.5em] leading-none font-bold transition-opacity duration-150 select-none"
                  style={{ opacity: hasChanged ? 1 : 0 }}
                >
                  *
                </span>
              </span>
              {showCliffNote && (
                <span className="mt-1 text-[11px] font-medium text-(--mtrl-sys-color-error) text-center leading-tight max-w-[140px]">
                  Raw {formatRawPercent(rawProjectedPct)} (portal rounds to 75%)
                </span>
              )}
            </div>
            <Stepper
              label="Miss"
              actionLabel="Miss"
              labelClass="text-(--att-danger)"
              value={bunkCount}
              max={maxBunk}
              tintVars={missTint}
              onChange={setBunkCount}
            />
          </div>
          <div className="grid grid-cols-[36px_minmax(0,1fr)_36px] items-center gap-2 w-full max-w-xl min-h-[44px]">
            <span aria-hidden="true" className="w-9 h-9" />
            <p className="text-[13px] font-semibold text-(--mtrl-sys-color-on-surface) text-center">
              {missSentence}
            </p>
            <div
              className="w-9 h-9 flex items-center justify-center transition-opacity duration-150"
              style={{
                opacity: hasChanged ? 1 : 0,
                pointerEvents: hasChanged ? 'auto' : 'none',
              }}
              aria-hidden={!hasChanged}
            >
              <MtrlIconButton
                icon="restart_alt"
                variant="tonal"
                size="s"
                ariaLabel="Reset"
                tooltip="Reset"
                disabled={!hasChanged}
                onClick={reset}
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
