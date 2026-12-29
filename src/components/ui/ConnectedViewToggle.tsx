import React from 'react';
import { MtrlButtonGroup } from '../mtrl';

export interface ViewToggleOption<T extends string> {
  value: T;
  label: string;
  icon?: string;
  text?: string;
}

/**
 * Connected Material 3 Expressive toggle group for single-choice page view modes.
 */
export function ConnectedViewToggle<T extends string>({
  ariaLabel,
  options,
  value,
  onChange,
  size = 's',
  variant = 'tonal',
  className = '',
}: {
  ariaLabel: string;
  options: readonly ViewToggleOption<T>[];
  value: T;
  onChange: (next: T) => void;
  size?: 'xs' | 's' | 'm' | 'l' | 'xl';
  variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'elevated';
  className?: string;
}) {
  return (
    <MtrlButtonGroup
      ariaLabel={ariaLabel}
      options={options}
      value={value}
      onChange={onChange}
      size={size}
      variant={variant}
      className={className}
    />
  );
}
