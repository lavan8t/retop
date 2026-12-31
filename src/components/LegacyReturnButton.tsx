import React, { useRef } from 'react';

interface LegacyReturnButtonProps {
  mode?: 'to-retop' | 'to-vtop';
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

export const LegacyReturnButton: React.FC<LegacyReturnButtonProps> = ({
  mode = 'to-retop',
  onClick,
  onMouseEnter,
  onMouseLeave,
}) => {
  const lockedRef = useRef(false);
  const suppressHoverRef = useRef(false);

  const handleRelease = (e: React.SyntheticEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    if (
      typeof document !== 'undefined' &&
      document.activeElement instanceof HTMLElement
    ) {
      document.activeElement.blur();
    }
  };

  const isToVtop = mode === 'to-vtop';
  const label = isToVtop ? 'Switch to VTOP' : 'Return to retop';

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      data-corner-switch={mode}
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        handleRelease(e);
        if (lockedRef.current) return;
        lockedRef.current = true;
        // Switching modes leaves the cursor over this same corner button;
        // suppress hover-peek until the pointer deliberately leaves and re-enters.
        suppressHoverRef.current = true;
        onMouseLeave?.();
        onClick(e);
        window.setTimeout(() => {
          lockedRef.current = false;
        }, 300);
      }}
      onMouseEnter={() => {
        if (suppressHoverRef.current) return;
        onMouseEnter?.();
      }}
      onMouseLeave={(e) => {
        suppressHoverRef.current = false;
        handleRelease(e);
        onMouseLeave?.();
      }}
      className={`retop-corner-switch fixed right-0 w-[84px] h-[34px] rounded-tl-[100%] shadow-lg pointer-events-auto flex items-end justify-end cursor-pointer outline-none select-none border-0 ${
        isToVtop
          ? 'bottom-[72px] md:bottom-0 z-[9000] pr-3 pb-1.5 bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-primary-container) hover:text-(--mtrl-sys-color-on-primary-container)'
          : 'bottom-0 z-99999 pr-3.5 pb-1.5 bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container) hover:brightness-110'
      }`}
    >
      {isToVtop ? (
        <span className="font-['IDCardTimes',Times,serif]! text-[11px] font-bold leading-none uppercase tracking-wide">
          VTOP
        </span>
      ) : (
        <span className="flex items-end leading-none">
          <span className="font-expanded font-black italic lowercase text-[15px] text-(--mtrl-sys-color-on-primary-container)">
            re
          </span>
          <span className="mb-[2px] -ml-0.5 h-1.5 w-1.5 rounded-full bg-(--mtrl-sys-color-primary)" />
        </span>
      )}
    </button>
  );
};
