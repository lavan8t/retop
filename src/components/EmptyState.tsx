import React, { ElementType } from 'react';
import { MtrlIcon } from './mtrl';

const DefaultEmptyIcon: React.FC<{ className?: string }> = ({ className }) => (
  <MtrlIcon name="search_off" className={`${className ?? ''} text-[40px]`} />
);

interface EmptyStateProps {
  msg: React.ReactNode;
  subMsg?: React.ReactNode;
  icon?: ElementType;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  msg,
  subMsg,
  icon: Icon = DefaultEmptyIcon,
  className = '',
  size = 'lg',
}) => {
  const containerSizeClass = {
    sm: 'min-h-32 p-4',
    md: 'min-h-48 p-6',
    lg: 'min-h-64 p-8',
  }[size];

  const iconSizeClass = {
    sm: 'w-12 h-12 mb-3',
    md: 'w-16 h-16 mb-4',
    lg: 'w-24 h-24 mb-6',
  }[size];

  const textSizeClass = {
    sm: 'text-lg',
    md: 'text-xl',
    lg: 'text-3xl',
  }[size];

  return (
    <div
      className={`flex flex-col items-center justify-center h-full w-full text-(--mtrl-sys-color-on-surface-variant) ${containerSizeClass} ${className}`}
    >
      <div
        aria-hidden="true"
        className={`${iconSizeClass} flex items-center justify-center text-(--mtrl-sys-color-primary) shrink-0`}
      >
        <Icon className="w-full h-full flex items-center justify-center" />
      </div>
      <span
        className={`${textSizeClass} text-center font-medium font-expanded text-(--mtrl-sys-color-on-surface)`}
      >
        {msg}
      </span>
      {subMsg && (
        <p className="mt-4 text-sm font-medium opacity-80 text-center max-w-md">
          {subMsg}
        </p>
      )}
    </div>
  );
};
