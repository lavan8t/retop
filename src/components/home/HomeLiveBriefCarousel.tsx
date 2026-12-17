import React from 'react';
import {
  Assignment as AssignmentIcon,
  Badge,
  CheckCircle,
  Event as EventIcon,
  Schedule,
  School,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { ExamGroup } from '../../parsers/exam-schedule';
import {
  Assignment,
  CourseSummary,
  QuickLink,
  TimetableCourse,
} from '../../types/vtop';
import {
  formatTimeStr,
  parseVtopDate,
  TimeFormatMode,
} from '../../utils/formatting';
import { AppSettings } from '../../utils/settings-store';
import { getClassesForDate } from '../../utils/timetable-slots';
import { useDataStore } from '../../store/dataStore';

interface HomeLiveBriefCarouselProps {
  settings: AppSettings;
  stats: {
    cgpa: string;
    credits: string;
    totalCredits?: string;
    nonGraded?: string;
  };
  attendance: CourseSummary[];
  assignments: Assignment[];
  ttCourses: TimetableCourse[];
  calGridData: any[];
  examGroups: ExamGroup[];
  use24HourTime: TimeFormatMode;
  onNavigate: (link: QuickLink) => void;
}

interface LiveBriefState {
  eyebrow: string;
  title: string;
  subtitle: string;
  trailing: string;
  progress: number | null;
  icon: React.ComponentType<{ className?: string }>;
  target: QuickLink;
}

const parseClockMinutes = (timeStr: string): [number, number] | null => {
  const parts = String(timeStr || '').split('-');
  if (parts.length < 2) return null;
  const parsePart = (raw: string) => {
    const [h, m] = raw
      .trim()
      .split(':')
      .map((n) => parseInt(n, 10));
    return Number.isNaN(h) ? null : h * 60 + (Number.isNaN(m) ? 0 : m);
  };
  const start = parsePart(parts[0]);
  const end = parsePart(parts[1]);
  if (start === null || end === null || end <= start) return null;
  return [start, end];
};

const computeLiveBrief = ({
  ttCourses,
  calGridData,
  examGroups,
  assignments,
  use24HourTime,
}: Pick<
  HomeLiveBriefCarouselProps,
  'ttCourses' | 'calGridData' | 'examGroups' | 'assignments' | 'use24HourTime'
>): LiveBriefState => {
  const now = new Date();
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const dYear = now.getFullYear();
  const dMonth = now.getMonth();
  const dDay = now.getDate();
  let todayCal: any = null;
  for (const m of calGridData || []) {
    if (m.month === dMonth && m.year === dYear) {
      todayCal = (m.days || []).find((day: any) => day.date === dDay);
      break;
    }
  }

  const todayClasses = getClassesForDate(now, ttCourses, todayCal);
  for (const item of todayClasses) {
    const mins = parseClockMinutes(item.time);
    if (!mins) continue;
    const [start, end] = mins;
    if (nowMins >= start && nowMins < end) {
      return {
        eyebrow: 'HAPPENING NOW',
        title: item.course.title,
        subtitle: item.course.venue
          ? `${item.course.venue} · ${formatTimeStr(item.time, use24HourTime)}`
          : formatTimeStr(item.time, use24HourTime),
        trailing: `${end - nowMins}m left`,
        progress: (nowMins - start) / (end - start),
        icon: Schedule,
        target: {
          title: 'Timetable',
          url: 'academics/common/StudentTimeTable',
          category: 'Academics',
        },
      };
    }
  }

  for (const item of todayClasses) {
    const mins = parseClockMinutes(item.time);
    if (!mins) continue;
    const [start] = mins;
    if (start > nowMins) {
      const waitMins = start - nowMins;
      const waitLabel =
        waitMins >= 60
          ? `in ${Math.floor(waitMins / 60)}h ${waitMins % 60}m`
          : `in ${waitMins}m`;
      return {
        eyebrow: 'UP NEXT',
        title: item.course.title,
        subtitle: item.course.venue
          ? `${item.course.venue} · ${formatTimeStr(item.time, use24HourTime)}`
          : formatTimeStr(item.time, use24HourTime),
        trailing: waitLabel,
        progress: null,
        icon: Schedule,
        target: {
          title: 'Timetable',
          url: 'academics/common/StudentTimeTable',
          category: 'Academics',
        },
      };
    }
  }

  const todayStart = new Date(dYear, dMonth, dDay).getTime();
  for (const grp of examGroups || []) {
    for (const exam of grp.entries || []) {
      const exDate = parseVtopDate(exam.examDate);
      if (!exDate) continue;
      exDate.setHours(0, 0, 0, 0);
      const diffDays = Math.round(
        (exDate.getTime() - todayStart) / (1000 * 60 * 60 * 24),
      );
      if (diffDays >= 0 && diffDays <= 2) {
        return {
          eyebrow: `${grp.examType || 'EXAM'} · ${diffDays === 0 ? 'TODAY' : diffDays === 1 ? 'TOMORROW' : `IN ${diffDays}D`}`,
          title: exam.courseTitle,
          subtitle: exam.venue
            ? `${exam.venue}${exam.seatNo ? ` · Seat ${exam.seatNo}` : ''}`
            : exam.examTime || exam.examDate,
          trailing: exam.examSession || '',
          progress: null,
          icon: EventIcon,
          target: {
            title: 'Exam Schedule',
            url: 'examinations/StudExamSchedule',
            category: 'Examinations',
          },
        };
      }
    }
  }

  const pending = (assignments || []).filter((a) => a.status !== 'submitted');
  const urgent = pending.find((a) => {
    const ms = a.dueDateMs ?? parseVtopDate(a.dueDate)?.getTime() ?? NaN;
    if (Number.isNaN(ms)) return false;
    const diffHours = (ms - Date.now()) / (1000 * 60 * 60);
    return diffHours >= -24 && diffHours <= 48;
  });
  if (urgent) {
    return {
      eyebrow: 'DUE SOON',
      title: urgent.title,
      subtitle: urgent.course || urgent.dueDate,
      trailing: urgent.dueDate,
      progress: null,
      icon: AssignmentIcon,
      target: {
        title: 'Assignments',
        url: 'examinations/StudentDA',
        category: 'Examinations',
      },
    };
  }

  return {
    eyebrow: todayCal?.info ? 'TODAY' : 'LIVE BRIEF',
    title:
      pending.length > 0
        ? `${pending.length} pending DA${pending.length > 1 ? 's' : ''}`
        : 'All clear today',
    subtitle:
      todayCal?.info ||
      (todayClasses.length > 0
        ? 'Done with today’s scheduled classes'
        : 'No scheduled classes remaining'),
    trailing: '',
    progress: null,
    icon: CheckCircle,
    target: {
      title: pending.length > 0 ? 'Assignments' : 'Timetable',
      url:
        pending.length > 0
          ? 'examinations/StudentDA'
          : 'academics/common/StudentTimeTable',
      category: pending.length > 0 ? 'Examinations' : 'Academics',
    },
  };
};

/** Subtle top student ID pill opening Profile / Digital ID card. */
export const HomeIdCardPeek: React.FC<{
  onNavigate: (link: QuickLink) => void;
}> = ({ onNavigate }) => {
  const { user } = useDataStore();
  if (!user?.regNo && !user?.name) return null;

  return (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={() =>
          onNavigate({
            title: 'Student Profile',
            url: 'studentsRecord/StudentProfileAllView',
            category: 'Personal',
          })
        }
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-(--md-sys-color-surface-container-high) hover:bg-(--md-sys-color-surface-container-highest) text-(--md-sys-color-on-surface) text-xs font-semibold transition-colors cursor-pointer select-none"
      >
        <Badge className="w-4 h-4 text-(--md-sys-color-primary)" />
        <span className="tabular-nums tracking-wide">
          {user.regNo || user.name}
        </span>
      </button>
    </div>
  );
};

/** Two-card M3 Expressive hero row matching RETOP Desktop (`HomeLiveBrief`). */
export const HomeLiveBriefCarousel: React.FC<HomeLiveBriefCarouselProps> = (
  props,
) => {
  const { settings, stats, attendance, onNavigate } = props;
  const brief = React.useMemo(
    () => computeLiveBrief(props),
    [
      props.ttCourses,
      props.calGridData,
      props.examGroups,
      props.assignments,
      props.use24HourTime,
    ],
  );
  const WatermarkIcon = brief.icon;

  const avgAttendance = React.useMemo(() => {
    const valid = (attendance || [])
      .map((a) => parseFloat(a.attendance))
      .filter((v) => !Number.isNaN(v));
    if (valid.length === 0) return null;
    return Math.round(valid.reduce((acc, v) => acc + v, 0) / valid.length);
  }, [attendance]);

  const cgpaVal = parseFloat(stats.cgpa || '');
  const isNinePointer = !Number.isNaN(cgpaVal) && cgpaVal >= 9.0;

  const earnedNum =
    (parseFloat(stats.credits) || 0) + (parseFloat(stats.nonGraded || '') || 0);
  const earnedStr =
    earnedNum > 0
      ? Number.isInteger(earnedNum)
        ? String(earnedNum)
        : earnedNum.toFixed(1)
      : stats.credits || '—';

  const cgpaMetric = (
    <div key="cgpa" className="flex flex-col">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-(--md-sys-color-on-surface-variant)">
        CGPA
      </span>
      <span
        className={`text-3xl font-black font-expanded tabular-nums leading-tight transition-all ${
          settings.blurCgpa ? 'blur-md hover:blur-none' : ''
        }`}
      >
        {stats.cgpa || '—'}
      </span>
    </div>
  );

  const attMetric = (
    <div key="att" className="flex flex-col">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-(--md-sys-color-on-surface-variant)">
        Avg Att
      </span>
      <span className="text-3xl font-black font-expanded tabular-nums leading-tight">
        {avgAttendance !== null ? `${avgAttendance}%` : '—'}
      </span>
    </div>
  );

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 w-full">
      {/* Live Brief tonal hero card */}
      <button
        type="button"
        onClick={() => onNavigate(brief.target)}
        className="text-left rounded-3xl bg-(--md-sys-color-primary-container) text-(--md-sys-color-on-primary-container) p-5 min-h-[164px] flex flex-col justify-between relative overflow-hidden transition-transform active:scale-[0.99] cursor-pointer select-none"
      >
        <WatermarkIcon className="w-24 h-24 absolute -bottom-3 -right-2 opacity-15 rotate-[18deg] pointer-events-none" />

        <div className="flex items-center justify-between gap-2 relative z-10 w-full">
          <span className="text-[11px] font-bold uppercase tracking-wider opacity-80">
            {brief.eyebrow}
          </span>
          {brief.trailing && (
            <span className="text-xs font-bold tabular-nums opacity-90">
              {brief.trailing}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1 relative z-10 my-2">
          <div className="text-lg md:text-xl font-bold leading-snug line-clamp-2">
            {brief.title}
          </div>
          <div className="text-xs font-medium opacity-80 truncate">
            {brief.subtitle}
          </div>
        </div>

        {brief.progress !== null && (
          <div className="w-full h-1.5 rounded-full bg-black/15 overflow-hidden relative z-10 mt-1">
            <div
              className="h-full rounded-full bg-current transition-all duration-500"
              style={{
                width: `${Math.min(100, Math.max(4, Math.round(brief.progress * 100)))}%`,
              }}
            />
          </div>
        )}
      </button>

      {/* Academic Stats tonal hero card */}
      <button
        type="button"
        onClick={() =>
          onNavigate({
            title: 'Grades View',
            url: 'examinations/StudentGradeView',
            category: 'Examinations',
          })
        }
        className="text-left rounded-3xl bg-(--md-sys-color-surface-container) hover:bg-(--md-sys-color-surface-container-high) text-(--md-sys-color-on-surface) p-5 min-h-[164px] flex flex-col justify-between relative overflow-hidden transition-colors cursor-pointer select-none"
      >
        <School className="w-24 h-24 absolute -bottom-3 -right-2 opacity-10 rotate-[18deg] pointer-events-none" />

        <div className="grid grid-cols-2 gap-4 relative z-10 w-full">
          {isNinePointer ? [cgpaMetric, attMetric] : [attMetric, cgpaMetric]}
        </div>

        <div className="relative z-10 w-full pt-2.5 mt-2 border-t border-(--md-sys-color-outline-variant)/25 flex items-center justify-between text-xs">
          <span className="font-semibold uppercase tracking-wider text-(--md-sys-color-on-surface-variant)">
            Credits
          </span>
          <span className="font-bold font-expanded tabular-nums text-sm">
            {earnedStr}{' '}
            <span className="text-(--md-sys-color-on-surface-variant) font-medium">
              / {stats.totalCredits || '—'}
            </span>
          </span>
        </div>
      </button>
    </div>
  );
};
