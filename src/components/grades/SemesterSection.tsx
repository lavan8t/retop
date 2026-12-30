import React from 'react';
import { MtrlIconButton } from '../mtrl';

interface SemesterSectionProps {
  number: number;
  term: string;
  cgpa: string | null;
  gpa: string | null;
  expanded: boolean;
  onToggle: () => void;
  onHeaderKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  buttonRef: (el: HTMLButtonElement | null) => void;
  headerId: string;
  panelId: string;
  hasPredictions?: boolean;
  onResetPredictions?: () => void;
  children: React.ReactNode;
}

/**
 * Borderless three-column semester header matching retop-app's GradeSemesterHeaderRow:
 * CGPA left · #n, TERM (+ optional Material tonal reset button) center · GPA right.
 */
export const SemesterSection: React.FC<SemesterSectionProps> = ({
  number,
  term,
  cgpa,
  gpa,
  expanded,
  onToggle,
  onHeaderKeyDown,
  buttonRef,
  headerId,
  panelId,
  hasPredictions,
  onResetPredictions,
  children,
}) => (
  <section className="flex flex-col gap-2">
    <div
      onClick={onToggle}
      className="group grid grid-cols-[74px_minmax(0,1fr)_74px] items-center gap-2 pt-3 pb-0.5 px-1 cursor-pointer"
    >
      <span className="flex flex-col items-start">
        <span className="text-[21px] font-extrabold leading-tight tracking-tight text-(--mtrl-sys-color-on-surface)">
          {cgpa ? `${cgpa}${hasPredictions ? '*' : ''}` : '—'}
        </span>
        <span className="text-[11px] font-semibold tracking-[0.04em] text-(--mtrl-sys-color-on-surface-variant)">
          CGPA
        </span>
      </span>

      <div className="min-w-0 flex items-center justify-center gap-1.5">
        <button
          ref={buttonRef}
          id={headerId}
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={(e) => {
            e.stopPropagation();
            onToggle();
          }}
          onKeyDown={onHeaderKeyDown}
          className="truncate bg-transparent border-0 p-0 text-[15px] font-bold text-(--mtrl-sys-color-on-surface) group-hover:text-(--mtrl-sys-color-primary) outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) transition-colors cursor-pointer"
        >
          #{number}, {term}
        </button>

        {hasPredictions && onResetPredictions && (
          <span
            onClick={(e) => e.stopPropagation()}
            className="inline-flex shrink-0"
            style={
              {
                '--mtrl-sys-color-secondary-container':
                  'var(--mtrl-sys-color-error-container)',
                '--mtrl-sys-color-on-secondary-container':
                  'var(--mtrl-sys-color-on-error-container)',
              } as React.CSSProperties
            }
          >
            <MtrlIconButton
              icon="restart_alt"
              size="xs"
              variant="tonal"
              ariaLabel={`Reset predictions for #${number}, ${term}`}
              title="Reset predictions"
              onClick={() => onResetPredictions()}
            />
          </span>
        )}
      </div>

      <span className="flex flex-col items-end pr-2">
        <span className="text-[21px] font-extrabold leading-tight tracking-tight text-(--mtrl-sys-color-on-surface)">
          {gpa ? `${gpa}${hasPredictions ? '*' : ''}` : '—'}
        </span>
        <span className="text-[11px] font-semibold tracking-[0.04em] text-(--mtrl-sys-color-on-surface-variant)">
          GPA
        </span>
      </span>
    </div>

    <div
      id={panelId}
      role="region"
      aria-labelledby={headerId}
      hidden={!expanded}
    >
      {children}
    </div>
  </section>
);
