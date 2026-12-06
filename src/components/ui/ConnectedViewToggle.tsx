import React from 'react';
import { M3eButton, M3eButtonGroup } from '../attendance/m3eTags';

export interface ViewToggleOption<T extends string> {
  value: T;
  label: string;
  Icon: React.ComponentType<{
    className?: string;
    slot?: string;
    'aria-hidden'?: boolean;
  }>;
}

/** M3E toggles `selected` itself on click; keep the controlled value authoritative. */
const reassertSelection = (e: React.MouseEvent<HTMLElement>) => {
  const clicked = e.currentTarget;
  clicked
    .closest('m3e-button-group')
    ?.querySelectorAll<HTMLElement>('m3e-button')
    .forEach((button) => {
      const selected = button === clicked;
      // Attribute first: on an upgraded element the property reflects/removes it.
      button.setAttribute('selected', String(selected));
      (button as HTMLElement & { selected?: boolean }).selected = selected;
    });
};

/**
 * Connected M3E toggle group for single-choice page view modes.
 */
export function ConnectedViewToggle<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
}: {
  ariaLabel: string;
  options: readonly ViewToggleOption<T>[];
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <M3eButtonGroup variant="connected" size="medium" aria-label={ariaLabel}>
      {options.map(({ value: mode, label, Icon }) => (
        <M3eButton
          key={mode}
          toggle
          value={mode}
          selected={value === mode}
          aria-label={label}
          onClick={(e: React.MouseEvent<HTMLElement>) => {
            e.stopPropagation();
            reassertSelection(e);
            onChange(mode);
          }}
        >
          <Icon slot="icon" aria-hidden={true} />
        </M3eButton>
      ))}
    </M3eButtonGroup>
  );
}
