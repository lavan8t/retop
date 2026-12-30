import type { GradeHistoryCourse } from '../../types/vtop';
export { formatCourseTypeAbbreviation } from '../ui/Badge';

/** S → N, the order used by the Android grade-breakdown chips. */
export const LETTER_GRADES = ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'N'] as const;
export type LetterGrade = (typeof LETTER_GRADES)[number];

const PASS_GRADES = new Set(['S', 'A', 'B', 'C', 'D', 'E', 'P']);
const LETTER_GRADE_SET = new Set<string>(LETTER_GRADES);

export interface AggregatedGradeEntry {
  code?: string | null;
  credits?: string | null;
  grade?: string | null;
  notIncludedInGpa?: boolean;
}

export interface AggregatedGradeSummary {
  cgpa: string | null;
  creditsEarned: string;
  counts: Record<LetterGrade, number>;
  totalGradedCount: number;
}

/**
 * Compute true CGPA, earned credits, and letter-grade breakdown strictly from
 * the deduplicated subject grades present across all semesters (oldest → newest
 * so a later attempt replaces an earlier attempt for the same course code).
 */
export function summarizeAggregatedCourses(
  coursesOldestFirst: ReadonlyArray<AggregatedGradeEntry>,
): AggregatedGradeSummary {
  const latestByCode = new Map<
    string,
    { credit: number; grade: string; notIncludedInGpa: boolean }
  >();
  let anonIdx = 0;

  for (const course of coursesOldestFirst) {
    const rawCode = (course.code || '').trim().toUpperCase();
    const key = rawCode || `__row_${anonIdx++}`;
    const credit = parseFloat(course.credits || '0');
    latestByCode.set(key, {
      credit: Number.isFinite(credit) ? credit : 0,
      grade: normalizeGrade(course.grade),
      notIncludedInGpa: Boolean(course.notIncludedInGpa),
    });
  }

  const counts: Record<LetterGrade, number> = {
    S: 0,
    A: 0,
    B: 0,
    C: 0,
    D: 0,
    E: 0,
    F: 0,
    N: 0,
  };
  let gpaPoints = 0;
  let gpaCredits = 0;
  let earnedCredits = 0;
  let totalGradedCount = 0;

  for (const entry of latestByCode.values()) {
    if (LETTER_GRADE_SET.has(entry.grade)) {
      counts[entry.grade as LetterGrade] += 1;
      totalGradedCount += 1;
    }
    if (PASS_GRADES.has(entry.grade)) {
      earnedCredits += entry.credit;
    }
    if (!entry.notIncludedInGpa && GRADE_POINTS[entry.grade] !== undefined) {
      gpaPoints += entry.credit * GRADE_POINTS[entry.grade];
      gpaCredits += entry.credit;
    }
  }

  const formattedEarned =
    earnedCredits % 1 === 0
      ? String(earnedCredits)
      : earnedCredits.toFixed(1).replace(/\.0$/, '');

  return {
    cgpa: gpaCredits > 0 ? (gpaPoints / gpaCredits).toFixed(2) : null,
    creditsEarned: formattedEarned,
    counts,
    totalGradedCount,
  };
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

export function normalizeGrade(grade?: string | null): string {
  const g = (grade ?? '').trim().toUpperCase();
  return g === '' || g === '-' ? '-' : g;
}

/** Grade point on the 0–10 scale, or null when the grade is ungraded. */
export function gradePoints(grade?: string | null): number | null {
  const g = normalizeGrade(grade);
  return GRADE_POINTS[g] ?? null;
}

/**
 * Grade → M3E semantic colour role. Kept as var() strings so every theme
 * (light/dark/AMOLED/user accent) resolves it; never a literal colour.
 */
export function gradeColorVar(grade?: string | null): string {
  switch (normalizeGrade(grade)) {
    case 'S':
    case 'P':
      return 'var(--mtrl-sys-color-success)';
    case 'A':
      return 'var(--mtrl-sys-color-info)';
    case 'B':
      return 'var(--mtrl-sys-color-tertiary)';
    case 'C':
      return 'var(--mtrl-sys-color-primary)';
    case 'D':
    case 'E':
      return 'var(--mtrl-sys-color-warning)';
    case 'F':
    case 'N':
      return 'var(--mtrl-sys-color-error)';
    default:
      return 'var(--mtrl-sys-color-on-surface-variant)';
  }
}

/** Matching tonal container for a grade chip — also token-only. */
export function gradeContainerVar(grade?: string | null): string {
  switch (normalizeGrade(grade)) {
    case 'S':
    case 'P':
      return 'var(--mtrl-sys-color-success-container)';
    case 'D':
    case 'E':
      return 'var(--mtrl-sys-color-warning-container)';
    case 'F':
    case 'N':
      return 'var(--mtrl-sys-color-error-container)';
    default:
      return 'var(--mtrl-sys-color-surface-container-high)';
  }
}

/** High-contrast spectrum fill (white text on top) matching GradeSpectrumColors.kt. */
export function gradeSpectrumFillVar(grade?: string | null): string {
  switch (normalizeGrade(grade)) {
    case 'S':
    case 'P':
      return 'var(--grade-fill-s)';
    case 'A':
      return 'var(--grade-fill-a)';
    case 'B':
      return 'var(--grade-fill-b)';
    case 'C':
      return 'var(--grade-fill-c)';
    case 'D':
      return 'var(--grade-fill-d)';
    case 'E':
      return 'var(--grade-fill-e)';
    case 'F':
    case 'N':
      return 'var(--grade-fill-f)';
    default:
      return 'var(--grade-fill-other)';
  }
}

/** High-contrast display text hue adaptive to dark/AMOLED/light themes. */
export function gradeSpectrumTextVar(grade?: string | null): string {
  switch (normalizeGrade(grade)) {
    case 'S':
    case 'P':
      return 'var(--grade-text-s)';
    case 'A':
      return 'var(--grade-text-a)';
    case 'B':
      return 'var(--grade-text-b)';
    case 'C':
      return 'var(--grade-text-c)';
    case 'D':
      return 'var(--grade-text-d)';
    case 'E':
      return 'var(--grade-text-e)';
    case 'F':
    case 'N':
      return 'var(--grade-text-f)';
    default:
      return 'var(--grade-text-other)';
  }
}

/** Compact semester header tag matching retop-app's SemesterKey.shortTitle (e.g. WIN'27, FALL'27). */
export function formatCompactTerm(label?: string | null, id = ''): string {
  const clean = (label || '').trim();
  if (!clean && !id) return '';
  const lower = clean.toLowerCase();
  const idLower = id.toLowerCase();

  let startYear: number | null = null;
  const acadMatch = clean.match(/(?:20)?(\d{2})[-/](?:20)?(\d{2})/);
  if (acadMatch) {
    const y1 = parseInt(acadMatch[1], 10);
    const y2 = parseInt(acadMatch[2], 10);
    if (y2 === (y1 + 1) % 100) {
      startYear = y1 < 100 ? 2000 + y1 : y1;
    }
  }
  if (startYear === null) {
    const idAcadMatch = id.match(/20(\d{2})(\d{2})\d{2}/);
    if (idAcadMatch) {
      const y1 = parseInt(idAcadMatch[1], 10);
      const y2 = parseInt(idAcadMatch[2], 10);
      if (y2 === (y1 + 1) % 100) {
        startYear = 2000 + y1;
      }
    }
  }

  const isVitId = /^[a-z]{0,4}20\d{4}\d{2}$/.test(idLower);
  let term: 'FALL' | 'WINTER' | 'SUMMER' | 'TRI' = 'FALL';
  if (/winter|win|ws/i.test(clean) || (isVitId && /(?:05|02)$/.test(idLower))) {
    term = 'WINTER';
  } else if (
    /summer|sum|ss/i.test(clean) ||
    (isVitId && /(?:07|03)$/.test(idLower))
  ) {
    term = 'SUMMER';
  } else if (/tri/i.test(clean)) {
    term = 'TRI';
  } else if (/fall|fs/i.test(clean) || (isVitId && /01$/.test(idLower))) {
    term = 'FALL';
  } else if (/\b(feb|mar|apr|may|jun)\b/i.test(lower)) {
    term = 'WINTER';
  } else if (/\b(jul|aug)\b/i.test(lower)) {
    term = 'SUMMER';
  } else if (/\b(sep|oct|nov|dec|jan)\b/i.test(lower)) {
    term = 'FALL';
  }

  if (startYear === null) {
    const single = clean.match(/\b(20\d{2})\b/) || clean.match(/\b(\d{2})\b/);
    if (single) {
      const y = parseInt(single[1], 10);
      const fullYear = y < 100 ? 2000 + y : y;
      startYear = /\b(jan|feb|mar|apr|may|jun|jul|aug)\b/i.test(lower)
        ? fullYear - 1
        : fullYear;
    } else {
      return clean;
    }
  }

  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  const termShort =
    term === 'WINTER'
      ? 'WIN'
      : term === 'SUMMER'
        ? 'SUM'
        : term === 'TRI'
          ? 'TRI'
          : 'FALL';
  return `${termShort}'${endYearShort}`;
}

export const SPECTRUM_GRADE_ORDER = [
  'F',
  'E',
  'D',
  'C',
  'B',
  'A',
  'S',
] as const;

export const ABSOLUTE_DEFAULT_RANGE_MAP: Record<string, string> = {
  S: '>=90',
  A: '>=80 and <90',
  B: '>=70 and <80',
  C: '>=60 and <70',
  D: '>=55 and <60',
  E: '>=50 and <55',
  F: '<50',
};

export interface SpectrumSegment {
  grade: (typeof SPECTRUM_GRADE_ORDER)[number];
  start: number;
  end: number;
  weight: number;
  boundaryLabel: string | null;
}

export interface SpectrumScale {
  domainStart: number;
  domainEnd: number;
  segments: SpectrumSegment[];
  fractionOf: (score: number) => number;
}

export function formatCleanNum(
  raw?: string | number | null,
  decimals = 2,
): string {
  if (raw === undefined || raw === null) return '';
  const cleaned = String(raw).replace(/%/g, '').trim();
  if (!cleaned || cleaned === '-') return '';
  const n = parseFloat(cleaned);
  if (!Number.isFinite(n)) return cleaned;
  return n % 1 === 0
    ? String(Math.round(n))
    : n.toFixed(decimals).replace(/\.?0+$/, '');
}

export function cleanAssessmentTitle(raw: string): string {
  return raw
    .replace(/\[Course Type\s*:[^\]]+\]/gi, '')
    .replace(
      /\[(Embedded\s+Theory\s+and\s+Lab|Embedded\s+Theory|Embedded\s+Lab|Theory\s+Only|Lab\s+Only|Theory|Lab|Project|Soft\s*Skill|Soft\s*Skills|ETL|ETH|ELA|TH|LO|PJT|PJ|SS)\]\s*/gi,
      '',
    )
    .replace(/^\[\s*\]\s*/, '')
    .trim();
}

export function getEffectiveWeightageMark(asm: {
  status?: string;
  weightageMark?: string;
  scoredMark?: string;
  maxMark?: string;
  weightage?: string;
}): number | null {
  if (asm.status && /absent/i.test(asm.status)) return 0;
  const wm = parseFloat(
    String(asm.weightageMark || '')
      .replace(/%/g, '')
      .trim(),
  );
  if (Number.isFinite(wm)) return wm;
  const scored = parseFloat(String(asm.scoredMark || '').trim());
  const max = parseFloat(String(asm.maxMark || '').trim());
  const weight = parseFloat(
    String(asm.weightage || '')
      .replace(/%/g, '')
      .trim(),
  );
  if (
    !Number.isFinite(scored) ||
    !Number.isFinite(max) ||
    !Number.isFinite(weight) ||
    max <= 0
  ) {
    return null;
  }
  return (scored / max) * weight;
}

function parseLowerCutoff(raw?: string): number | null {
  if (!raw) return null;
  const norm = raw
    .replace(/#/g, '')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/\s+/g, ' ')
    .trim();
  const ge = norm.match(/>=?\s*(\d+(?:\.\d+)?)/);
  if (ge) return parseFloat(ge[1]);
  const dash = norm.match(/(\d+(?:\.\d+)?)\s*(?:-|to|–|—)\s*\d+/i);
  if (dash) return parseFloat(dash[1]);
  return null;
}

/** Proportional spectrum scale ported directly from GradeSpectrumMath.kt. */
export function buildSpectrumScale(
  gradesRange: Record<string, string> | undefined,
  isAbsolute: boolean,
  userScore: number,
  meanScore: number,
): SpectrumScale {
  const byGrade: Record<string, string> = {};
  if (gradesRange) {
    for (const [k, v] of Object.entries(gradesRange)) {
      byGrade[k.trim().toUpperCase()] = String(v);
    }
  }
  const defaultCutoffs: Record<string, number> = {
    E: 50,
    D: 55,
    C: 60,
    B: 70,
    A: 80,
    S: 90,
  };
  const cutoffs: Record<string, number> = {};
  for (const g of ['E', 'D', 'C', 'B', 'A', 'S']) {
    const parsed = parseLowerCutoff(byGrade[g]);
    if (parsed !== null && Number.isFinite(parsed)) cutoffs[g] = parsed;
  }
  if (Object.keys(cutoffs).length < 6 && isAbsolute) {
    for (const [g, v] of Object.entries(defaultCutoffs)) {
      if (cutoffs[g] === undefined) cutoffs[g] = v;
    }
  }
  if (Object.keys(cutoffs).length < 6) {
    const step = 100 / SPECTRUM_GRADE_ORDER.length;
    return {
      domainStart: 0,
      domainEnd: 100,
      segments: SPECTRUM_GRADE_ORDER.map((g, idx) => ({
        grade: g,
        start: idx * step,
        end: (idx + 1) * step,
        weight: 1,
        boundaryLabel:
          idx === 0
            ? null
            : (() => {
                const c = parseLowerCutoff(byGrade[g]);
                return c !== null ? formatCleanNum(c, 0) : null;
              })(),
      })),
      fractionOf: (s) => Math.max(0, Math.min(1, s / 100)),
    };
  }

  const eStart = cutoffs.E;
  const dStart = Math.max(cutoffs.D, eStart + 1);
  const cStart = Math.max(cutoffs.C, dStart + 1);
  const bStart = Math.max(cutoffs.B, cStart + 1);
  const aStart = Math.max(cutoffs.A, bStart + 1);
  const sStart = Math.max(cutoffs.S, aStart + 1);

  let domainStart = Math.min(
    Math.max(0, eStart - 8),
    Math.max(0, userScore - 3),
  );
  if (meanScore > 0)
    domainStart = Math.min(domainStart, Math.max(0, meanScore - 3));
  let domainEnd = Math.max(
    Math.min(100, sStart + 12),
    Math.min(100, userScore + 3),
  );
  if (meanScore > 0)
    domainEnd = Math.max(domainEnd, Math.min(100, meanScore + 3));

  const bounds = [
    domainStart,
    eStart,
    dStart,
    cStart,
    bStart,
    aStart,
    sStart,
    domainEnd,
  ];
  const segments: SpectrumSegment[] = SPECTRUM_GRADE_ORDER.map((g, idx) => ({
    grade: g,
    start: bounds[idx],
    end: bounds[idx + 1],
    weight: Math.max(1, bounds[idx + 1] - bounds[idx]),
    boundaryLabel: idx === 0 ? null : formatCleanNum(cutoffs[g], 0),
  }));

  const span = Math.max(1, domainEnd - domainStart);
  return {
    domainStart,
    domainEnd,
    segments,
    fractionOf: (score) =>
      Math.max(0, Math.min(1, (score - domainStart) / span)),
  };
}

/** Position of a 0–10 mark on the distribution spectrum, clamped to 0–1. */
export function distributionPosition(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value / 10));
}

/** Index of the closest point for a 0–1 horizontal ratio. */
export function nearestPointIndex(count: number, ratio: number): number {
  if (count <= 0) return -1;
  return Math.max(0, Math.min(count - 1, Math.round(ratio * (count - 1))));
}

export interface HistorySemesterGroup {
  key: string;
  term: string;
  number: number;
  courses: GradeHistoryCourse[];
  gpa: string | null;
  cgpa: string | null;
}

/**
 * Group grade-history courses by exam month (one semester each) and derive a
 * term gpa plus a running Cgpa from the same grade points used by prediction.
 */
export function groupHistoryIntoSemesters(
  courses: GradeHistoryCourse[],
): HistorySemesterGroup[] {
  const byTerm = new Map<string, GradeHistoryCourse[]>();
  for (const course of courses) {
    const key = course.examMonth?.trim() || 'Earlier';
    const list = byTerm.get(key);
    if (list) list.push(course);
    else byTerm.set(key, [course]);
  }

  let earnedPoints = 0;
  let earnedCredits = 0;

  return Array.from(byTerm.entries()).map(([key, list], idx) => {
    let points = 0;
    let credits = 0;
    for (const course of list) {
      const grade = normalizeGrade(course.grade);
      if (GRADE_POINTS[grade] === undefined) continue;
      const credit = parseFloat(course.credits || '0');
      if (!Number.isFinite(credit)) continue;
      points += credit * GRADE_POINTS[grade];
      credits += credit;
    }
    earnedPoints += points;
    earnedCredits += credits;

    return {
      key,
      term: key.replace(/-/g, ' '),
      number: idx + 1,
      courses: list,
      gpa: credits > 0 ? (points / credits).toFixed(2) : null,
      cgpa:
        earnedCredits > 0 ? (earnedPoints / earnedCredits).toFixed(2) : null,
    };
  });
}

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

const termOrderKey = (label: string, id = ''): number => {
  const clean = (label || '').trim();
  const monYear = clean.match(
    /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\s]*(20)?(\d{2})\b/i,
  );
  if (monYear) {
    const year = parseInt(monYear[3], 10);
    const month = MONTH_INDEX[monYear[1].slice(0, 3).toLowerCase()] ?? 0;
    return year * 100 + month;
  }
  const acadYear =
    clean.match(/(?:20)?(\d{2})[-/](?:20)?(\d{2})/) ||
    id.match(/20(\d{2})(\d{2})/);
  if (acadYear) {
    const startYear = parseInt(acadYear[1], 10);
    if (/winter|win|ws/i.test(clean + id)) return (startYear + 1) * 100 + 4;
    if (/summer|sum|ss/i.test(clean + id)) return (startYear + 1) * 100 + 7;
    return startYear * 100 + 11;
  }
  return 0;
};

/**
 * Aggregate completed/other semesters from both grade history and fetched
 * per-semester grades, sorted newest-first with running Cgpa.
 */
export function aggregateHistorySemesters({
  historyCourses,
  semesters,
  allSemesterGrades,
  selectedSemId,
  selectedCourseCodes,
  formatTerm,
}: {
  historyCourses: GradeHistoryCourse[];
  semesters: ReadonlyArray<{ id: string; label: string }>;
  allSemesterGrades: Record<string, { gpa: string; courses: any[] }>;
  selectedSemId: string;
  selectedCourseCodes: ReadonlySet<string>;
  formatTerm: (label: string) => string;
}): HistorySemesterGroup[] {
  const byKey = new Map<
    string,
    {
      term: string;
      sortKey: number;
      courses: GradeHistoryCourse[];
      officialGpa?: string;
    }
  >();
  const selectedSem = semesters.find((s) => s.id === selectedSemId);
  const selectedSortKey =
    selectedSem && selectedCourseCodes.size > 0
      ? termOrderKey(selectedSem.label, selectedSem.id)
      : 0;

  for (const course of historyCourses) {
    const rawKey = course.examMonth?.trim() || 'Earlier';
    const rawSort = termOrderKey(rawKey);
    const normCode = (course.code || '').trim().toUpperCase();
    // Skip rows already represented by the active semester section at the top.
    if (
      selectedSortKey > 0 &&
      rawSort > 0 &&
      Math.abs(rawSort - selectedSortKey) <= 1
    ) {
      continue;
    }
    const isUnpublished = normalizeGrade(course.grade) === '-';
    if (isUnpublished && normCode && selectedCourseCodes.has(normCode)) {
      continue;
    }
    const existing = byKey.get(rawKey);
    if (existing) {
      existing.courses.push(course);
    } else {
      byKey.set(rawKey, {
        term: rawKey.replace(/-/g, ' '),
        sortKey: rawSort,
        courses: [course],
      });
    }
  }

  for (const sem of semesters) {
    if (!sem.id || sem.id === selectedSemId) continue;
    const semGrades = allSemesterGrades[sem.id];
    if (
      !semGrades ||
      !Array.isArray(semGrades.courses) ||
      semGrades.courses.length === 0
    ) {
      continue;
    }
    const hasGraded = semGrades.courses.some(
      (c) => normalizeGrade(c.grade) !== '-',
    );
    if (!hasGraded) continue;

    const semSort = termOrderKey(sem.label, sem.id);
    // Merge into an existing history bucket with the same year-term if present.
    let targetKey: string | null = null;
    for (const [k, group] of byKey.entries()) {
      if (semSort > 0 && Math.abs(group.sortKey - semSort) <= 1) {
        targetKey = k;
        break;
      }
    }
    const key = targetKey ?? sem.id;
    let bucket = byKey.get(key);
    if (!bucket) {
      bucket = {
        term: formatTerm(sem.label) || sem.label || sem.id,
        sortKey: semSort,
        courses: [],
        officialGpa:
          semGrades.gpa && semGrades.gpa !== '0' && semGrades.gpa !== '0.0'
            ? semGrades.gpa
            : undefined,
      };
      byKey.set(key, bucket);
    } else if (
      !bucket.officialGpa &&
      semGrades.gpa &&
      semGrades.gpa !== '0' &&
      semGrades.gpa !== '0.0'
    ) {
      bucket.officialGpa = semGrades.gpa;
    }

    const existingCodes = new Set(
      bucket.courses.map((c) => (c.code || '').trim().toUpperCase()),
    );
    for (const gc of semGrades.courses) {
      const code = (gc.code || '').trim().toUpperCase();
      if (!code || existingCodes.has(code)) continue;
      bucket.courses.push({
        slNo: String(bucket.courses.length + 1),
        code: gc.code,
        title: gc.title,
        type: gc.type,
        credits: gc.c || gc.credits || '0',
        grade: gc.grade || '-',
        examMonth: key,
        resultDeclared: '',
        courseDistribution: gc.gradingType || '',
      });
      existingCodes.add(code);
    }
  }

  // Filter out buckets whose courses are entirely duplicates of selectedSem.
  const chronological = Array.from(byKey.entries())
    .filter(([, group]) => group.courses.length > 0)
    .sort((a, b) => a[1].sortKey - b[1].sortKey);

  let earnedPoints = 0;
  let earnedCredits = 0;
  const computed: HistorySemesterGroup[] = chronological.map(
    ([key, group], idx) => {
      let points = 0;
      let credits = 0;
      for (const course of group.courses) {
        const grade = normalizeGrade(course.grade);
        if (GRADE_POINTS[grade] === undefined) continue;
        const credit = parseFloat(course.credits || '0');
        if (!Number.isFinite(credit)) continue;
        points += credit * GRADE_POINTS[grade];
        credits += credit;
      }
      earnedPoints += points;
      earnedCredits += credits;

      return {
        key,
        term: group.term,
        number: idx + 1,
        courses: group.courses,
        gpa: credits > 0 ? (points / credits).toFixed(2) : null,
        cgpa:
          earnedCredits > 0 ? (earnedPoints / earnedCredits).toFixed(2) : null,
      };
    },
  );

  return computed.reverse();
}
