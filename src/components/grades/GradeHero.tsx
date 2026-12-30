import React, { useEffect, useLayoutEffect, useRef } from 'react';

interface GradeHeroProps {
  value: string;
  label: string;
  /** Optional context line shown only when a chart point is selected or data is missing/predicted. */
  subLabel?: string;
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const OdometerDigit: React.FC<{
  char: string;
  isIncreasing: boolean;
}> = ({ char, isIncreasing }) => {
  const prevCharRef = useRef(char);
  const incomingRef = useRef<HTMLSpanElement>(null);
  const outgoingRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const prev = prevCharRef.current;
    if (prev === char) return;
    prevCharRef.current = char;

    if (prefersReducedMotion()) return;
    const inEl = incomingRef.current;
    const outEl = outgoingRef.current;
    const enterFrom = isIncreasing ? '68%' : '-68%';
    const exitTo = isIncreasing ? '-68%' : '68%';

    if (outEl && typeof outEl.animate === 'function') {
      outEl.textContent = prev;
      outEl.style.opacity = '1';
      const anim = outEl.animate(
        [
          { transform: 'translateY(0%)', opacity: 1 },
          { transform: `translateY(${exitTo})`, opacity: 0 },
        ],
        {
          duration: 240,
          easing: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
          fill: 'forwards',
        },
      );
      anim.onfinish = () => {
        if (outgoingRef.current) outgoingRef.current.style.opacity = '0';
      };
    }

    if (inEl && typeof inEl.animate === 'function') {
      inEl.animate(
        [
          { transform: `translateY(${enterFrom})`, opacity: 0 },
          { transform: 'translateY(0%)', opacity: 1 },
        ],
        {
          duration: 300,
          easing: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
          fill: 'both',
        },
      );
    }
  }, [char, isIncreasing]);

  return (
    <span className="relative inline-grid place-items-center overflow-hidden px-[0.04em] -mx-[0.04em] py-[0.06em] -my-[0.06em]">
      <span
        ref={outgoingRef}
        aria-hidden="true"
        className="col-start-1 row-start-1 pointer-events-none select-none"
        style={{ opacity: 0 }}
      >
        {char}
      </span>
      <span ref={incomingRef} className="col-start-1 row-start-1">
        {char}
      </span>
    </span>
  );
};

/**
 * Centered hero CGPA figure matching retop-app's GradeHistoryHeroCard:
 * large expanded ultra-tight numeric display directly on the surface, with
 * per-digit rolling odometer transitions on value updates.
 */
export const GradeHero: React.FC<GradeHeroProps> = ({
  value,
  label,
  subLabel,
}) => {
  const numVal = parseFloat(value.replace('*', ''));
  const prevNumRef = useRef(Number.isFinite(numVal) ? numVal : 0);
  const isIncreasing =
    (Number.isFinite(numVal) ? numVal : 0) >= prevNumRef.current;

  useEffect(() => {
    if (Number.isFinite(numVal)) prevNumRef.current = numVal;
  }, [numVal]);

  return (
    <div className="flex flex-col items-center text-center pt-3 pb-1 gap-0.5">
      <span
        aria-label={value}
        className="inline-flex items-center justify-center text-[54px] sm:text-[62px] font-extrabold font-expanded text-(--mtrl-sys-color-primary) leading-none tracking-[-0.06em]"
        style={{
          fontVariationSettings: "'wdth' 151, 'wght' 900, 'ROND' 100",
        }}
      >
        {value.split('').map((char, idx) =>
          /\d/.test(char) ? (
            <OdometerDigit
              key={`d-${idx}`}
              char={char}
              isIncreasing={isIncreasing}
            />
          ) : (
            <span key={`c-${idx}`} aria-hidden="true">
              {char}
            </span>
          ),
        )}
      </span>
      <span className="mt-1 text-xs font-bold tracking-[0.04em] text-(--mtrl-sys-color-on-surface-variant)">
        {label}
      </span>
      {subLabel && (
        <span className="mt-0.5 text-[11px] text-(--mtrl-sys-color-on-surface-variant) opacity-75">
          {subLabel}
        </span>
      )}
    </div>
  );
};
