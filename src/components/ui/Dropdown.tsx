import React, { useMemo } from 'react';
import { formatSemesterShorthand } from '../../utils/formatting';
import { MtrlSelect } from '../mtrl';

export interface DropdownOption<T = string> {
  id?: T;
  value?: T;
  label: string;
  subLabel?: string;
}

interface DropdownProps<T extends string | number = string> {
  options: (
    DropdownOption<T> | { id?: T; value?: T; label: string; subLabel?: string }
  )[];
  selectedId?: T;
  value?: T;
  onChange: (id: T) => void;
  placeholder?: string;
  className?: string;
  align?: 'left' | 'right' | 'auto';
  disabled?: boolean;
  density?: 'default' | 'compact';
}

export function Dropdown<T extends string | number = string>({
  options,
  selectedId,
  value,
  onChange,
  placeholder = 'Select...',
  className = '',
  disabled = false,
  density = 'compact',
}: DropdownProps<T>) {
  const activeId = selectedId ?? value;

  const normalizedOptions = useMemo(
    () =>
      (options || [])
        .map((opt) => ({
          id: (opt.id ?? opt.value) as T,
          label: opt.label,
        }))
        .filter((opt) => opt.id !== undefined && String(opt.id) !== ''),
    [options],
  );

  const mtrlOptions = useMemo(
    () =>
      normalizedOptions.map((opt) => ({
        id: String(opt.id),
        text: opt.label,
      })),
    [normalizedOptions],
  );

  const matchedValue =
    activeId !== undefined &&
    normalizedOptions.some((o) => String(o.id) === String(activeId))
      ? String(activeId)
      : '';

  return (
    <MtrlSelect
      options={mtrlOptions}
      value={matchedValue}
      placeholder={placeholder}
      disabled={disabled}
      variant="outlined"
      density={density}
      className={className}
      onChange={(nextId) => {
        const match = normalizedOptions.find((o) => String(o.id) === nextId);
        if (match) onChange(match.id);
      }}
    />
  );
}

export const SemesterDropdown = ({
  semesters,
  selectedId,
  onChange,
  align = 'auto',
}: any) => {
  const formattedSemesters = useMemo(
    () =>
      (semesters || []).map((sem: any) => ({
        id: sem.id,
        label: formatSemesterShorthand(sem.label || sem.id),
        subLabel: sem.label,
      })),
    [semesters],
  );

  return (
    <Dropdown
      options={formattedSemesters}
      selectedId={selectedId}
      onChange={onChange}
      align={align}
      density="compact"
      placeholder="Select Semester"
    />
  );
};

export const ClassGroupDropdown = ({ groups, selectedId, onChange }: any) => {
  return (
    <Dropdown
      options={groups || []}
      selectedId={selectedId}
      onChange={onChange}
      density="compact"
      placeholder="Select Group"
    />
  );
};

export function SettingsDropdown<T extends string | number>({
  options,
  value,
  onChange,
  align = 'auto',
  className = '',
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (val: T) => void;
  className?: string;
  align?: 'left' | 'right' | 'auto';
  colorHex?: (val: T) => string;
}) {
  return (
    <Dropdown
      options={options}
      selectedId={value}
      onChange={onChange}
      align={align}
      className={className}
    />
  );
}
