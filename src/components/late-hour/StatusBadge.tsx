import React from 'react';
import { MtrlIcon } from '../mtrl';
import { Badge } from '../ui/Badge';

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const s = status.toLowerCase();
  if (s.includes('pending')) {
    return (
      <Badge tone="warning">
        <MtrlIcon name="hourglass_empty" className="text-[12px]" />
        Pending
      </Badge>
    );
  }
  if (s.includes('cancel') || s.includes('reject')) {
    return (
      <Badge tone="error">
        <MtrlIcon name="cancel" className="text-[12px]" />
        Cancelled
      </Badge>
    );
  }
  if (s.includes('approved') || s.includes('successful')) {
    return (
      <Badge tone="success">
        <MtrlIcon name="check_circle" className="text-[12px]" />
        Approved
      </Badge>
    );
  }
  if (s.includes('raised')) {
    return (
      <Badge tone="warning">
        <MtrlIcon name="hourglass_empty" className="text-[12px]" />
        Pending
      </Badge>
    );
  }
  return <Badge tone="on-card">{status || '—'}</Badge>;
};
