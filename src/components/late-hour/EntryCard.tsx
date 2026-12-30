import React, { useState } from 'react';
import { MtrlButton, MtrlIcon, MtrlIconButton } from '../mtrl';
import { LateHourStatusEntry } from '../../types/vtop';
import { parseVtopDate, toTitleCase } from '../../utils/formatting';

interface EntryCardProps {
  entry: LateHourStatusEntry;
  onCancel?: (id: string) => void;
  onRedo?: (entry: LateHourStatusEntry) => void;
  cancelling?: boolean;
  index?: number;
  total?: number;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function formatCompactDate(raw: string): string {
  const parsed = parseVtopDate(raw);
  if (!parsed) return raw;
  const curYear = new Date().getFullYear();
  const d = parsed.getDate();
  const m = MONTH_SHORT[parsed.getMonth()];
  const y = parsed.getFullYear();
  return y === curYear ? `${d} ${m}` : `${d} ${m} ${y}`;
}

export const EntryCard: React.FC<EntryCardProps> = ({
  entry,
  onCancel,
  onRedo,
  cancelling = false,
  index = 0,
  total = 1,
}) => {
  const [expanded, setExpanded] = useState(false);
  const isOffline =
    typeof window !== 'undefined' &&
    (!!(window as any).__RETOP_OFFLINE__ ||
      window.location.pathname.includes('offline') ||
      window.location.hostname.includes('web.app') ||
      window.location.protocol === 'file:');

  const statusLower = (entry.status || '').toLowerCase();
  const isRejected =
    statusLower.includes('reject') ||
    statusLower.includes('declin') ||
    statusLower.includes('deni') ||
    statusLower.includes('cancel');
  const isPending =
    !isRejected &&
    (statusLower.includes('pending') ||
      statusLower.includes('await') ||
      statusLower.includes('raised') ||
      !(
        statusLower.includes('approv') ||
        statusLower.includes('grant') ||
        statusLower.includes('sanction')
      ));

  const containerColors = isPending
    ? 'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)'
    : 'bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)';

  const mutedColor = isPending
    ? 'text-(--mtrl-sys-color-on-primary-container)/80'
    : 'text-(--mtrl-sys-color-on-surface-variant)';

  const insetBg = isPending
    ? 'bg-(--mtrl-sys-color-surface)/25'
    : 'bg-(--mtrl-sys-color-surface-container)';

  const title = toTitleCase(entry.eventType || entry.venue || 'Late Hour');
  const fromFmt = formatCompactDate(entry.fromDate || '');
  const toFmt = formatCompactDate(entry.toDate || '');
  const dateLabel =
    toFmt && toFmt !== fromFmt ? `${fromFmt} - ${toFmt}` : fromFmt || toFmt;

  if (expanded) {
    return (
      <div
        className={`my-1.5 rounded-[24px] p-5 flex flex-col gap-3.5 ${containerColors}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex flex-col gap-0.5">
            <h3 className="text-[20px] font-bold leading-tight truncate">
              {title}
            </h3>
            {entry.id && (
              <span className={`text-xs ${mutedColor}`}>{entry.id}</span>
            )}
          </div>
          <MtrlIconButton
            icon="close"
            variant="standard"
            size="s"
            ariaLabel="Close details"
            onClick={() => setExpanded(false)}
          />
        </div>

        {(dateLabel || entry.time || entry.venue) && (
          <div className={`rounded-[16px] ${insetBg} p-4 flex flex-col gap-3`}>
            {(dateLabel || entry.time) && (
              <div className="flex flex-col gap-0.5">
                <span className={`text-[11px] font-medium ${mutedColor}`}>
                  Date &amp; Time
                </span>
                <p className="text-[15px] leading-snug">
                  {[dateLabel, entry.time].filter(Boolean).join(' - ')}
                </p>
              </div>
            )}
            {entry.venue && (
              <div className="flex flex-col gap-0.5">
                <span className={`text-[11px] font-medium ${mutedColor}`}>
                  Specific Venue
                </span>
                <p className="text-[15px] leading-snug">{entry.venue}</p>
              </div>
            )}
          </div>
        )}

        {entry.appliedTo && (
          <div className="flex flex-col gap-0.5">
            <span className={`text-[11px] font-medium ${mutedColor}`}>
              Faculty Guide
            </span>
            <p className="text-[15px] leading-snug">{entry.appliedTo}</p>
          </div>
        )}

        {entry.details && (
          <div className="flex flex-col gap-0.5">
            <span className={`text-[11px] font-medium ${mutedColor}`}>
              Brief Work Summary
            </span>
            <p className="text-[15px] leading-snug">{entry.details}</p>
          </div>
        )}

        {!isOffline && (onRedo || (onCancel && isPending && entry.id)) && (
          <div className="flex items-center justify-end gap-2 pt-0.5">
            {onRedo && (
              <MtrlButton
                variant="text"
                size="s"
                text="Redo"
                onClick={() => onRedo(entry)}
              />
            )}
            {onCancel && isPending && entry.id && (
              <MtrlButton
                variant="tonal"
                size="s"
                disabled={cancelling}
                text={cancelling ? 'Cancelling...' : 'Cancel'}
                onClick={() => onCancel(entry.id)}
              />
            )}
          </div>
        )}
      </div>
    );
  }

  const shape =
    total <= 1
      ? 'rounded-[18px]'
      : index === 0
        ? 'rounded-t-[18px] rounded-b-[4px]'
        : index === total - 1
          ? 'rounded-t-[4px] rounded-b-[18px]'
          : 'rounded-[4px]';

  return (
    <button
      type="button"
      onClick={() => setExpanded(true)}
      className={`w-full text-left border-0 ${shape} ${containerColors} px-4 py-3 flex items-center gap-3 cursor-pointer hover:brightness-105 transition-all`}
    >
      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
        <p className="text-[16px] font-bold leading-snug truncate">{title}</p>
        {dateLabel && (
          <p className={`text-xs truncate ${mutedColor}`}>{dateLabel}</p>
        )}
      </div>

      {isPending && (
        <MtrlIcon
          name="warning"
          className="text-[22px] text-(--mtrl-sys-color-tertiary) shrink-0"
        />
      )}
      {isRejected && (
        <MtrlIcon
          name="close"
          className="text-[22px] text-(--mtrl-sys-color-error) shrink-0"
        />
      )}
    </button>
  );
};
