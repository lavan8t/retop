import React from 'react';
import {
  Apps,
  Event,
  EventNote,
  School,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import type { LiveBrief } from '../../utils/liveBrief';

interface LiveBriefCardProps {
  brief: LiveBrief;
  stats: { cgpa: string; credits: string };
  attendancePercent?: string;
  onNavigate: (link: any) => void;
}

const Watermark = ({ icon }: { icon: LiveBrief['icon'] }) => {
  const Icon =
    icon === 'class'
      ? School
      : icon === 'exam'
        ? Event
        : icon === 'clear'
          ? Apps
          : EventNote;
  return (
    <Icon
      aria-hidden="true"
      className="absolute -right-4 bottom-2 w-29 h-29 -rotate-18 opacity-20 pointer-events-none"
    />
  );
};

export const LiveBriefCard: React.FC<LiveBriefCardProps> = ({
  brief,
  stats,
  attendancePercent,
  onNavigate,
}) => {
  const cgpaValue = Number.parseFloat(stats.cgpa);
  const attendanceFirst = Number.isFinite(cgpaValue) && cgpaValue < 9;
  const attendanceCard = (
    <div className="flex-1 rounded-2xl bg-(--md-sys-color-tertiary-container) text-(--md-sys-color-on-tertiary-container) px-3 py-2 flex flex-col justify-center">
      <span className="text-(--font-size-header) leading-none font-black tabular-nums">
        {attendancePercent || '--'}
      </span>
      <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">
        Attendance
      </span>
    </div>
  );

  return (
    <div className="w-full h-[188px] shrink-0 flex overflow-x-auto snap-x snap-mandatory gap-3 hide-scrollbar pb-1">
      <button
        type="button"
        onClick={() => onNavigate(brief.nav)}
        className="press-spring relative shrink-0 snap-start w-[88%] min-[380px]:w-[90%] min-[600px]:w-[min(70%,440px)] h-[172px] rounded-3xl bg-(--md-sys-color-primary-container) text-(--md-sys-color-on-primary-container) p-5 flex flex-col justify-between text-left overflow-hidden focus:outline-none"
      >
        <Watermark icon={brief.icon} />
        <div className="relative z-10 flex flex-col gap-1.5">
          <span className="text-(--font-size-title) leading-tight font-bold line-clamp-2">
            {brief.title}
          </span>
          <div className="flex items-center gap-2 flex-wrap">
            {brief.icon === 'exam' && (
              <span className="rounded-full bg-(--md-sys-color-surface) text-(--md-sys-color-on-surface) px-2 py-0.5 text-[9px] font-black uppercase">
                Exam
              </span>
            )}
            <span className="text-(--font-size-card-sub) opacity-80">
              {brief.subtitle}
            </span>
          </div>
        </div>
        <div className="relative z-10 flex items-end justify-between gap-3">
          <span className="text-(--font-size-header) leading-none font-black tabular-nums">
            {brief.badge}
          </span>
          <span className="rounded-full bg-(--md-sys-color-surface) text-(--md-sys-color-on-surface) px-3 py-1 text-[9px] font-black uppercase tracking-wide">
            {brief.state.replace(/-/g, ' ')}
          </span>
        </div>
      </button>

      <div className="shrink-0 snap-start w-[88%] min-[380px]:w-[90%] min-[600px]:w-[min(70%,440px)] h-[172px] rounded-3xl bg-(--bg-surface) p-2 flex flex-col gap-2">
        {attendanceFirst && attendanceCard}
        <div className="flex-1 rounded-2xl bg-(--md-sys-color-secondary-container) text-(--md-sys-color-on-secondary-container) px-3 py-2 flex flex-col justify-center">
          <span className="text-(--font-size-header) leading-none font-black tabular-nums">
            {stats.cgpa || '--'}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">
            CGPA
          </span>
        </div>
        <div className="flex-1 rounded-2xl bg-(--md-sys-color-primary-container) text-(--md-sys-color-on-primary-container) px-3 py-2 flex flex-col justify-center">
          <span className="text-(--font-size-header) leading-none font-black tabular-nums">
            {stats.credits || '--'}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-wide opacity-80">
            Credits
          </span>
        </div>
        {!attendanceFirst && attendanceCard}
      </div>
    </div>
  );
};
