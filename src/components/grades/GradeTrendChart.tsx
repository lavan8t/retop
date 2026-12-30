import React, { useState, useEffect, useMemo, useRef } from 'react';
import { VTOPNetwork } from '../../utils/network';
import { parseGrades } from '../../parsers/grades';
import { formatSemesterShorthand } from '../../utils/formatting';
import { useDataStore } from '../../store/dataStore';
import type { GradesData } from '../../types/vtop';

export interface GradeTrendPoint {
  semId: string;
  semLabel: string;
  semShort: string;
  gpa: number | null;
  cgpa: number | null;
  credits: number;
  totalCreditsEarned: number;
  courseCount: number;
  isLatest?: boolean;
  isPredicted?: boolean;
  needsCalculation?: boolean;
}

interface GradeTrendChartProps {
  network: VTOPNetwork;
  semesters: { id: string; label: string; isLatest?: boolean }[];
  selectedSem: string;
  onSelectSem: (semId: string) => void;
  predictedGpa?: string | null;
  predictedCgpa?: string | null;
  currentSemGpa?: string | null;
  isPredictedGpa?: boolean;
  /** Pre-fetched semester grades map from useGradesData to avoid duplicate fetches. */
  allSemesterGrades?: Record<string, GradesData>;
  /** Lifts the selected point so the hero can show its label/value. */
  onSelectPoint?: (point: GradeTrendPoint | null) => void;
}

const GRADE_POINTS: Record<string, number> = {
  S: 10,
  A: 9,
  B: 8,
  C: 7,
  D: 6,
  E: 5,
  F: 0,
};

function extractYearAndTerm(
  label: string,
  id: string,
): { startYear: number; termWeight: number; shorthand: string } {
  const clean = label || '';
  const match =
    clean.match(/(?:20)?(\d{2})[-/](?:20)?(\d{2})/) ||
    id.match(/20(\d{2})(\d{2})/);
  const startYear = match ? parseInt(match[1], 10) : 0;

  let termWeight = 1;
  if (/winter|win|ws/i.test(clean) || /win/i.test(id)) termWeight = 2;
  else if (/summer|sum|ss/i.test(clean) || /sum/i.test(id)) termWeight = 3;
  else if (/fall|fs/i.test(clean) || /fall/i.test(id)) termWeight = 1;
  else if (/tri/i.test(clean)) termWeight = 4;

  const shorthand = formatSemesterShorthand(label) || label;
  return { startYear, termWeight, shorthand };
}

/**
 * Minimalist dual-line chart matching retop-app's GradeHistoryHeroCard:
 * no title, no legend, no Y-axis ticks, 3 faded horizontal dashed guides,
 * 3.5px primary solid CGPA line with gradient fill, 2.5px tertiary dashed GPA
 * line, surface-ringed dots, glowing selection halo, and #1..#n X-axis ticks.
 */
export const GradeTrendChart: React.FC<GradeTrendChartProps> = ({
  network,
  semesters,
  selectedSem,
  onSelectSem,
  predictedGpa,
  predictedCgpa,
  allSemesterGrades,
  onSelectPoint,
}) => {
  const [loading, setLoading] = useState(true);
  const [rawHistoryPoints, setRawHistoryPoints] = useState<GradeTrendPoint[]>(
    [],
  );
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [animValues, setAnimValues] = useState<{
    cgpa: number[];
    gpa: number[];
  } | null>(null);
  const prevValuesRef = useRef<{ cgpa: number[]; gpa: number[] } | null>(null);
  const pointRefs = useRef<(SVGGElement | null)[]>([]);
  const cgpaPathRef = useRef<SVGPathElement>(null);
  const gpaPathRef = useRef<SVGPathElement>(null);

  const regNo =
    useDataStore((s) => s.user?.regNo) ||
    localStorage.getItem('retop_lastAuthId') ||
    '';
  const joinYear = useMemo(() => {
    const authId = network?.authorizedID || regNo;
    const match = authId.trim().match(/^(\d{2})/);
    return match ? parseInt(match[1], 10) : null;
  }, [network?.authorizedID, regNo]);

  useEffect(() => {
    let isCancelled = false;

    const fetchAllGrades = async () => {
      if (!semesters || semesters.length === 0) {
        setLoading(false);
        return;
      }

      setLoading(true);

      const candidateSems = semesters.filter((sem) => {
        if (!joinYear) return true;
        const { startYear } = extractYearAndTerm(sem.label, sem.id);
        return startYear >= joinYear;
      });

      const sortedSems = candidateSems.toSorted((a, b) => {
        const pA = extractYearAndTerm(a.label, a.id);
        const pB = extractYearAndTerm(b.label, b.id);
        if (pA.startYear !== pB.startYear) return pA.startYear - pB.startYear;
        return pA.termWeight - pB.termWeight;
      });

      const points: GradeTrendPoint[] = [];
      let cumGpaCredits = 0;
      let cumEarnedCredits = 0;
      let cumPoints = 0;

      try {
        const results = await Promise.all(
          sortedSems.map(async (sem) => {
            if (allSemesterGrades && allSemesterGrades[sem.id]) {
              return { sem, parsed: allSemesterGrades[sem.id] };
            }
            try {
              const html = await network.getStudentGrades(sem.id);
              const parsed =
                typeof html === 'string' ? parseGrades(html) : html;
              return { sem, parsed };
            } catch {
              return { sem, parsed: null };
            }
          }),
        );

        if (isCancelled) return;

        for (const { sem, parsed } of results) {
          if (!parsed || !parsed.courses || parsed.courses.length === 0)
            continue;

          let semEarnedCredits = 0;
          let semGpaCredits = 0;
          let semGradePoints = 0;
          let gradedCount = 0;

          parsed.courses.forEach((c) => {
            const creditVal = parseFloat(c.c || c.credits || '0');
            const g = (c.grade || '').trim().toUpperCase();

            if (g && g !== 'F' && g !== 'N' && g !== '-') {
              semEarnedCredits += creditVal;
            }
            if (c.notIncludedInGpa) return;
            if (GRADE_POINTS[g] !== undefined) {
              semGpaCredits += creditVal;
              semGradePoints += creditVal * GRADE_POINTS[g];
              gradedCount++;
            }
          });

          const semGpa = semGpaCredits > 0 ? semGradePoints / semGpaCredits : 0;
          if (gradedCount === 0 && semGpa === 0 && semEarnedCredits === 0)
            continue;

          cumGpaCredits += semGpaCredits;
          cumPoints += semGradePoints;
          cumEarnedCredits += semEarnedCredits;

          const cumCgpa =
            cumGpaCredits > 0 ? cumPoints / cumGpaCredits : semGpa;

          points.push({
            semId: sem.id,
            semLabel: sem.label,
            semShort: formatSemesterShorthand(sem.label) || sem.label,
            gpa: Number(semGpa.toFixed(2)),
            cgpa: Number(cumCgpa.toFixed(2)),
            credits: semEarnedCredits || semGpaCredits,
            totalCreditsEarned: cumEarnedCredits,
            courseCount: parsed.courses.length,
            isLatest: sem.id === semesters[0]?.id,
          });
        }

        setRawHistoryPoints(points);
      } catch (err) {
        console.error('Failed to generate grade trend data:', err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    fetchAllGrades();
    return () => {
      isCancelled = true;
    };
  }, [network, semesters, joinYear, allSemesterGrades]);

  const trendPoints: GradeTrendPoint[] = useMemo(() => {
    const latestSem = semesters && semesters.length > 0 ? semesters[0] : null;
    if (!latestSem) return rawHistoryPoints;

    const exists = rawHistoryPoints.some((p) => p.semId === latestSem.id);
    if (exists) return rawHistoryPoints;

    const lastPoint = rawHistoryPoints[rawHistoryPoints.length - 1];
    const prevCgpa = lastPoint ? lastPoint.cgpa : null;
    const prevCredits = lastPoint ? lastPoint.totalCreditsEarned : 0;

    const hasPrediction = Boolean(predictedGpa || predictedCgpa);
    const calculatedGpa = predictedGpa ? parseFloat(predictedGpa) : null;
    const calculatedCgpa = predictedCgpa ? parseFloat(predictedCgpa) : prevCgpa;

    return [
      ...rawHistoryPoints,
      {
        semId: latestSem.id,
        semLabel: latestSem.label,
        semShort: formatSemesterShorthand(latestSem.label) || latestSem.label,
        gpa: calculatedGpa,
        cgpa: calculatedCgpa,
        credits: 0,
        totalCreditsEarned: prevCredits,
        courseCount: 0,
        isLatest: true,
        isPredicted: hasPrediction,
        needsCalculation: !hasPrediction,
      },
    ];
  }, [rawHistoryPoints, semesters, predictedGpa, predictedCgpa]);

  // Smoothly morph chart point positions when predicted grades update.
  useEffect(() => {
    const targetCgpa = trendPoints.map((p) => p.cgpa ?? p.gpa ?? 0);
    const targetGpa = trendPoints.map((p) => p.gpa ?? p.cgpa ?? 0);
    const prev = prevValuesRef.current;

    if (
      !prev ||
      prev.cgpa.length !== targetCgpa.length ||
      prev.gpa.length !== targetGpa.length ||
      (typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
    ) {
      prevValuesRef.current = { cgpa: targetCgpa, gpa: targetGpa };
      setAnimValues(null);
      return;
    }

    const changed =
      targetCgpa.some((v, i) => Math.abs(v - prev.cgpa[i]) > 0.001) ||
      targetGpa.some((v, i) => Math.abs(v - prev.gpa[i]) > 0.001);
    if (!changed) return;

    const startTime = performance.now();
    const duration = 260;
    let rafId = 0;

    const tick = (now: number) => {
      const raw = Math.min(1, (now - startTime) / duration);
      // Fast-out slow-in expressive settle
      const eased = 1 - Math.pow(1 - raw, 3);
      setAnimValues({
        cgpa: targetCgpa.map(
          (v, i) => prev.cgpa[i] + (v - prev.cgpa[i]) * eased,
        ),
        gpa: targetGpa.map((v, i) => prev.gpa[i] + (v - prev.gpa[i]) * eased),
      });
      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        prevValuesRef.current = { cgpa: targetCgpa, gpa: targetGpa };
        setAnimValues(null);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [trendPoints]);

  const chartData = useMemo(() => {
    if (trendPoints.length === 0) return null;

    const padLeft = 24;
    const padRight = 24;
    const padTop = 30;
    const padBottom = 34;
    const width = 420;
    const height = 178;
    const plotWidth = width - padLeft - padRight;
    const plotHeight = height - padTop - padBottom;

    const cgpaSeries = trendPoints.map((p, i) =>
      animValues && animValues.cgpa.length === trendPoints.length
        ? animValues.cgpa[i]
        : p.cgpa,
    );
    const gpaSeries = trendPoints.map((p, i) =>
      animValues && animValues.gpa.length === trendPoints.length
        ? animValues.gpa[i]
        : p.gpa,
    );

    const vals: number[] = [];
    gpaSeries.forEach((v) => {
      if (v !== null && v > 0) vals.push(v);
    });
    cgpaSeries.forEach((v) => {
      if (v !== null && v > 0) vals.push(v);
    });
    if (vals.length === 0) return null;

    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const spread = Math.max(0, rawMax - rawMin);
    const vPad =
      spread < 0.25
        ? 0.1
        : spread < 0.6
          ? 0.16
          : spread < 1.2
            ? 0.22
            : spread * 0.16;
    const minVal = Math.max(0, rawMin - vPad);
    const maxVal = Math.min(10, rawMax + vPad);
    const range = Math.max(0.15, maxVal - minVal);

    const getX = (idx: number) =>
      trendPoints.length <= 1
        ? width / 2
        : padLeft + (idx / (trendPoints.length - 1)) * plotWidth;

    const getY = (val: number | null) => {
      const v = val !== null ? val : rawMin;
      const norm = Math.max(0, Math.min(1, (v - minVal) / range));
      return padTop + (1 - norm) * plotHeight;
    };

    const cgpaPoints = trendPoints.map((p, i) => ({
      x: getX(i),
      y: getY(cgpaSeries[i]),
      point: p,
    }));

    const gpaMap: Record<
      string,
      { x: number; y: number; point: GradeTrendPoint }
    > = {};
    const gpaPoints: { x: number; y: number; point: GradeTrendPoint }[] = [];
    trendPoints.forEach((p, i) => {
      if (p.gpa !== null && gpaSeries[i] !== null) {
        const pt = { x: getX(i), y: getY(gpaSeries[i]), point: p };
        gpaPoints.push(pt);
        gpaMap[p.semId] = pt;
      }
    });

    const linePath = (pts: { x: number; y: number }[]) =>
      pts.reduce(
        (acc, pt, i) => `${acc} ${i === 0 ? 'M' : 'L'} ${pt.x} ${pt.y}`,
        '',
      );

    const cgpaPath = linePath(cgpaPoints);
    const gpaPath = linePath(gpaPoints);
    const firstX = cgpaPoints[0].x;
    const lastX = cgpaPoints[cgpaPoints.length - 1].x;
    const bottomY = padTop + plotHeight;
    const cgpaAreaPath = `${cgpaPath} L ${lastX} ${bottomY} L ${firstX} ${bottomY} Z`;

    const guideYs = [1, 2, 3].map((step) => padTop + (plotHeight / 4) * step);

    return {
      width,
      height,
      padLeft,
      padRight,
      padTop,
      plotHeight,
      bottomY,
      guideYs,
      cgpaPoints,
      gpaPoints,
      gpaMap,
      cgpaPath,
      gpaPath,
      cgpaAreaPath,
    };
  }, [trendPoints, animValues]);

  // Progressive draw animation once on initial load (matches retop-app ~500ms, respects reduced motion).
  const hasDrawnRef = useRef(false);
  useEffect(() => {
    if (hasDrawnRef.current) return;
    const pathEl = cgpaPathRef.current;
    if (!pathEl || !chartData) return;
    hasDrawnRef.current = true;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof pathEl.getTotalLength !== 'function') return;

    const len = pathEl.getTotalLength();
    if (!len || typeof pathEl.animate !== 'function') return;
    pathEl.style.strokeDasharray = `${len}`;
    pathEl.style.strokeDashoffset = '0';
    const anim = pathEl.animate(
      [{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
      {
        duration: 500,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
      },
    );
    anim.onfinish = () => {
      pathEl.style.strokeDasharray = '';
      pathEl.style.strokeDashoffset = '';
    };

    const gpaEl = gpaPathRef.current;
    if (gpaEl && typeof gpaEl.animate === 'function') {
      gpaEl.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 420,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
      });
    }
  }, [chartData]);

  if (loading) {
    return (
      <div
        className="w-full py-2"
        role="status"
        aria-busy="true"
        aria-label="Loading grade trend"
      >
        <div className="h-[150px] bg-(--mtrl-sys-color-surface-container-high) rounded-2xl w-full animate-pulse" />
      </div>
    );
  }

  if (!chartData || trendPoints.length === 0) return null;

  const selectPoint = (idx: number) => {
    const point = trendPoints[idx];
    if (!point) return;
    if (selectedIdx === idx) {
      setSelectedIdx(null);
      onSelectPoint?.(null);
      return;
    }
    setSelectedIdx(idx);
    onSelectPoint?.(point);
  };

  const handlePointKeyDown = (
    e: React.KeyboardEvent<SVGGElement>,
    idx: number,
  ) => {
    let next = idx;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown')
      next = Math.min(trendPoints.length - 1, idx + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp')
      next = Math.max(0, idx - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = trendPoints.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      selectPoint(idx);
      return;
    } else return;
    e.preventDefault();
    pointRefs.current[next]?.focus();
    selectPoint(next);
  };

  return (
    <div className="w-full bg-transparent p-0 select-none">
      <svg
        viewBox={`0 0 ${chartData.width} ${chartData.height}`}
        className="w-full h-auto overflow-visible select-none"
        style={{ minHeight: '140px', maxHeight: '185px' }}
        role="group"
        aria-label="CGPA and semester GPA trend. Tap or use arrow keys to inspect a semester."
      >
        <defs>
          <linearGradient id="cgpaAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--mtrl-sys-color-primary)"
              stopOpacity="0.28"
            />
            <stop
              offset="55%"
              stopColor="var(--mtrl-sys-color-primary)"
              stopOpacity="0.08"
            />
            <stop
              offset="100%"
              stopColor="var(--mtrl-sys-color-primary)"
              stopOpacity="0"
            />
          </linearGradient>
          <linearGradient id="guideFadeGrad" x1="0" y1="0" x2="1" y2="0">
            <stop
              offset="0%"
              stopColor="var(--mtrl-sys-color-on-surface-variant)"
              stopOpacity="0"
            />
            <stop
              offset="15%"
              stopColor="var(--mtrl-sys-color-on-surface-variant)"
              stopOpacity="0.08"
            />
            <stop
              offset="85%"
              stopColor="var(--mtrl-sys-color-on-surface-variant)"
              stopOpacity="0.08"
            />
            <stop
              offset="100%"
              stopColor="var(--mtrl-sys-color-on-surface-variant)"
              stopOpacity="0"
            />
          </linearGradient>
        </defs>

        {/* Subtle faded horizontal dashed guides */}
        {chartData.guideYs.map((y, idx) => (
          <line
            key={idx}
            x1={chartData.padLeft}
            y1={y}
            x2={chartData.width - chartData.padRight}
            y2={y}
            stroke="url(#guideFadeGrad)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
        ))}

        {/* CGPA atmospheric gradient fill */}
        <path d={chartData.cgpaAreaPath} fill="url(#cgpaAreaGrad)" />

        {/* GPA line (dashed tertiary, 2.5px) */}
        <path
          ref={gpaPathRef}
          d={chartData.gpaPath}
          fill="none"
          stroke="var(--mtrl-sys-color-tertiary)"
          strokeWidth="2.5"
          strokeDasharray="6 4"
          strokeLinecap="round"
        />

        {/* CGPA line (solid primary, 3.5px) */}
        <path
          ref={cgpaPathRef}
          d={chartData.cgpaPath}
          fill="none"
          stroke="var(--mtrl-sys-color-primary)"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* GPA dots with surface ring */}
        {chartData.gpaPoints.map((pt, i) => {
          const isSel = selectedIdx === i || hoveredIdx === i;
          return (
            <circle
              key={`gpa-dot-${i}`}
              cx={pt.x}
              cy={pt.y}
              r={isSel ? 5 : 3.5}
              fill="var(--mtrl-sys-color-tertiary)"
              stroke="var(--mtrl-sys-color-background)"
              strokeWidth="1.5"
            />
          );
        })}

        {/* CGPA interactive points & X-axis labels (#1 .. #n) */}
        {chartData.cgpaPoints.map((pt, i) => {
          const isSelected = selectedIdx === i;
          const isHovered = hoveredIdx === i;
          const isActive = isSelected || isHovered;
          const gpaPt = chartData.gpaMap[pt.point.semId];
          const upperY = gpaPt ? Math.min(pt.y, gpaPt.y) : pt.y;
          const lowerY = gpaPt ? Math.max(pt.y, gpaPt.y) : pt.y;
          const preferAbove = !gpaPt || gpaPt.y <= pt.y;
          const labelY = preferAbove
            ? upperY - 12 >= 12
              ? upperY - 12
              : Math.min(chartData.bottomY + 2, lowerY + 18)
            : lowerY + 18 <= chartData.bottomY + 2
              ? lowerY + 18
              : Math.max(12, upperY - 12);
          const colWidth =
            chartData.cgpaPoints.length > 1
              ? (chartData.width - chartData.padLeft - chartData.padRight) /
                (chartData.cgpaPoints.length - 1)
              : 100;

          return (
            <g
              key={`cgpa-pt-${i}`}
              ref={(el) => {
                pointRefs.current[i] = el;
              }}
              tabIndex={0}
              role="button"
              aria-label={`#${i + 1}, ${pt.point.semLabel}: CGPA ${pt.point.cgpa?.toFixed(2) ?? 'not available'}${pt.point.gpa !== null ? `, GPA ${pt.point.gpa.toFixed(2)}` : ''}${pt.point.semId === selectedSem ? ', selected' : ''}`}
              className="cursor-pointer outline-none"
              onFocus={() => setHoveredIdx(i)}
              onBlur={() => setHoveredIdx(null)}
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => selectPoint(i)}
              onKeyDown={(e) => handlePointKeyDown(e, i)}
            >
              <rect
                x={pt.x - colWidth / 2}
                y={0}
                width={colWidth}
                height={chartData.height}
                fill="transparent"
              />

              {isSelected && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={12}
                  fill="var(--mtrl-sys-color-primary)"
                  opacity={0.2}
                />
              )}

              <circle
                cx={pt.x}
                cy={pt.y}
                r={isActive ? 5.5 : 4}
                fill="var(--mtrl-sys-color-primary)"
                stroke="var(--mtrl-sys-color-background)"
                strokeWidth="2"
              />

              {pt.point.gpa !== null && (
                <text
                  x={pt.x}
                  y={labelY}
                  textAnchor="middle"
                  style={{
                    paintOrder: 'stroke',
                    stroke: 'var(--mtrl-sys-color-background)',
                    strokeWidth: 4,
                    strokeLinejoin: 'round',
                  }}
                  className={`pointer-events-none fill-(--mtrl-sys-color-tertiary) ${
                    isActive
                      ? 'text-[13.5px] font-extrabold'
                      : 'text-[11.5px] font-bold'
                  }`}
                >
                  {pt.point.gpa.toFixed(2)}
                </text>
              )}

              <text
                x={pt.x}
                y={chartData.bottomY + 24}
                textAnchor="middle"
                className={`text-[12px] ${
                  isSelected
                    ? 'fill-(--mtrl-sys-color-primary) font-bold'
                    : isHovered
                      ? 'fill-(--mtrl-sys-color-on-surface) font-semibold'
                      : 'fill-(--mtrl-sys-color-on-surface-variant) font-medium'
                }`}
              >
                #{i + 1}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
