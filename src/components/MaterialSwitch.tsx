import React from 'react';
import { MtrlSwitch } from './mtrl';

export const MaterialSwitch = ({
  selected = false,
  disabled = false,
  onChange,
  label,
}: {
  selected?: boolean;
  disabled?: boolean;
  onChange?: (checked: boolean) => void;
  /** Accessible name — required because the track has no visible text. */
  label?: string;
}) => {
  return (
    <MtrlSwitch
      selected={selected}
      disabled={disabled}
      ariaLabel={label || 'Switch'}
      onChange={onChange}
    />
  );
};
