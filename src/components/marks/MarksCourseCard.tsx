import type { AssessmentMark, CourseMarks } from '../../types/vtop';
import { calculateCourseMarksSummary } from '../../utils/marksSummary';
import { MtrlIcon } from '../mtrl';
import { Badge, CourseTypeBadge } from '../ui/Badge';

const parseNum = (value?: string): number | null => {
  if (!value) return null;
  const parsed = Number.parseFloat(value.replace(/%/g, '').trim());
  return Number.isFinite(parsed) ? parsed : null;
};

const AssessmentRow = ({
  assessment,
  isFirst,
  isLast,
}: {
  assessment: AssessmentMark;
  isFirst: boolean;
  isLast: boolean;
}) => {
  const isAbsent = /absent/i.test(assessment.status || '');
  const score = assessment.scoredMark || '-';
  const max = assessment.maxMark || '-';
  const maxNum = parseNum(assessment.maxMark);
  const weightNum = parseNum(assessment.weightage);
  const scoredNum = parseNum(assessment.scoredMark);
  const pctNum = parseNum(assessment.scoredPercentage);
  const weightRedundant =
    maxNum !== null &&
    weightNum !== null &&
    Math.abs(maxNum - weightNum) < 1e-4 &&
    (isAbsent ||
      (scoredNum !== null &&
        pctNum !== null &&
        Math.abs(scoredNum - pctNum) < 1e-4));
  const detail =
    weightRedundant || (!assessment.weightage && !assessment.scoredPercentage)
      ? ''
      : `${assessment.scoredPercentage || '-'} / ${assessment.weightage || '-'}`;

  return (
    <div
      aria-label={`${assessment.title}, ${isAbsent ? 'absent' : `${score} out of ${max}${detail ? `, ${detail}` : ''}`}`}
      className={`flex items-center justify-between gap-2 px-3.5 py-2 bg-(--mtrl-sys-color-surface-container) ${
        isFirst ? 'rounded-t-[14px]' : 'rounded-t-[4px]'
      } ${isLast ? 'rounded-b-[14px]' : 'rounded-b-[4px]'}`}
    >
      <span className="text-[13px] font-semibold text-(--mtrl-sys-color-on-surface) wrap-break-words min-w-0 leading-snug">
        {assessment.title}
      </span>
      {isAbsent ? (
        <Badge tone="error">Absent</Badge>
      ) : (
        <div className="shrink-0 pl-2 text-right">
          <div className="whitespace-nowrap leading-tight">
            <span className="text-sm font-bold text-(--mtrl-sys-color-on-surface)">
              {score}
            </span>
            <span className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface-variant)">
              {' '}
              / {max}
            </span>
          </div>
          {detail && (
            <div className="text-[10px] font-semibold text-(--mtrl-sys-color-on-surface-variant) whitespace-nowrap leading-tight mt-0.5">
              {detail}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const MarksCourseCard = ({
  course,
  isExpanded = false,
  isFirst = true,
  isLast = true,
  onToggle,
}: {
  course: CourseMarks;
  isExpanded?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
  onToggle?: () => void;
}) => {
  const validAssessments = (course.assessments || []).filter((asm) => {
    const title = (asm.title || '').trim();
    return (
      Boolean(title) &&
      !/^(mark title|sl\.?no\.?|title)$/i.test(title) &&
      !/^total/i.test(title)
    );
  });
  const summary = calculateCourseMarksSummary(course.assessments);
  const badgeText =
    summary.weightMax > 0
      ? `${summary.weightScoredText} / ${summary.weightMaxText}`
      : `${summary.rawScoredText} / ${summary.rawMaxText}`;

  const shapeClass = `${isFirst ? 'rounded-t-[18px]' : 'rounded-t-[4px]'} ${
    isLast ? 'rounded-b-[18px]' : 'rounded-b-[4px]'
  }`;

  return (
    <div
      className={`w-full text-left flex flex-col bg-(--mtrl-sys-color-surface-container-high) transition-colors ${shapeClass}`}
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={onToggle}
        className={`w-full text-left px-4 py-2.5 flex flex-col gap-1 bg-transparent border-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--mtrl-sys-color-primary) ${shapeClass}`}
      >
        <div className="w-full flex items-center justify-between gap-2.5">
          <span className="text-sm font-medium leading-[18px] text-(--mtrl-sys-color-on-surface) truncate min-w-0">
            {course.title}
          </span>
          {summary.hasMarks && (
            <span
              aria-label={`Marks ${badgeText}`}
              className="shrink-0 px-2 py-0.5 rounded-[8px] bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container) text-xs font-extrabold leading-tight whitespace-nowrap"
            >
              {badgeText}
            </span>
          )}
        </div>

        <div className="w-full flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface-variant) leading-none">
            {course.code}
          </span>
          <CourseTypeBadge type={course.type} />
          <span className="flex-1" />
          <MtrlIcon
            name="expand_more"
            className={`text-[18px] text-(--mtrl-sys-color-on-surface-variant) transition-transform duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
              isExpanded ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </div>
      </button>

      <div
        aria-hidden={!isExpanded}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
          isExpanded
            ? 'grid-rows-[1fr] opacity-100'
            : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <div className="px-3 pb-3 pt-0.5">
            {validAssessments.length === 0 ? (
              <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) py-2 px-1">
                No assessments recorded yet.
              </p>
            ) : (
              <div
                aria-label={`${course.title} assessments`}
                className="flex flex-col gap-[2px]"
              >
                {validAssessments.map((assessment, i) => (
                  <AssessmentRow
                    key={i}
                    assessment={assessment}
                    isFirst={i === 0}
                    isLast={i === validAssessments.length - 1}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
