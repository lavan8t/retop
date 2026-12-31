import { QuickLink, ViewType } from '../types/vtop';

// Keyed by ViewType so a new view that forgets to register here is a
// compile error, not a silent gap in getSavedView.
const VALID_VIEWS_MAP = {
  dashboard: true,
  content: true,
  timetable: true,
  curriculum: true,
  marks: true,
  grades: true,
  profile: true,
  settings: true,
  coursePage: true,
  calendar: true,
  attendance: true,
  digitalAssignments: true,
  examSchedule: true,
  lateHour: true,
  biometric: true,
  leaveRequest: true,
  receipts: true,
  faculty: true,
  events: true,
} as const satisfies Record<ViewType, true>;

export const VALID_VIEWS: readonly ViewType[] = Object.keys(
  VALID_VIEWS_MAP,
) as ViewType[];

export const getDestinationView = (
  link: QuickLink | { title?: string; url?: string },
): ViewType | 'content' => {
  const lowerTitle = (link.title || '').toLowerCase().trim();
  const lowerUrl = (link.url || '').toLowerCase().trim();

  // 1. Dashboard / Home
  if (
    lowerTitle === 'home' ||
    lowerTitle === 'dashboard' ||
    lowerUrl === 'home' ||
    lowerUrl === '/home'
  ) {
    return 'dashboard';
  }

  // 2. Timetable
  if (
    lowerTitle === 'timetable' ||
    lowerTitle === 'time table' ||
    lowerTitle === 'class timetable' ||
    lowerUrl.includes('studenttimetable') ||
    lowerUrl.includes('processviewtimetable')
  ) {
    return 'timetable';
  }

  // 3. Curriculum
  if (
    lowerTitle === 'curriculum' ||
    lowerTitle === 'my curriculum' ||
    lowerTitle === 'programme curriculum' ||
    lowerTitle === 'curriculum & syllabus' ||
    lowerUrl.includes('curriculumsyllabus') ||
    lowerUrl.includes('academics/common/curriculum')
  ) {
    return 'curriculum';
  }

  // 4. Marks
  if (
    lowerTitle === 'marks view' ||
    lowerTitle === 'student marks' ||
    lowerUrl.includes('studentmarkview') ||
    lowerUrl.includes('processviewstudentmark')
  ) {
    return 'marks';
  }

  // 5. Grades
  if (
    lowerTitle === 'grades view' ||
    lowerTitle === 'grades & history' ||
    lowerTitle === 'grade history' ||
    lowerUrl.includes('studentgradeview') ||
    lowerUrl.includes('processviewstudentgrade')
  ) {
    return 'grades';
  }

  // 6. Profile
  if (
    lowerTitle === 'student profile' ||
    lowerTitle === 'profile view' ||
    lowerUrl.includes('studentprofileallview')
  ) {
    return 'profile';
  }

  // 7. Course Page Consolidated
  if (
    lowerTitle === 'course page consolidated' ||
    lowerTitle === 'course page (consolidated)' ||
    lowerUrl.includes('studentcoursepage') ||
    lowerUrl.includes('coursepageconsolidated')
  ) {
    return 'coursePage';
  }

  // 8. Calendar
  if (
    lowerTitle === 'academic calendar' ||
    lowerTitle === 'academics calendar' ||
    lowerTitle === 'academic calendar preview' ||
    lowerUrl.includes('calendarpreview')
  ) {
    return 'calendar';
  }

  // 9. Attendance
  if (
    lowerTitle === 'class attendance' ||
    lowerTitle === 'student attendance' ||
    lowerUrl.includes('studentattendance') ||
    lowerUrl.includes('processviewstudentattendance')
  ) {
    return 'attendance';
  }

  // 10. Digital Assignments
  if (
    lowerTitle === 'digital assignments' ||
    lowerTitle === 'digital assignment upload' ||
    lowerUrl.includes('studentda') ||
    lowerUrl.includes('processdigitalassignment') ||
    lowerUrl.includes('processviewstudentda')
  ) {
    return 'digitalAssignments';
  }

  // 11. Exam Schedule
  if (
    lowerTitle === 'exam schedule' ||
    lowerTitle === 'examinations schedule' ||
    lowerUrl.includes('studexamschedule') ||
    lowerUrl.includes('processviewexamschedule')
  ) {
    return 'examSchedule';
  }

  // 12. Late Hour Reguest
  if (
    lowerTitle === 'late hour request' ||
    lowerTitle === 'late hour' ||
    lowerUrl.includes('hostels/late/hour')
  ) {
    return 'lateHour';
  }

  // 13. Biometric Log (VIT-AP & VIT Bhopal)
  if (lowerTitle.includes('biometric') || lowerUrl.includes('biometric')) {
    return 'biometric';
  }

  // 14. Hostel Leave Request
  if (
    lowerTitle.includes('leave request') ||
    lowerTitle === 'leave' ||
    lowerUrl.includes('hostels/student/leave')
  ) {
    return 'leaveRequest';
  }

  // 15. Payment Receipts
  if (
    lowerTitle.includes('receipt') ||
    lowerUrl.includes('finance/getstudentreceipts')
  ) {
    return 'receipts';
  }

  // 16. Faculty Info / Search
  if (
    lowerTitle.includes('faculty info') ||
    lowerTitle === 'faculty' ||
    lowerTitle === 'faculty search' ||
    lowerUrl.includes('employeesearchforstudent')
  ) {
    return 'faculty';
  }

  // 17. SWF Event Registration
  if (
    lowerTitle.includes('event registration') ||
    lowerTitle === 'events' ||
    lowerUrl.includes('event/swf/loadeventregistration')
  ) {
    return 'events';
  }

  // 18. Settings
  if (
    lowerTitle === 'settings' ||
    lowerUrl === '#settings' ||
    lowerUrl === 'settings'
  ) {
    return 'settings';
  }

  return 'content';
};

/**
 * Primary destinations for the navigation rail.
 * `icon` is a Material Symbols name consumed by `MtrlIcon`.
 */
export interface NavDestination {
  view: ViewType;
  label: string;
  icon: string;
}

/** Pages backed by an endpoint that only exists on specific campuses. */
export const isViewAvailableOnCampus = (
  view: ViewType,
  campus: string,
): boolean => view !== 'biometric' || campus === 'vitap' || campus === 'bhopal';

export const NAV_DESTINATIONS: readonly NavDestination[] = [
  { view: 'dashboard', label: 'Home', icon: 'home' },
  { view: 'timetable', label: 'Timetable', icon: 'schedule' },
  { view: 'attendance', label: 'Attendance', icon: 'person_raised_hand' },
  { view: 'digitalAssignments', label: 'Assignments', icon: 'assignment' },
  { view: 'coursePage', label: 'Course Page', icon: 'book_4' },
  { view: 'marks', label: 'Marks', icon: 'grading' },
  { view: 'grades', label: 'Grades', icon: 'bar_chart_4_bars' },
  { view: 'calendar', label: 'Calendar', icon: 'calendar_month' },
  { view: 'curriculum', label: 'Curriculum', icon: 'school' },
  { view: 'biometric', label: 'Biometric', icon: 'fingerprint' },
  { view: 'profile', label: 'Profile', icon: 'person' },
] as const;

/** The compact destination subset shown on narrow viewports' bottom nav bar. */
export const NAV_BAR_VIEWS: readonly ViewType[] = [
  'dashboard',
  'timetable',
  'attendance',
  'digitalAssignments',
  'profile',
] as const;

export const getNavBarDestinations = (campus: string): NavDestination[] =>
  NAV_DESTINATIONS.filter(
    (d) =>
      NAV_BAR_VIEWS.includes(d.view) && isViewAvailableOnCampus(d.view, campus),
  );

/** Page-local refresh listeners the shell reload is allowed to notify. */
export const PAGE_REFRESH_EVENTS: Partial<Record<ViewType, string>> = {
  marks: 'retop-refresh-marks',
  grades: 'retop-refresh-grades',
  digitalAssignments: 'retop-refresh-digital-assignments',
  curriculum: 'retop-refresh-curriculum',
  examSchedule: 'retop-refresh-exams',
  calendar: 'retop-refresh-calendar',
  attendance: 'retop-refresh-attendance',
  profile: 'retop-refresh-profile',
  coursePage: 'retop-refresh-coursepage',
  lateHour: 'retop-refresh-late-hour',
  leaveRequest: 'retop-refresh-leave-request',
  receipts: 'retop-refresh-receipts',
  faculty: 'retop-refresh-faculty',
  events: 'retop-refresh-events',
};

/** Listener-side counterpart of dispatchPageRefresh: the event a view subscribes to. */
export const refreshEventFor = (view: ViewType): string => {
  const event = PAGE_REFRESH_EVENTS[view];
  if (!event) throw new Error(`retop: no refresh event for view "${view}"`);
  return event;
};

/** Reload only the open page; no account-wide sync is triggered here. */
export const dispatchPageRefresh = (
  view: ViewType | string,
  detail?: Record<string, unknown>,
): string | null => {
  const event = PAGE_REFRESH_EVENTS[view as ViewType];
  if (!event) return null;
  window.dispatchEvent(new CustomEvent(event, { detail }));
  return event;
};

export const hasRetopPage = (link: QuickLink | string): boolean => {
  if (typeof link === 'string') {
    return getDestinationView({ url: link }) !== 'content';
  }
  return getDestinationView(link) !== 'content';
};

export const getSavedView = (): ViewType => {
  if (typeof sessionStorage === 'undefined') return 'dashboard';
  const saved = sessionStorage.getItem('vtop-retop-view');
  return VALID_VIEWS.includes(saved as ViewType)
    ? (saved as ViewType)
    : 'dashboard';
};
