/**
 * Shared presentation rule: the page-title seam.
 * The bar and the app are adapters over this rule.
 */
export const getPageTitle = (view: string, dynamicTitle?: string): string => {
  switch (view) {
    case 'dashboard':
      return 'Home';
    case 'timetable':
      return 'Timetable';
    case 'curriculum':
      return 'Curriculum';
    case 'marks':
      return 'Marks';
    case 'grades':
      return 'Grades & History';
    case 'profile':
      return 'Profile';
    case 'settings':
      return 'Settings';
    case 'coursePage':
      return 'Course Page';
    case 'digitalAssignments':
      return 'Assignments';
    case 'attendance':
      return 'Attendance';
    case 'examSchedule':
      return 'Exam Schedule';
    case 'calendar':
      return 'Calendar';
    case 'lateHour':
      return 'Late Hour';
    case 'biometric':
      return 'Biometric Log';
    case 'leaveRequest':
      return 'Leave Request';
    case 'receipts':
      return 'Payment Receipts';
    case 'faculty':
      return 'Faculty Info';
    case 'events':
      return 'Events';
    case 'content':
      return dynamicTitle || 'Legacy View';
    default:
      return '';
  }
};

export interface PageSearchConfig {
  placeholder: string;
  submitOnly?: boolean;
}

/** Views whose page-level search/filter input lives inside the top bar. */
export const PAGE_SEARCH_CONFIG: Record<string, PageSearchConfig> = {
  faculty: {
    placeholder: 'Search faculty by name or ID...',
    submitOnly: true,
  },
  curriculum: {
    placeholder: 'Search categories & courses...',
  },
  receipts: {
    placeholder: 'Filter invoice, receipt no, date...',
  },
  events: {
    placeholder: 'Search events, clubs, venues...',
  },
  coursePage: {
    placeholder: 'Search materials, modules, faculty...',
  },
  marks: {
    placeholder: 'Search courses or assessments...',
  },
};
