import React from 'react';
import {
  Analytics,
  Assignment as AssignmentIcon,
  Celebration,
  EventBusy,
  EventNote,
  FactCheck,
  Fingerprint,
  Nightlight,
  PersonSearch,
  ReceiptLong,
  School,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { QuickLink, ViewType } from '../../types/vtop';
import { currentCampus } from '../../utils/campus';
import { isViewAvailableOnCampus } from '../../utils/routes';
import { useAppStore } from '../../store/appStore';

interface UtilityTile {
  view: ViewType;
  label: string;
  link: QuickLink;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

/**
 * Horizontal tonal utilities strip matching RETOP Desktop (`dashboard_utilities_row`):
 * starts with the signature `VTOP` escape hatch, followed by borderless quick-tool chips.
 */
export const HomeUtilitiesRow: React.FC<{
  pendingAssignmentsCount: number;
  onNavigate: (link: QuickLink) => void;
}> = ({ pendingAssignmentsCount, onNavigate }) => {
  const campus = currentCampus();
  const { setIsModernUI } = useAppStore();

  const tiles: UtilityTile[] = (
    [
      {
        view: 'attendance',
        label: 'Attendance',
        icon: FactCheck,
        link: {
          title: 'Class Attendance',
          url: 'studentattendance',
          category: 'Academics',
        },
      },
      {
        view: 'digitalAssignments',
        label: 'Assignments',
        icon: AssignmentIcon,
        badge:
          pendingAssignmentsCount > 0 ? pendingAssignmentsCount : undefined,
        link: {
          title: 'Assignments',
          url: 'examinations/StudentDA',
          category: 'Examinations',
        },
      },
      {
        view: 'marks',
        label: 'Marks',
        icon: Analytics,
        link: {
          title: 'Marks',
          url: 'examinations/StudentMarkView',
          category: 'Examinations',
        },
      },
      {
        view: 'grades',
        label: 'Grades',
        icon: School,
        link: {
          title: 'Grades View',
          url: 'examinations/StudentGradeView',
          category: 'Examinations',
        },
      },
      {
        view: 'examSchedule',
        label: 'Exams',
        icon: EventNote,
        link: {
          title: 'Exam Schedule',
          url: 'examinations/StudExamSchedule',
          category: 'Examinations',
        },
      },
      {
        view: 'leaveRequest',
        label: 'Leave',
        icon: EventBusy,
        link: {
          title: 'Leave Request',
          url: 'hostels/student/leave/1',
          category: 'Hostels',
        },
      },
      {
        view: 'lateHour',
        label: 'Late Hour',
        icon: Nightlight,
        link: {
          title: 'Late Hour Permission',
          url: 'hostels/late/hour/student/request',
          category: 'Hostels',
        },
      },
      {
        view: 'receipts',
        label: 'Receipts',
        icon: ReceiptLong,
        link: {
          title: 'Payment Receipts',
          url: 'finance/Receipt',
          category: 'Finance',
        },
      },
      {
        view: 'faculty',
        label: 'Faculty',
        icon: PersonSearch,
        link: {
          title: 'Faculty Info',
          url: 'hrms/employeeSearchForStudent',
          category: 'Services',
        },
      },
      {
        view: 'events',
        label: 'Events',
        icon: Celebration,
        link: {
          title: 'SWF Events',
          url: 'events/StudentEventRegistration',
          category: 'Events',
        },
      },
      {
        view: 'biometric',
        label: 'Biometric',
        icon: Fingerprint,
        link: {
          title: 'Biometric Reports',
          url: 'studentsRecord/StudentBioMetricView',
          category: 'Personal',
        },
      },
    ] as UtilityTile[]
  ).filter((t) => isViewAvailableOnCampus(t.view, campus));

  return (
    <div className="flex items-center gap-2 overflow-x-auto md:flex-wrap md:overflow-visible scrollbar-none py-0.5 w-full">
      <button
        type="button"
        onClick={() => setIsModernUI(false)}
        title="Open native VTOP"
        className="shrink-0 h-10 px-4 rounded-2xl bg-(--md-sys-color-surface-container-high) hover:bg-(--md-sys-color-surface-container-highest) text-(--md-sys-color-on-surface) font-['IDCardTimes',Times,serif]! font-bold text-sm tracking-wide transition-colors cursor-pointer select-none flex items-center"
      >
        VTOP
      </button>

      {tiles.map((tile) => {
        const Icon = tile.icon;
        return (
          <button
            key={tile.view}
            type="button"
            onClick={() => onNavigate(tile.link)}
            className="shrink-0 h-10 px-3.5 rounded-2xl bg-(--md-sys-color-surface-container-low) hover:bg-(--md-sys-color-surface-container-high) text-(--md-sys-color-on-surface) text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer select-none"
          >
            <Icon className="w-4 h-4 text-(--md-sys-color-primary)" />
            <span>{tile.label}</span>
            {tile.badge !== undefined && (
              <span className="px-1.5 py-0.5 rounded-full bg-(--md-sys-color-primary) text-(--md-sys-color-on-primary) text-[10px] font-bold tabular-nums leading-none">
                {tile.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
