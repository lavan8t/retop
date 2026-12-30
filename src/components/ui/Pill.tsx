import React from 'react';
import { Badge, type BadgeTone } from './Badge';

export type PillVariant =
  | 'accent'
  | 'surface'
  | 'main'
  | 'success'
  | 'muted'
  | 'outline'
  | 'error'
  | 'warning';

interface PillProps {
  children: React.ReactNode;
  variant?: PillVariant;
  className?: string;
}

const VARIANT_TO_TONE: Record<PillVariant, BadgeTone> = {
  accent: 'primary',
  surface: 'on-card',
  main: 'on-card',
  success: 'success',
  warning: 'warning',
  error: 'error',
  muted: 'muted',
  outline: 'on-surface',
};

export const Pill: React.FC<PillProps> = ({
  children,
  variant = 'surface',
  className = '',
}) => (
  <Badge tone={VARIANT_TO_TONE[variant]} className={className}>
    {children}
  </Badge>
);
