import React from 'react';
import { CourseSummary, Assignment, Event } from '../../types/vtop';
import { UpcomingClass } from '../../utils/timetable-slots';
import { ExamEntry } from '../../parsers/exam-schedule';
import {
  formatTimeStr,
  parseVtopDate,
  TimeFormatMode,
} from '../../utils/formatting';
import { SelectableRow } from '../ui/SelectableRow';
import { getMaterialChipStyle } from '../../utils/settings-store';
import { useIsDark } from '../../hooks/useTheme';
import { useDataStore } from '../../store/dataStore';
import { MtrlIcon } from '../mtrl';

const CONDENSED_TITLE_STYLE: React.CSSProperties = {
  fontVariationSettings: "'wdth' 70, 'wght' 500",
  letterSpacing: 0,
};

const isLabCourse = (type = '', slot = ''): boolean => {
  const ct = type.trim();
  if (/lab|ela|epj/i.test(ct) || /^lo$/i.test(ct)) return true;
  return slot.split(/[+/, ]+/).some((raw) => /^l\d+$/i.test(raw.trim()));
};

const cleanExamField = (value?: string): string | null => {
  const trimmed = (value || '').trim();
  return trimmed && trimmed !== '-' ? trimmed : null;
};

export const AttendanceRow = React.memo(
  ({ course }: { course: CourseSummary }) => {
    const val = parseFloat(course.attendance);
    const displayVal = isNaN(val) ? 0 : Math.round(val);
    const tone =
      isNaN(val) || val >= 90
        ? 'text-(--attendance-green)'
        : val <= 75
          ? 'text-(--attendance-red)'
          : 'text-(--attendance-blue)';

    return (
      <li
        className="mtrl-list__item retop-home-row group cursor-pointer flex items-center justify-between gap-2 px-3 py-2 min-h-[40px] bg-(--mtrl-sys-color-surface-container-low) hover:bg-(--mtrl-sys-color-surface-container-high) transition-colors"
        style={{ letterSpacing: 0 }}
      >
        <span className="mtrl-list__headline text-xs font-medium tracking-normal text-(--mtrl-sys-color-on-surface) truncate leading-snug min-w-0">
          {course.name}
        </span>
        <div className="mtrl-list__trailing shrink-0 flex items-center gap-3 tracking-normal text-(--mtrl-sys-color-on-surface-variant)">
          {course.type && (
            <span className="w-5 text-center text-[11px] font-medium">
              {course.type}
            </span>
          )}
          <span className={`text-xs font-medium ${tone}`}>
            {isNaN(val) ? '--' : `${displayVal}%`}
          </span>
        </div>
      </li>
    );
  },
);

export const ScheduleRow = React.memo(
  ({
    item,
    onClick,
    use24HourTime = '12h' as TimeFormatMode,
    className,
    progress = 0,
  }: {
    item: UpcomingClass;
    onClick?: (item: UpcomingClass) => void;
    use24HourTime?: TimeFormatMode;
    className?: string;
    progress?: number;
  }) => {
    const isNow = item.status === 'Now';
    const isLab =
      item.isLab ?? isLabCourse(item.course?.type, item.course?.slot);
    const formattedTime = formatTimeStr(item.time, use24HourTime);

    const attendance = useDataStore((s) => s.attendance);
    const cgpa = useDataStore((s) => s.stats?.cgpa);
    const cgpaVal = parseFloat(cgpa || '0');
    const isNinePointer = !isNaN(cgpaVal) && cgpaVal >= 9.0;

    const attObj = (attendance || []).find(
      (a: any) =>
        a.code === item.course?.code ||
        (item.course?.title && a.name && item.course.title.includes(a.name)),
    );
    const attVal = attObj ? parseFloat(attObj.attendance) : NaN;
    const isCriticalAtt = !isNinePointer && !isNaN(attVal) && attVal <= 75;
    const isDark = useIsDark();

    const venue = (
      item.course?.venue ||
      (item as any).venue ||
      (item as any).location ||
      ''
    ).trim();

    const containerColor = isNow
      ? 'var(--mtrl-sys-color-primary)'
      : isLab
        ? 'var(--mtrl-sys-color-secondary-container)'
        : 'var(--mtrl-sys-color-surface-variant)';
    const titleColor = isNow
      ? 'var(--mtrl-sys-color-on-primary)'
      : 'var(--mtrl-sys-color-on-surface)';
    const timeColor = isNow
      ? 'var(--mtrl-sys-color-on-primary)'
      : isLab
        ? 'var(--mtrl-sys-color-secondary)'
        : 'var(--mtrl-sys-color-on-surface-variant)';

    return (
      <SelectableRow
        label={`${item.course.title}, ${formattedTime}`}
        onActivate={() => onClick?.(item)}
        className={`mtrl-list__item mtrl-list__item--two-line retop-home-row @container relative select-none overflow-hidden rounded-[14px] w-full flex items-center justify-between gap-2 px-3 py-2 min-h-[52px] border-0 transition-opacity hover:opacity-95 ${className || ''}`}
        style={{
          backgroundColor: containerColor,
          color: titleColor,
          letterSpacing: 0,
        }}
      >
        {progress > 0 && progress < 1 && (
          <div
            className="absolute top-0 left-0 bottom-0 bg-black/20 pointer-events-none transition-all duration-500 z-0"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        )}

        <div className="mtrl-list__content relative z-10 flex flex-col flex-1 min-w-0">
          <span
            className="mtrl-list__headline block w-full text-[14px] leading-[18px] font-medium tracking-normal truncate min-w-0"
            style={{ ...CONDENSED_TITLE_STYLE, color: titleColor }}
          >
            {item.course.title}
          </span>

          {formattedTime && (
            <span
              className={`mtrl-list__supporting mt-0.5 flex items-center gap-1.5 text-[12px] leading-4 font-medium tracking-normal ${isNow ? 'opacity-85' : ''}`}
              style={{ color: timeColor, letterSpacing: 0 }}
            >
              <span className="truncate">{formattedTime}</span>
              {isCriticalAtt && (
                <span
                  className="text-[10px] font-medium tracking-normal px-1.5 py-0.5 rounded-full shrink-0 leading-none border"
                  style={getMaterialChipStyle('red', isDark)}
                >
                  {Math.round(attVal)}%
                </span>
              )}
            </span>
          )}
        </div>

        {venue && (
          <span
            className="mtrl-list__trailing relative z-10 text-[16px] leading-[22px] font-bold tracking-normal whitespace-nowrap shrink-0"
            style={{ color: titleColor, letterSpacing: 0 }}
          >
            {venue}
          </span>
        )}
      </SelectableRow>
    );
  },
);

export const AssignmentRow = React.memo(
  ({
    assignment,
    onClick,
    className,
    progress = 0,
  }: {
    assignment: Assignment;
    onClick?: (assignment: Assignment) => void;
    className?: string;
    progress?: number;
  }) => {
    const [isHovered, setIsHovered] = React.useState(false);

    const getDueDaysText = (assignment: Assignment) => {
      const ms =
        assignment.dueDateMs ??
        parseVtopDate(assignment.dueDate)?.getTime() ??
        null;
      if (ms === null)
        return {
          status: assignment.dueDate || 'Due soon',
          exact: assignment.dueDate,
          diffDays: 99,
        };

      const today = new Date(2026, 10, 29);
      today.setHours(0, 0, 0, 0);
      const target = new Date(ms);
      target.setHours(0, 0, 0, 0);

      const diffDays = Math.round(
        (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24),
      );

      let status = '';
      if (assignment.status === 'submitted') status = 'Submitted';
      else if (diffDays < 0) status = 'Overdue';
      else if (diffDays === 0) status = 'Today';
      else if (diffDays === 1) status = 'Tomorrow';
      else status = `in ${diffDays}d`;

      return { status, exact: assignment.dueDate, diffDays };
    };

    const { status, exact, diffDays } = getDueDaysText(assignment);

    let badgeClass =
      'bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface-variant)';
    if (assignment.status !== 'submitted' && diffDays < 0) {
      badgeClass = 'bg-(--att-danger-container) text-(--att-danger)';
    } else if (assignment.status !== 'submitted' && diffDays <= 1) {
      badgeClass = 'bg-(--att-warn-container) text-(--att-warn)';
    }

    const label = status ? (isHovered ? exact : status) : '';

    return (
      <SelectableRow
        label={`${assignment.title}${label ? `, ${label}` : ''}`}
        onActivate={() => onClick?.(assignment)}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`mtrl-list__item mtrl-list__item--two-line retop-home-row relative select-none overflow-hidden rounded-[14px] w-full flex items-center justify-between gap-2.5 px-3 py-2 min-h-[52px] bg-(--mtrl-sys-color-surface-variant) text-(--mtrl-sys-color-on-surface) border-0 transition-opacity hover:opacity-95 ${className || ''}`}
        style={{ letterSpacing: 0 }}
      >
        {progress > 0 && progress < 1 && (
          <div
            className="absolute top-0 left-0 bottom-0 bg-(--mtrl-sys-color-primary)/20 pointer-events-none transition-all duration-500 z-0"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        )}

        <div className="mtrl-list__content relative z-10 flex flex-col flex-1 min-w-0">
          <span
            className="mtrl-list__headline block text-[14px] leading-[18px] font-medium tracking-normal text-(--mtrl-sys-color-on-surface) truncate min-w-0"
            style={{ letterSpacing: 0 }}
          >
            {assignment.title}
          </span>

          {assignment.course && (
            <span
              className="mtrl-list__supporting mt-0.5 block text-[12px] leading-4 font-medium tracking-normal text-(--mtrl-sys-color-on-surface-variant) truncate"
              style={CONDENSED_TITLE_STYLE}
            >
              {assignment.course}
            </span>
          )}
        </div>

        {label && (
          <span
            className={`mtrl-list__trailing relative z-10 px-2 py-0.5 rounded-full text-[10px] leading-[14px] font-medium tracking-normal whitespace-nowrap shrink-0 ${badgeClass}`}
            style={{ letterSpacing: 0 }}
          >
            {label}
          </span>
        )}
      </SelectableRow>
    );
  },
);

export const EventRow = React.memo(
  ({
    event,
    className,
    progress = 0,
  }: {
    event: Event;
    className?: string;
    progress?: number;
  }) => {
    const subtitle = [event.organizer, event.category]
      .filter((s) => Boolean(s && s.trim()))
      .join(', ');

    return (
      <div
        className={`mtrl-list__item retop-home-row w-full px-3 py-2 min-h-[40px] shadow-none select-none relative border-0 overflow-hidden shrink-0 bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container) tracking-normal ${className || 'rounded-[14px]'}`}
        style={{ letterSpacing: 0 }}
      >
        {progress > 0 && progress < 1 && (
          <div
            className="absolute top-0 left-0 bottom-0 bg-black/20 pointer-events-none transition-all duration-500 z-0"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        )}
        <div className="mtrl-list__content flex flex-col gap-0.5 relative z-10 w-full min-w-0">
          <span className="mtrl-list__headline text-[14px] leading-[18px] font-medium tracking-normal truncate min-w-0">
            {event.title}
          </span>
          {subtitle && (
            <span className="mtrl-list__supporting text-[12px] leading-4 font-medium tracking-normal opacity-85 truncate min-w-0">
              {subtitle}
            </span>
          )}
        </div>
      </div>
    );
  },
);

export const ExamRow = React.memo(
  ({
    exam,
    groupType,
    onClick,
    className,
    use24HourTime = '12h' as TimeFormatMode,
    progress = 0,
  }: {
    exam: ExamEntry;
    groupType?: string;
    onClick?: () => void;
    className?: string;
    use24HourTime?: TimeFormatMode;
    progress?: number;
    showGroupPill?: boolean;
  }) => {
    const [isHovered, setIsHovered] = React.useState(false);

    const formatExamTime = (rawTime?: string, rawSession?: string) => {
      if (rawTime) {
        return formatTimeStr(rawTime, use24HourTime);
      }
      if (rawSession) {
        const sessionMap: Record<string, string> = {
          FN1: '09:00 AM',
          FN2: '10:45 AM',
          FN: '09:00 AM',
          AN1: '02:00 PM',
          AN2: '03:45 PM',
          AN: '02:00 PM',
        };
        const mapped = sessionMap[rawSession.toUpperCase()];
        if (mapped) return formatTimeStr(mapped, use24HourTime);
        return rawSession;
      }
      return '';
    };

    const displayTime = formatExamTime(exam.examTime, exam.examSession);
    const hoverTime = exam.examTime
      ? `${exam.examTime}${exam.examSession ? ` (${exam.examSession})` : ''}`
      : displayTime;
    const subtitle = [
      (groupType || '').trim(),
      isHovered ? hoverTime : displayTime,
    ]
      .filter(Boolean)
      .join(', ');

    const cleanVenue = cleanExamField(exam.venue);
    const cleanSeatNo = cleanExamField(exam.seatNo);
    const cleanSeatLoc = cleanExamField(exam.seatLocation);
    const seatText = [
      cleanSeatNo ? `#${cleanSeatNo}` : '',
      cleanSeatLoc ? (cleanSeatNo ? `(${cleanSeatLoc})` : cleanSeatLoc) : '',
    ]
      .filter(Boolean)
      .join(' ');

    return (
      <SelectableRow
        label={`${exam.courseTitle}${subtitle ? `, ${subtitle}` : ''}`}
        onActivate={() => onClick?.()}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`mtrl-list__item mtrl-list__item--two-line retop-home-row @container w-full flex items-center gap-2 px-3 py-2 min-h-[52px] shadow-none select-none overflow-hidden relative border-0 shrink-0 bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface) tracking-normal ${className || 'rounded-[14px]'}`}
        style={{ letterSpacing: 0 }}
      >
        {progress > 0 && progress < 1 && (
          <div
            className="absolute top-0 left-0 bottom-0 bg-black/20 pointer-events-none transition-all duration-500 z-0"
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        )}

        <MtrlIcon
          name="event"
          filled
          className="relative z-10 text-[18px] shrink-0 text-(--mtrl-sys-color-tertiary)"
        />

        <div className="mtrl-list__content relative z-10 flex flex-col flex-1 min-w-0">
          <span
            className="mtrl-list__headline text-[14px] leading-[18px] font-medium tracking-normal text-(--mtrl-sys-color-on-surface) truncate"
            style={CONDENSED_TITLE_STYLE}
          >
            {exam.courseTitle}
          </span>
          {subtitle && (
            <span className="mtrl-list__supporting mt-0.5 text-[12px] leading-4 font-medium tracking-normal text-(--mtrl-sys-color-on-surface-variant) truncate">
              {subtitle}
            </span>
          )}
        </div>

        {(cleanVenue || seatText) && (
          <div className="mtrl-list__trailing relative z-10 flex flex-col items-end shrink-0 pl-2">
            {cleanVenue && (
              <span className="text-[16px] leading-[22px] font-bold tracking-normal text-(--mtrl-sys-color-on-surface) whitespace-nowrap">
                {cleanVenue}
              </span>
            )}
            {seatText && (
              <span className="text-[12px] leading-4 font-semibold tracking-normal text-(--mtrl-sys-color-on-surface-variant) whitespace-nowrap">
                {seatText}
              </span>
            )}
          </div>
        )}
      </SelectableRow>
    );
  },
);

export const HolidayRow = React.memo(({ text }: { text: string }) => (
  <div
    className="mtrl-list__item retop-home-row w-full flex items-center gap-2 rounded-[14px] bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface) px-3 py-2 min-h-[40px] tracking-normal select-none"
    style={{ letterSpacing: 0 }}
  >
    <MtrlIcon
      name="celebration"
      filled
      className="text-[18px] shrink-0 text-(--mtrl-sys-color-on-surface-variant)"
    />
    <span className="mtrl-list__headline text-[14px] leading-[18px] font-semibold tracking-normal">
      {text}
    </span>
  </div>
));
