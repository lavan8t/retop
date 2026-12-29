import { ReactNode } from 'react';
import { selectableRowProps } from './SelectableRow';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  onClick?: (e?: any) => void;
  onMouseEnter?: (e?: any) => void;
  onMouseLeave?: (e?: any) => void;
  clickable?: boolean;
  borderClass?: string;
  /** Accessible name when the card content is not self-describing. */
  label?: string;
}

export const Card = ({
  children,
  className = '',
  onClick,
  clickable = false,
  label,
  ...rest
}: CardProps) => {
  const isClickable = clickable || !!onClick;

  const row = isClickable
    ? selectableRowProps({
        onActivate: () => onClick?.(),
        label,
        className: '',
      })
    : null;

  return (
    <div
      {...(row ? { ...row, role: row.role || 'button' } : {})}
      className={`mtrl-card mtrl-card--filled transition-colors duration-200 ${
        isClickable ? 'mtrl-card--interactive cursor-pointer' : ''
      } ${row ? row.className : ''} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};
