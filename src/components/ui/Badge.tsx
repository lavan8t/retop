import React from 'react';

export type BadgeTone =
  | 'on-card'
  | 'on-surface'
  | 'primary'
  | 'success'
  | 'warning'
  | 'error'
  | 'tertiary'
  | 'muted';

const TONE_CLASSES: Record<BadgeTone, string> = {
  // Exact look of the course-type pill in Grades history (sitting on elevated card surface).
  'on-card':
    'bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface-variant)',
  // Visible pill for badges sitting directly on the page background surface.
  'on-surface':
    'bg-(--mtrl-sys-color-surface-container-highest) text-(--mtrl-sys-color-on-surface-variant)',
  primary:
    'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)',
  success:
    'bg-(--mtrl-sys-color-success-container) text-(--mtrl-sys-color-on-success-container)',
  warning:
    'bg-(--mtrl-sys-color-warning-container) text-(--mtrl-sys-color-on-warning-container)',
  error:
    'bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container)',
  tertiary:
    'bg-(--mtrl-sys-color-tertiary-container) text-(--mtrl-sys-color-on-tertiary-container)',
  muted:
    'bg-(--mtrl-sys-color-surface)/60 text-(--mtrl-sys-color-on-surface-variant)/70',
};

/** Short pill label matching retop-app's formatCourseTypeAbbreviation (TH/LO/SS/ETL). */
export function formatCourseTypeAbbreviation(type?: string | null): string {
  const raw = (type || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  if (
    lower === 'th' ||
    lower === 'lo' ||
    lower === 'ss' ||
    lower === 'etl' ||
    lower === 'eth' ||
    lower === 'ela' ||
    lower === 'pjt' ||
    lower === 'pj'
  ) {
    return raw.toUpperCase();
  }
  if (lower.includes('embedded theory and lab')) return 'ETL';
  if (lower.includes('embedded theory')) return 'ETH';
  if (lower.includes('embedded lab')) return 'ELA';
  if (lower.includes('soft skill')) return 'SS';
  if (lower.includes('theory')) return 'TH';
  if (lower.includes('lab')) return 'LO';
  if (lower.includes('project')) return 'PJT';
  if (lower.includes('online')) return 'OC';
  return raw.slice(0, 4).toUpperCase();
}

export interface BadgeProps {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
  ariaLabel?: string;
}

/**
 * Shared compact pill badge matching the Grades history course-type badge
 * across the entire extension (`rounded-full px-1.5 py-[1px] text-[10px] font-bold`).
 */
export const Badge: React.FC<BadgeProps> = ({
  children,
  tone = 'on-card',
  className = '',
  ariaLabel,
}) => (
  <span
    aria-label={ariaLabel}
    className={`inline-flex items-center justify-center gap-1 rounded-full px-1.5 py-[1px] text-[10px] font-bold leading-tight whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`}
  >
    {children}
  </span>
);

/** Convenience wrapper that abbreviates VIT course types (e.g. "Theory Only" → "TH"). */
export const CourseTypeBadge: React.FC<{
  type?: string | null;
  tone?: BadgeTone;
  className?: string;
}> = ({ type, tone = 'on-card', className = '' }) => {
  const tag = formatCourseTypeAbbreviation(type);
  if (!tag) return null;
  return (
    <Badge tone={tone} className={className}>
      {tag}
    </Badge>
  );
};
