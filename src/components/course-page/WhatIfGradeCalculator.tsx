import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import { VTOPNetwork } from '../../utils/network';
import { CourseMarks } from '../../types/vtop';
import { parseStudentMarks } from '../../parsers/marks';
import { MtrlIcon } from '../mtrl';
import { Badge } from '../ui/Badge';

interface WhatIfGradeCalculatorProps {
  network: VTOPNetwork;
  courseCode: string;
  classId?: string;
  selectedSem: string;
  isLatestSem: boolean;
  onGradePredicted?: (grade: string | null) => void;
}

export const WhatIfGradeCalculator: React.FC<WhatIfGradeCalculatorProps> = ({
  network,
  courseCode,
  classId,
  selectedSem,
  isLatestSem,
  onGradePredicted,
}) => {
  const [marksData, setMarksData] = useState<CourseMarks[]>([]);
  const [loading, setLoading] = useState(true);
  const [hypotheticalFAT, setHypotheticalFAT] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const uid = useId();
  const fatInputId = `${uid}-fat`;
  const fatErrorId = `${uid}-fat-error`;

  useEffect(() => {
    if (!isLatestSem) {
      setLoading(false);
      return;
    }

    let isMounted = true;
    const fetchMarks = async () => {
      setLoading(true);
      setErrorMsg(null);
      try {
        const html = await network.getStudentMarks(selectedSem);
        if (!isMounted) return;
        const parsed =
          typeof html === 'string' ? parseStudentMarks(html) : html;
        setMarksData(Array.isArray(parsed) ? parsed : []);
      } catch (err) {
        console.error('Failed to fetch marks for calculator', err);
        if (isMounted) setErrorMsg('Failed to load Marks.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };
    fetchMarks();
    return () => {
      isMounted = false;
    };
  }, [network, selectedSem, isLatestSem]);

  const courseMarks = useMemo(() => {
    return marksData.find(
      (m) =>
        m.code.toLowerCase() === courseCode.toLowerCase() ||
        (classId && m.classNumber === classId),
    );
  }, [marksData, courseCode, classId]);

  const fatAssessment = courseMarks?.assessments.find((a) =>
    a.title.toLowerCase().includes('fat'),
  );

  const hasFatScore =
    fatAssessment &&
    fatAssessment.scoredPercentage !== '-' &&
    parseFloat(fatAssessment.scoredPercentage) > 0;

  let totalInternalScored = 0;
  let totalInternalWeightage = 0;

  if (courseMarks) {
    courseMarks.assessments.forEach((a) => {
      if (!a.title.toLowerCase().includes('fat')) {
        const s = parseFloat(a.scoredPercentage) || 0;
        const w = parseFloat(a.weightage) || 0;
        totalInternalScored += s;
        totalInternalWeightage += w;
      }
    });
  }

  const internalScoreStr = loading
    ? '...'
    : courseMarks
      ? totalInternalScored.toFixed(1)
      : '0.0';

  const fatInput = parseFloat(hypotheticalFAT) || 0;
  const fatInvalid =
    hypotheticalFAT !== '' &&
    (isNaN(fatInput) || fatInput < 0 || fatInput > 100);
  const fatScaled = (fatInput / 100) * 40;
  const totalScore = totalInternalScored + fatScaled;

  const isPassingFAT = fatInput >= 40;
  const isPassingTotal = totalScore >= 50;
  const isPass = isPassingFAT && isPassingTotal;

  let gradeStr = 'F';
  if (isPass) {
    if (totalScore >= 90) gradeStr = 'S';
    else if (totalScore >= 80) gradeStr = 'A';
    else if (totalScore >= 70) gradeStr = 'B';
    else if (totalScore >= 60) gradeStr = 'C';
    else if (totalScore >= 55) gradeStr = 'D';
    else if (totalScore >= 50) gradeStr = 'E';
  }

  const lastPredicted = useRef<string | null>(undefined as any);

  useEffect(() => {
    if (!isLatestSem || hasFatScore) return;

    if (onGradePredicted) {
      const nextGrade =
        hypotheticalFAT === '' || totalInternalWeightage < 60 ? null : gradeStr;
      if (lastPredicted.current !== nextGrade) {
        lastPredicted.current = nextGrade;
        onGradePredicted(nextGrade);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hypotheticalFAT,
    gradeStr,
    isLatestSem,
    hasFatScore,
    totalInternalWeightage,
  ]);

  if (!isLatestSem || hasFatScore) return null;

  return (
    <div className="mtrl-card mtrl-card--filled rounded-[20px] flex shrink-0 flex-col gap-5 mt-4">
      {loading ? (
        <div className="h-24 animate-pulse rounded-2xl bg-(--mtrl-sys-color-surface-container-highest)" />
      ) : errorMsg || (!courseMarks && marksData.length > 0) ? (
        <div className="flex items-start gap-3 rounded-2xl p-4 bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container)">
          <MtrlIcon name="error" className="text-[20px] shrink-0" />
          <p className="text-sm font-bold">
            {errorMsg || 'Marks not available for this course yet.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-5 p-5 lg:flex-row">
          <div className="flex flex-1 flex-col gap-4">
            <div className="rounded-2xl bg-(--mtrl-sys-color-surface-container-high) flex items-center justify-between p-4">
              <span className="text-sm font-bold uppercase text-(--mtrl-sys-color-on-surface-variant)">
                Current Internal Marks
              </span>
              <span className="text-xl font-black text-(--mtrl-sys-color-primary)">
                {internalScoreStr}{' '}
                <span className="text-sm text-(--mtrl-sys-color-on-surface-variant)">
                  / 60
                </span>
              </span>
            </div>

            {totalInternalWeightage >= 60 ? (
              <div className="rounded-2xl bg-(--mtrl-sys-color-surface-container-high) flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={fatInputId}
                    className="text-sm font-bold uppercase text-(--mtrl-sys-color-on-surface-variant)"
                  >
                    Hypothetical FAT Score{' '}
                    <span className="text-xs font-medium normal-case">
                      (Required)
                    </span>
                  </label>
                  <Badge>Out of 100</Badge>
                </div>
                <input
                  id={fatInputId}
                  type="number"
                  min="0"
                  max="100"
                  aria-invalid={fatInvalid}
                  aria-describedby={fatInvalid ? fatErrorId : undefined}
                  placeholder="Enter FAT Score (e.g. 75)"
                  className={`w-full rounded-xl border bg-(--mtrl-sys-color-surface) px-3.5 py-2.5 text-lg text-(--mtrl-sys-color-on-surface) outline-none transition-colors ${
                    fatInvalid
                      ? 'border-(--mtrl-sys-color-error)'
                      : 'border-(--mtrl-sys-color-outline) focus:border-(--mtrl-sys-color-primary)'
                  }`}
                  value={hypotheticalFAT}
                  onChange={(e) => setHypotheticalFAT(e.target.value)}
                />
                {fatInvalid && (
                  <p
                    id={fatErrorId}
                    role="alert"
                    className="text-xs font-medium text-(--mtrl-sys-color-error)"
                  >
                    Enter a score between 0 and 100.
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-(--mtrl-sys-color-outline-variant) p-4 text-center">
                <span className="text-sm font-bold uppercase tracking-widest text-(--mtrl-sys-color-on-surface-variant)">
                  Internals not finalized (Weightage: {totalInternalWeightage}
                  /60)
                </span>
              </div>
            )}
          </div>
          {totalInternalWeightage >= 60 && hypotheticalFAT !== '' && (
            <div
              className={`w-full shrink-0 lg:w-48 rounded-2xl p-4 flex flex-col justify-center gap-2 ${
                isPass
                  ? 'bg-(--att-safe-container) text-(--att-safe)'
                  : 'bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container)'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold uppercase">
                <span>FAT &gt;= 40</span>
                <MtrlIcon
                  name={isPassingFAT ? 'check_circle' : 'error'}
                  className="text-[16px]"
                />
              </div>
              <div className="flex items-center justify-between text-xs font-bold uppercase">
                <span>Total &gt;= 50</span>
                <MtrlIcon
                  name={isPassingTotal ? 'check_circle' : 'error'}
                  className="text-[16px]"
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
