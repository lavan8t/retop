import React, { useEffect, useRef } from 'react';
import { TimetableCourse, CourseSummary } from '../../types/vtop';
import { TimeFormatMode } from '../../utils/formatting';
import { Pill } from '../ui/Pill';

import { MtrlIcon } from '../mtrl';
import { useDataStore } from '../../store/dataStore';

interface TimetableListProps {
  courses: TimetableCourse[];
  attendance: CourseSummary[];
  use24HourTime?: TimeFormatMode;
}

const getTypeBadge = (type: string) => {
  const t = (type || '').toUpperCase();
  if (t.includes('EMBEDDED') || t === 'E') {
    return { label: 'E', bg: 'bg-emerald-500/25 text-emerald-300 font-black' };
  }
  if (
    t.includes('LAB') ||
    t.includes('PRACTICAL') ||
    t.includes('ELA') ||
    t === 'LO' ||
    t === 'P'
  ) {
    return { label: 'LO', bg: 'bg-purple-500/25 text-purple-300 font-black' };
  }
  if (t.includes('SOFT') || t.includes('SKILL') || t === 'SS') {
    return { label: 'SS', bg: 'bg-amber-500/25 text-amber-300 font-black' };
  }
  if (t.includes('THEORY') || t.includes('ETH') || t === 'TH' || t === 'L') {
    return { label: 'TH', bg: 'bg-blue-500/25 text-blue-300 font-black' };
  }
  return {
    label: t.slice(0, 2) || 'TH',
    bg: 'bg-cyan-500/25 text-cyan-300 font-black',
  };
};

export const TimetableList: React.FC<TimetableListProps> = React.memo(
  ({ courses, attendance }) => {
    const highlightedCourseCode = useDataStore((s) => s.highlightedCourseCode);
    const setHighlightedCourseCode = useDataStore(
      (s) => s.setHighlightedCourseCode,
    );
    const highlightedRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      if (highlightedCourseCode && highlightedRef.current) {
        highlightedRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });

        const timeout = setTimeout(() => {
          setHighlightedCourseCode(null);
        }, 1200);

        return () => clearTimeout(timeout);
      }
    }, [highlightedCourseCode, setHighlightedCourseCode]);

    return (
      <div className="h-full w-full bg-(--bg-main) flex flex-col overflow-hidden relative">
        {/* Sticky Header with Fade */}
        <div className="sticky top-0 z-20 bg-(--bg-main) px-6 pt-4 pb-2 border-b border-(--border-dim)/20">
          <div className="hidden md:grid grid-cols-12 gap-4 text-xs font-mono font-bold uppercase tracking-wider text-(--text-muted) items-center px-4">
            <div className="col-span-5">Course Info</div>
            <div className="col-span-2">Slot & Venue</div>
            <div className="col-span-3">Faculty</div>
            <div className="col-span-2 text-right">Attendance</div>
          </div>
        </div>

        {/* Top Header Fade Effect */}
        <div className="pointer-events-none h-6 bg-gradient-to-b from-(--bg-main) to-transparent z-10 -mt-1 shrink-0" />

        {/* List Scroll Area */}
        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 md:px-6 pb-32 -mt-5 pt-3">
          <div className="flex flex-col gap-[2px]">
            {courses.map((c, i) => {
              const typeInfo = getTypeBadge(c.type);
              const attStr = attendance?.find(
                (a) => a.code === c.code,
              )?.attendance;
              const attVal = parseFloat(attStr || '0');
              const hasAtt = Boolean(attStr);
              const isLowAtt = hasAtt && attVal <= 75;
              const isHighlighted = highlightedCourseCode === c.code;
              const isFirst = i === 0;
              const isLast = i === courses.length - 1;
              const shapeClass =
                courses.length === 1
                  ? 'rounded-2xl'
                  : isFirst
                    ? 'rounded-t-2xl rounded-b-[4px]'
                    : isLast
                      ? 'rounded-t-[4px] rounded-b-2xl'
                      : 'rounded-[4px]';

              return (
                <div
                  key={c.code + '-' + i}
                  ref={
                    isHighlighted
                      ? (el) => {
                          (highlightedRef as any).current = el;
                        }
                      : undefined
                  }
                  className={`${shapeClass} p-4 md:px-5 md:py-3.5 flex flex-col md:grid md:grid-cols-12 gap-3 md:gap-4 items-start md:items-center border transition-all duration-300 ${
                    isHighlighted
                      ? 'bg-(--mtrl-sys-color-primary-container) border-(--mtrl-sys-color-primary) ring-2 ring-(--mtrl-sys-color-primary)/40'
                      : 'bg-(--mtrl-sys-color-surface-container) hover:bg-(--mtrl-sys-color-surface-container-high) border-transparent shadow-none'
                  }`}
                >
                  {/* Left Column: Pill Above Name + Attendance Next to Course */}
                  <div className="col-span-5 flex flex-col gap-1.5 w-full">
                    <div className="flex items-center gap-2 flex-wrap">
                      {/* Course Code Pill */}
                      <Pill variant="accent">{c.code}</Pill>

                      {/* Type Badge (TH, LO, E, SS) */}
                      <Pill variant="main">{typeInfo.label}</Pill>
                    </div>

                    {/* Course Name */}
                    <h3 className="text-base font-bold text-(--mtrl-sys-color-on-surface) leading-snug">
                      {c.title}
                    </h3>
                  </div>

                  {/* Middle Column: Slot & Venue */}
                  <div className="col-span-2 flex flex-col gap-1 text-xs text-(--mtrl-sys-color-on-surface-variant)">
                    <div className="flex items-center gap-1.5 font-semibold text-(--mtrl-sys-color-on-surface)">
                      <MtrlIcon
                        name="schedule"
                        className="text-[16px] text-(--mtrl-sys-color-primary) shrink-0"
                      />
                      <span>{c.slot}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MtrlIcon
                        name="location_on"
                        className="text-[16px] text-(--mtrl-sys-color-on-surface-variant) shrink-0"
                      />
                      <span className="truncate">{c.venue}</span>
                    </div>
                  </div>

                  {/* Faculty Column */}
                  <div className="col-span-3 flex items-center gap-2 text-xs text-(--mtrl-sys-color-on-surface-variant)">
                    <MtrlIcon
                      name="person"
                      className="text-[16px] shrink-0 text-(--mtrl-sys-color-on-surface-variant)"
                    />
                    <span className="truncate">{c.faculty}</span>
                  </div>

                  {/* Right Column: Attendance Summary (Mobile/Desktop) */}
                  <div className="col-span-2 flex md:justify-end items-center w-full md:w-auto">
                    <span
                      className={`text-sm font-mono font-bold px-3 py-1 rounded-full ${
                        !hasAtt
                          ? 'bg-(--bg-highlight) text-(--text-muted)'
                          : isLowAtt
                            ? 'bg-(--att-danger-container) text-(--att-danger)'
                            : 'bg-(--att-safe-container) text-(--att-safe)'
                      }`}
                    >
                      {hasAtt ? `${attStr}` : 'N/A'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  },
);
