import React, { useState, useEffect, useMemo, useRef, useId } from 'react';
import { VTOPNetwork } from '../../utils/network';
import { CourseMarks } from '../../types/vtop';
import { parseStudentMarks } from '../../parsers/marks';
import {
  Error,
  CheckCircle,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import {
  M3eCard,
  M3eChip,
  M3eFormField,
  M3eList,
  M3eListItem,
} from '../attendance/m3eTags';

const CARD_STYLE = {
  '--m3e-card-padding': '0px',
  '--m3e-card-shape': '20px',
  '--m3e-filled-card-container-color': 'var(--md-sys-color-surface-container)',
} as React.CSSProperties;

const RESULT_CARD_STYLE = (passing: boolean) =>
  ({
    ...CARD_STYLE,
    '--m3e-filled-card-container-color': passing
      ? 'var(--md-sys-color-success-container)'
      : 'var(--md-sys-color-error-container)',
  }) as React.CSSProperties;

const CHIP_STYLE = {
  '--m3e-chip-container-height': '20px',
  '--m3e-chip-container-shape': '6px',
  '--m3e-chip-label-text-font-size': '10px',
  '--m3e-chip-label-text-font-weight': '700',
} as React.CSSProperties;

const FIELD_STYLE = {
  '--m3e-outlined-form-field-container-shape': '12px',
  '--m3e-form-field-container-color': 'var(--md-sys-color-surface-container)',
  '--m3e-form-field-outline-color': 'var(--md-sys-color-outline)',
  '--m3e-form-field-color': 'var(--md-sys-color-on-surface)',
  '--m3e-form-field-width': '100%',
} as React.CSSProperties;

const CHECK_LIST_STYLE = {
  '--m3e-list-item-padding-block': '0.25rem',
  '--m3e-list-item-padding-inline': '0px',
  '--m3e-list-item-between-space': '0.5rem',
  '--m3e-list-item-label-text-color': 'var(--md-sys-color-on-surface)',
  '--m3e-list-item-trailing-color': 'var(--md-sys-color-on-surface)',
} as React.CSSProperties;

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

  // Check if FAT is already published
  const fatAssessment = courseMarks?.assessments.find((a) =>
    a.title.toLowerCase().includes('fat'),
  );

  const hasFatScore =
    fatAssessment &&
    fatAssessment.scoredPercentage !== '-' &&
    parseFloat(fatAssessment.scoredPercentage) > 0;

  // Calculate Marks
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
  // FAT is usually scaled to 40% if max is 100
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
    <M3eCard
      variant="filled"
      style={CARD_STYLE}
      className="flex shrink-0 flex-col gap-5 mt-4 transition-all duration-300 animate-in fade-in slide-in-from-bottom-2"
    >
      {loading ? (
        <div
          slot="content"
          className="h-24 animate-pulse rounded-2xl bg-(--md-sys-color-surface-container-highest)"
        />
      ) : errorMsg || (!courseMarks && marksData.length > 0) ? (
        <div
          slot="content"
          className="flex items-start gap-3 rounded-2xl p-4 bg-(--md-sys-color-error-container) text-(--md-sys-color-on-error-container)"
        >
          <Error className="w-5 h-5 shrink-0" />
          <p className="text-sm font-bold">
            {errorMsg || 'Marks not available for this course yet.'}
          </p>
        </div>
      ) : (
        <div slot="content" className="flex flex-col gap-5 p-5 lg:flex-row">
          <div className="flex flex-1 flex-col gap-4">
            <M3eCard variant="filled" style={CARD_STYLE}>
              <div
                slot="content"
                className="flex items-center justify-between p-4"
              >
                <span className="text-sm font-bold uppercase text-(--md-sys-color-on-surface-variant)">
                  Current Internal Marks
                </span>
                <span className="font-mono text-xl font-black text-(--md-sys-color-primary)">
                  {internalScoreStr}{' '}
                  <span className="text-sm text-(--md-sys-color-on-surface-variant)">
                    / 60
                  </span>
                </span>
              </div>
            </M3eCard>

            {totalInternalWeightage >= 60 ? (
              <M3eCard variant="filled" style={CARD_STYLE}>
                <div slot="content" className="flex flex-col gap-3 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={fatInputId}
                      className="text-sm font-bold uppercase text-(--md-sys-color-on-surface-variant)"
                    >
                      Hypothetical FAT Score{' '}
                      <span className="text-xs font-medium normal-case">
                        (Required)
                      </span>
                    </label>
                    <M3eChip variant="elevated" style={CHIP_STYLE}>
                      Out of 100
                    </M3eChip>
                  </div>
                  <M3eFormField
                    style={
                      fatInvalid
                        ? {
                            ...FIELD_STYLE,
                            '--m3e-form-field-outline-color':
                              'var(--md-sys-color-error)',
                          }
                        : FIELD_STYLE
                    }
                  >
                    <input
                      id={fatInputId}
                      type="number"
                      min="0"
                      max="100"
                      aria-invalid={fatInvalid}
                      aria-describedby={fatInvalid ? fatErrorId : undefined}
                      placeholder="Enter FAT Score (e.g. 75)"
                      className="font-mono text-lg"
                      value={hypotheticalFAT}
                      onChange={(e) => setHypotheticalFAT(e.target.value)}
                    />
                  </M3eFormField>
                  {fatInvalid && (
                    <p
                      id={fatErrorId}
                      role="alert"
                      className="text-xs font-medium text-(--md-sys-color-error)"
                    >
                      Enter a score between 0 and 100.
                    </p>
                  )}
                </div>
              </M3eCard>
            ) : (
              <M3eCard
                variant="filled"
                style={{
                  ...CARD_STYLE,
                  border: '2px dashed var(--md-sys-color-outline-variant)',
                }}
              >
                <div slot="content" className="p-4 text-center">
                  <span className="text-sm font-bold uppercase tracking-widest text-(--md-sys-color-on-surface-variant)">
                    Internals not finalized (Weightage: {totalInternalWeightage}
                    /60)
                  </span>
                </div>
              </M3eCard>
            )}
          </div>
          {totalInternalWeightage >= 60 && hypotheticalFAT !== '' && (
            <M3eCard
              variant="filled"
              style={RESULT_CARD_STYLE(isPass)}
              className={`w-full shrink-0 lg:w-48 ${
                isPass
                  ? 'text-(--md-sys-color-on-success-container)'
                  : 'text-(--md-sys-color-on-error-container)'
              }`}
            >
              <M3eList style={CHECK_LIST_STYLE} className="p-4">
                <M3eListItem>
                  <span className="text-xs font-bold uppercase">
                    FAT &gt;= 40
                  </span>
                  <span slot="trailing">
                    {isPassingFAT ? (
                      <CheckCircle className="w-3 h-3" />
                    ) : (
                      <Error className="w-3 h-3" />
                    )}
                  </span>
                </M3eListItem>
                <M3eListItem>
                  <span className="text-xs font-bold uppercase">
                    Total &gt;= 50
                  </span>
                  <span slot="trailing">
                    {isPassingTotal ? (
                      <CheckCircle className="w-3 h-3" />
                    ) : (
                      <Error className="w-3 h-3" />
                    )}
                  </span>
                </M3eListItem>
              </M3eList>
            </M3eCard>
          )}
        </div>
      )}
    </M3eCard>
  );
};
