import type { AttendanceRecord, CalendarEvent } from '../../types/vtop';
import { normalizeCourseCode } from '../../utils/courseCodeMatching';
import { parseVtopDate } from '../../utils/formatting';
import { parseRecordDate } from './attendanceView';

export type TileOverrideStatus = 'present' | 'absent' | 'od';
export type TileCategory = 'present' | 'absent' | 'other' | 'upcoming';

export const TILE_OVERRIDE_OPTIONS: ReadonlyArray<{
  value: TileOverrideStatus;
  label: string;
}> = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'od', label: 'OD' },
];

export interface TileOverrideStats {
  attended: number;
  total: number;
  rawPercent: number;
  rawPercentLabel: string;
  portalDisplayPercent: number;
  overrideCount: number;
}

export interface UpcomingExamMilestone {
  name: string;
  startMillis: number;
}

export const isRecordAbsent = (status: string): boolean =>
  (status || '').toLowerCase().includes('absent');

export const isRecordOnDuty = (status: string): boolean => {
  const lower = (status || '').trim().toLowerCase();
  return lower === 'od' || lower.includes('on duty') || lower.includes('duty');
};

export const isRecordExcused = (status: string): boolean => {
  const lower = (status || '').toLowerCase();
  return lower.includes('excused') || lower.includes('medical');
};

export const isRecordPresent = (status: string): boolean =>
  (status || '').toLowerCase().includes('present');

/** Stable entry key matching retop-app's AttendanceTileOverride.historyEntryIdFor(). */
export function historyEntryIdFor(
  record: AttendanceRecord,
  occurrence: number,
): string {
  return `${record.date}|${record.slot}|${record.dayTime}|${record.status}#${occurrence}`;
}

export function indexRecordsByHistoryId(
  orderedRecords: readonly AttendanceRecord[],
): Map<string, AttendanceRecord> {
  const seenCounts = new Map<string, number>();
  const indexed = new Map<string, AttendanceRecord>();
  for (const record of orderedRecords) {
    const baseKey = `${record.date}|${record.slot}|${record.dayTime}|${record.status}`;
    const occ = (seenCounts.get(baseKey) ?? 0) + 1;
    seenCounts.set(baseKey, occ);
    indexed.set(historyEntryIdFor(record, occ), record);
  }
  return indexed;
}

/** Rounds raw percentage with VIT's >= 74.01% cutoff treated as 75%. */
export function formatAttendancePercent(rawPercentage: number): number {
  if (!Number.isFinite(rawPercentage)) return 0;
  if (rawPercentage >= 74.01 && rawPercentage < 75.0) return 75;
  return Math.max(0, Math.min(100, Math.round(rawPercentage)));
}

/**
 * Formats raw attendance percentage honestly without ever letting a value strictly
 * below 75.0% round up to "75%" or "75.0%".
 */
export function formatRawPercent(rawPercent: number): string {
  const clamped = Math.max(0, Math.min(100, rawPercent));
  if (clamped > 74.0 && clamped < 75.0) {
    const tenths = Math.min(749, Math.floor(clamped * 10.0 + 1e-6));
    const whole = Math.floor(tenths / 10);
    const frac = tenths % 10;
    if (frac === 0) {
      const hundredths =
        Math.min(7499, Math.floor(clamped * 100.0 + 1e-6)) % 100;
      return hundredths === 0
        ? `${whole}%`
        : `${whole}.${String(hundredths).padStart(2, '0')}%`;
    }
    return `${whole}.${frac}%`;
  }
  const roundedTenths = Math.max(0, Math.min(1000, Math.round(clamped * 10.0)));
  const whole = Math.floor(roundedTenths / 10);
  const frac = roundedTenths % 10;
  return frac === 0 ? `${whole}%` : `${whole}.${frac}%`;
}

export function applyTileOverrides({
  baseAttended,
  baseTotal,
  recordsByEntryId,
  overrides,
  weight = 1,
}: {
  baseAttended: number;
  baseTotal: number;
  recordsByEntryId: ReadonlyMap<string, AttendanceRecord>;
  overrides: Readonly<Record<string, TileOverrideStatus>>;
  weight?: number;
}): TileOverrideStats {
  const safeWeight = Math.max(1, weight);
  let attendedDelta = 0;
  let totalDelta = 0;
  let appliedCount = 0;

  for (const [entryId, target] of Object.entries(overrides)) {
    const record = recordsByEntryId.get(entryId);
    if (!record) continue;

    let origAtt = 0;
    let origTot = 0;
    if (isRecordAbsent(record.status)) {
      origAtt = 0;
      origTot = safeWeight;
    } else if (
      isRecordPresent(record.status) ||
      isRecordOnDuty(record.status) ||
      isRecordExcused(record.status)
    ) {
      origAtt = safeWeight;
      origTot = safeWeight;
    }

    const newAtt = target === 'absent' ? 0 : safeWeight;
    const newTot = safeWeight;
    attendedDelta += newAtt - origAtt;
    totalDelta += newTot - origTot;
    appliedCount++;
  }

  const finalAttended = Math.max(0, baseAttended + attendedDelta);
  const finalTotal = Math.max(finalAttended, baseTotal + totalDelta);
  const rawPercent =
    finalTotal > 0 ? Math.min(100, (finalAttended / finalTotal) * 100) : 0;

  return {
    attended: finalAttended,
    total: finalTotal,
    rawPercent,
    rawPercentLabel: finalTotal <= 0 ? 'N/A' : formatRawPercent(rawPercent),
    portalDisplayPercent:
      finalTotal > 0 ? formatAttendancePercent(rawPercent) : 0,
    overrideCount: appliedCount,
  };
}

export function defaultOverrideStatusForRecord(
  record: AttendanceRecord,
): TileOverrideStatus | null {
  if (isRecordOnDuty(record.status)) return 'od';
  if (isRecordAbsent(record.status)) return 'absent';
  if (isRecordPresent(record.status)) return 'present';
  return null;
}

export function shouldClearOverride(
  record: AttendanceRecord,
  target: TileOverrideStatus,
): boolean {
  switch (target) {
    case 'present':
      return (
        isRecordPresent(record.status) &&
        !isRecordOnDuty(record.status) &&
        !isRecordAbsent(record.status)
      );
    case 'absent':
      return isRecordAbsent(record.status);
    case 'od':
      return isRecordOnDuty(record.status);
  }
}

export function effectiveTileCategory(
  baseCategory: TileCategory,
  overrideStatus?: TileOverrideStatus | null,
): TileCategory {
  if (overrideStatus === 'present') return 'present';
  if (overrideStatus === 'absent') return 'absent';
  if (overrideStatus === 'od') return 'other';
  return baseCategory;
}

export function resolveEffectiveStatusLabel(
  baseStatusLabel: string,
  overrideStatus?: TileOverrideStatus | null,
): string {
  if (overrideStatus === 'present') return 'Present';
  if (overrideStatus === 'absent') return 'Absent';
  if (overrideStatus === 'od') return 'On Duty';
  return baseStatusLabel;
}

/**
 * Exact port of retop-app's Models.kt calculateSafeMiss():
 * how many of remainingUpcoming sessions (each worth weight — labs count double)
 * can be missed while holding target (75%).
 */
export function calculateSafeMiss({
  present,
  conducted,
  remainingUpcoming,
  weight = 1,
  target = 0.75,
}: {
  present: number;
  conducted: number;
  remainingUpcoming: number;
  weight?: number;
  target?: number;
}): number {
  const safeWeight = Math.max(1, weight);
  if (remainingUpcoming <= 0) {
    if (conducted <= 0) return 0;
    return Math.max(
      0,
      Math.floor((present - target * conducted) / (target * safeWeight)),
    );
  }
  const finalConducted = conducted + remainingUpcoming * safeWeight;
  const neededAttended = Math.ceil(target * finalConducted) - present;
  if (neededAttended <= 0) return remainingUpcoming;
  if (neededAttended > remainingUpcoming * safeWeight) return 0;
  const mustAttend = Math.ceil(neededAttended / safeWeight);
  return Math.max(
    0,
    Math.min(remainingUpcoming, remainingUpcoming - mustAttend),
  );
}

export function classesNeededToReach({
  attended,
  conducted,
  weight = 1,
  target = 0.75,
}: {
  attended: number;
  conducted: number;
  weight?: number;
  target?: number;
}): number {
  if (conducted <= 0) return 0;
  const hoursNeeded = Math.max(
    0,
    Math.ceil((target * conducted - attended) / (1 - target)),
  );
  const safeWeight = Math.max(1, weight);
  return Math.ceil(hoursNeeded / safeWeight);
}

const CALENDAR_EXAM_MILESTONE_REGEX =
  /\b(?:continuous\s+assessment\s+test|final\s+assessment(?:\s+test)?|lab\s*fat|cat\s*[-\u2013:]?\s*(?:i|ii|1|2)|cat[12]|fat)\b/i;

function normalizeExamMilestoneLabel(raw: string): string {
  const cleaned = (raw || '').trim();
  if (!cleaned) return '';
  if (/\blab\s*fat\b/i.test(cleaned)) return 'Lab FAT';
  if (
    /\b(?:cat\s*[-\u2013:]?\s*(?:ii|2)|continuous\s+assessment\s+test\s*[-\u2013:]?\s*(?:ii|2))\b/i.test(
      cleaned,
    )
  ) {
    return 'CAT 2';
  }
  if (
    /\b(?:cat\s*[-\u2013:]?\s*(?:i|1)|continuous\s+assessment\s+test\s*[-\u2013:]?\s*(?:i|1))\b/i.test(
      cleaned,
    )
  ) {
    return 'CAT 1';
  }
  if (/\b(?:final\s+assessment|fat)\b/i.test(cleaned)) return 'FAT';
  return cleaned;
}

const startOfLocalDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

export function resolveUpcomingExamMilestone({
  courseCode,
  isLab,
  examGroups,
  calendarEvents,
  now = new Date(),
}: {
  courseCode?: string;
  isLab?: boolean;
  examGroups?: ReadonlyArray<any>;
  calendarEvents?: ReadonlyArray<CalendarEvent>;
  now?: Date;
}): UpcomingExamMilestone | null {
  const tomorrowStartMs = startOfLocalDay(now) + 86_400_000;
  const targetCode = normalizeCourseCode(courseCode || '');
  const candidates: UpcomingExamMilestone[] = [];

  if (Array.isArray(examGroups)) {
    for (const group of examGroups) {
      const groupTitle = String(group?.examType || group?.title || '');
      const entries = Array.isArray(group?.entries) ? group.entries : [];
      for (const entry of entries) {
        const entryCode = normalizeCourseCode(
          String(entry?.courseCode || entry?.code || ''),
        );
        if (targetCode && entryCode && entryCode !== targetCode) continue;
        const rawDate = entry?.examDate || entry?.date || entry?.dateStr;
        const parsed = rawDate ? parseVtopDate(String(rawDate)) : null;
        if (!parsed) continue;
        const dayMs = startOfLocalDay(parsed);
        if (dayMs < tomorrowStartMs) continue;
        const label =
          normalizeExamMilestoneLabel(
            String(entry?.examTitle || entry?.examType || groupTitle),
          ) || 'Exam';
        candidates.push({ name: label, startMillis: dayMs });
      }
    }
  }

  if (Array.isArray(calendarEvents)) {
    for (const ev of calendarEvents) {
      const combined = `${ev.info || ''} ${ev.subInfo || ''}`;
      const matchesExam =
        ev.isExam ||
        (!ev.isInstructional &&
          !ev.isHoliday &&
          CALENDAR_EXAM_MILESTONE_REGEX.test(combined));
      if (!matchesExam || !(ev.info || '').trim()) continue;
      const d =
        ev.dateObj instanceof Date
          ? ev.dateObj
          : parseVtopDate(String((ev as any).dateStr || ''));
      if (!d || isNaN(d.getTime())) continue;
      const dayMs = startOfLocalDay(d);
      if (dayMs < tomorrowStartMs) continue;
      const label =
        normalizeExamMilestoneLabel(ev.info) ||
        normalizeExamMilestoneLabel(ev.subInfo) ||
        'Exam';
      if (isLab === false && label.toLowerCase() === 'lab fat') continue;
      candidates.push({ name: label, startMillis: dayMs });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.startMillis - b.startMillis);
  return candidates[0];
}

export function countClassesBeforeExam(
  upcomingRecords: readonly AttendanceRecord[],
  milestone: UpcomingExamMilestone | null,
): number {
  if (!milestone || upcomingRecords.length === 0) return 0;
  let count = 0;
  for (const rec of upcomingRecords) {
    const parsed = parseRecordDate(rec.date);
    if (!parsed) continue;
    if (startOfLocalDay(parsed) < milestone.startMillis) {
      count++;
    }
  }
  return count;
}

/**
 * Exact port of retop-app's AttendanceCalculator.kt calculatorMissText().
 * Produces sentences like:
 * "You can miss 7 of the 34 remaining classes. Before CAT 1, attend 6 of the 8 classes to reach 75%."
 */
export function calculatorMissText({
  attended,
  conducted,
  remainingUpcoming,
  curRemaining,
  weight,
  targetName,
  examRemainingUpcoming = 0,
  curExamRemaining = examRemainingUpcoming,
}: {
  attended: number;
  conducted: number;
  remainingUpcoming: number;
  curRemaining: number;
  weight: number;
  targetName?: string | null;
  examRemainingUpcoming?: number;
  curExamRemaining?: number;
}): string {
  const isLabUnit = weight >= 2;
  const unitSingular = isLabUnit ? 'lab' : 'class';
  const unitPlural = isLabUnit ? 'labs' : 'classes';
  const unitWord = (count: number) => (count === 1 ? unitSingular : unitPlural);

  if (conducted <= 0) return `No ${unitPlural} conducted yet.`;
  if (remainingUpcoming === 0) {
    return `No upcoming ${unitPlural} left in the semester.`;
  }

  const trimmedTarget = (targetName || '').trim();
  const cleanTarget =
    trimmedTarget &&
    trimmedTarget.toLowerCase() !== 'end sem' &&
    trimmedTarget.toLowerCase() !== 'end of semester' &&
    trimmedTarget.toLowerCase() !== 'all'
      ? trimmedTarget
      : null;

  const mergeSameExam =
    remainingUpcoming > 0 &&
    cleanTarget !== null &&
    curExamRemaining === curRemaining;
  const inlineExamSuffix = mergeSameExam ? ` before ${cleanTarget}` : '';

  if (remainingUpcoming > 0) {
    const safeMiss = calculateSafeMiss({
      present: attended,
      conducted,
      remainingUpcoming: curRemaining,
      weight,
    });
    const needed = classesNeededToReach({ attended, conducted, weight });

    let semesterSentence: string;
    if (curRemaining <= 0) {
      semesterSentence = `No remaining ${unitPlural} left${inlineExamSuffix}.`;
    } else if (safeMiss >= curRemaining) {
      semesterSentence =
        curRemaining === 1
          ? `You can miss the 1 remaining ${unitSingular}${inlineExamSuffix}.`
          : `You can miss all ${curRemaining} remaining ${unitPlural}${inlineExamSuffix}.`;
    } else if (safeMiss > 0) {
      semesterSentence = `You can miss ${safeMiss} of the ${curRemaining} remaining ${unitWord(curRemaining)}${inlineExamSuffix}.`;
    } else if (needed === 0) {
      semesterSentence =
        curRemaining === 1
          ? `You cannot miss the 1 remaining ${unitSingular}${inlineExamSuffix}.`
          : `You cannot miss any of the ${curRemaining} remaining ${unitPlural}${inlineExamSuffix}.`;
    } else if (needed <= curRemaining) {
      semesterSentence = `Attend ${needed} of the ${curRemaining} remaining ${unitWord(curRemaining)}${inlineExamSuffix} to reach 75%.`;
    } else {
      semesterSentence = `Even attending all ${curRemaining} remaining ${unitWord(curRemaining)}${inlineExamSuffix} stays below 75%.`;
    }

    if (cleanTarget === null || mergeSameExam) {
      return semesterSentence;
    }

    const examSafeMiss = calculateSafeMiss({
      present: attended,
      conducted,
      remainingUpcoming: curExamRemaining,
      weight,
    });
    let examSentence: string;
    if (curExamRemaining <= 0) {
      examSentence = `No ${unitPlural} left before ${cleanTarget}.`;
    } else if (examSafeMiss >= curExamRemaining) {
      examSentence =
        curExamRemaining === 1
          ? `Before ${cleanTarget}, you can miss the 1 remaining ${unitSingular}.`
          : `Before ${cleanTarget}, you can miss all ${curExamRemaining} remaining ${unitPlural}.`;
    } else if (examSafeMiss > 0) {
      examSentence = `Before ${cleanTarget}, you can miss ${examSafeMiss} of the ${curExamRemaining} ${unitWord(curExamRemaining)}.`;
    } else if (needed === 0) {
      examSentence =
        curExamRemaining === 1
          ? `Before ${cleanTarget}, you cannot miss the 1 remaining ${unitSingular}.`
          : `Before ${cleanTarget}, you cannot miss any of the ${curExamRemaining} ${unitPlural}.`;
    } else if (needed <= curExamRemaining) {
      examSentence = `Before ${cleanTarget}, attend ${needed} of the ${curExamRemaining} ${unitWord(curExamRemaining)} to reach 75%.`;
    } else {
      examSentence = `Before ${cleanTarget}, attend all ${curExamRemaining} ${unitWord(curExamRemaining)} (still below 75%).`;
    }

    return `${semesterSentence} ${examSentence}`;
  }

  const safeMiss = calculateSafeMiss({
    present: attended,
    conducted,
    remainingUpcoming: curRemaining,
    weight,
  });
  if (safeMiss > 0) return `You can miss ${safeMiss} ${unitWord(safeMiss)}.`;
  const needed = classesNeededToReach({ attended, conducted, weight });
  return needed > 0
    ? `Attend the next ${needed} ${unitWord(needed)} to reach 75%.`
    : 'On track (75% margin).';
}
