import React from 'react';
import {
  gradeSpectrumTextVar,
  LETTER_GRADES,
  type LetterGrade,
} from './gradeLogic';

interface GradeBreakdownProps {
  counts: Partial<Record<LetterGrade, number>>;
}

/**
 * Inline grade breakdown matching retop-app's GradeBreakdown:
 * letter + count riding on the baseline, always visible directly on surface,
 * omitting zero entries, no cards or accordion.
 */
export const GradeBreakdown: React.FC<GradeBreakdownProps> = ({ counts }) => {
  const entries = LETTER_GRADES.map((letter) => ({
    letter,
    count: counts[letter] ?? 0,
  })).filter((item) => item.count >= 1);

  if (entries.length === 0) return null;

  return (
    <div
      aria-label="Grade Breakdown"
      className="flex flex-wrap items-baseline justify-center gap-x-4 gap-y-2 py-1"
    >
      {entries.map(({ letter, count }) => (
        <span
          key={letter}
          className="inline-flex min-w-[44px] items-baseline justify-center gap-[2px]"
        >
          <span
            className="text-[34px] sm:text-[36px] font-extrabold leading-none tracking-[0.02em]"
            style={{
              color: gradeSpectrumTextVar(letter),
              fontVariationSettings: "'wght' 900, 'ROND' 100",
            }}
          >
            {letter}
          </span>
          <span className="text-[22px] sm:text-[24px] font-bold leading-none text-(--mtrl-sys-color-on-surface-variant)">
            {count}
          </span>
        </span>
      ))}
    </div>
  );
};
