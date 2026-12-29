import React from 'react';
import { MtrlButtonGroup } from '../mtrl';

export type EventFilterType = 'all' | 'classes' | 'assignments' | 'events';

interface FilterChipsProps {
  eventFilter: EventFilterType;
  setEventFilter: (filter: EventFilterType) => void;
}

const OPTIONS = [
  { label: 'All', text: 'All', value: 'all' },
  { label: 'Classes', text: 'Classes', value: 'classes' },
  { label: 'Tasks', text: 'Tasks', value: 'assignments' },
  { label: 'Events', text: 'Events', value: 'events' },
] as const;

export const FilterChips: React.FC<FilterChipsProps> = ({
  eventFilter,
  setEventFilter,
}) => (
  <div className="flex items-center justify-center shrink-0">
    <MtrlButtonGroup
      ariaLabel="Event filter"
      size="s"
      variant="tonal"
      options={OPTIONS}
      value={eventFilter}
      onChange={setEventFilter}
    />
  </div>
);
