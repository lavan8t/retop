import { create } from 'zustand';
import { ViewType, CoursePageOption } from '../types/vtop';

export type SnackbarAction = {
  label: string;
  onClick: () => void;
};

export type SnackbarData = {
  id: string;
  message: string;
  icon?: React.ElementType;
  action?: SnackbarAction;
  type?: 'default' | 'error' | 'success';
};

export type LeaveDraft = {
  activeTab: 'requests' | 'apply';
  leaveCode: string;
  visitingPlace: string;
  fromDate: string;
  fromTime: string;
  toDate: string;
  toTime: string;
  reason: string;
  contactNumber: string;
};

export type LateHourOption = { value: string; label: string };

export type LateHourDraft = {
  activeTab: 'requests' | 'apply';
  school: string;
  faculty: string;
  venueType: string;
  block: string;
  venue: string;
  eventType: string;
  details: string;
  fromDate: string;
  toDate: string;
  fromTime: string;
  toTime: string;
  facultyOpts: LateHourOption[];
  blockOpts: LateHourOption[];
  venueOpts: LateHourOption[];
  fromTimeOpts: LateHourOption[];
  toTimeOpts: LateHourOption[];
};

export const EMPTY_LEAVE_DRAFT: LeaveDraft = {
  activeTab: 'requests',
  leaveCode: '',
  visitingPlace: '',
  fromDate: '',
  fromTime: '',
  toDate: '',
  toTime: '',
  reason: '',
  contactNumber: '',
};

export const EMPTY_LATE_HOUR_DRAFT: LateHourDraft = {
  activeTab: 'requests',
  school: '',
  faculty: '',
  venueType: '',
  block: '',
  venue: '',
  eventType: '',
  details: '',
  fromDate: '',
  toDate: '',
  fromTime: '',
  toTime: '',
  facultyOpts: [],
  blockOpts: [],
  venueOpts: [],
  fromTimeOpts: [],
  toTimeOpts: [],
};

type AppState = {
  isModernUI: boolean;
  isPeeking: boolean;
  currentView: ViewType;
  snackbars: SnackbarData[];
  setIsModernUI: (val: boolean) => void;
  setIsPeeking: (val: boolean) => void;
  setCurrentView: (val: ViewType) => void;
  addSnackbar: (snackbar: Omit<SnackbarData, 'id'>) => void;
  removeSnackbar: (id: string) => void;

  ttViewMode: 'grid' | 'list' | 'week';
  setTtViewMode: (val: 'grid' | 'list' | 'week') => void;

  calViewMode: 'grid' | 'list';
  setCalViewMode: (val: 'grid' | 'list') => void;

  cpOptions: CoursePageOption[];
  setCpOptions: (val: CoursePageOption[]) => void;
  cpSearchTerm: string;
  setCpSearchTerm: (val: string) => void;
  cpSelectedCourseId: string;
  setCpSelectedCourseId: (val: string) => void;

  marksSemesters: { id: string; label: string; isLatest?: boolean }[];
  setMarksSemesters: (
    val: { id: string; label: string; isLatest?: boolean }[],
  ) => void;
  marksSelectedSem: string;
  setMarksSelectedSem: (val: string) => void;
  marksSearchQuery: string;
  setMarksSearchQuery: (val: string) => void;

  pageSearchQueries: Partial<Record<ViewType, string>>;
  setPageSearchQuery: (view: ViewType, val: string) => void;
  pageSearchSubmitSeq: Partial<Record<ViewType, number>>;
  submitPageSearch: (view: ViewType) => void;

  gradesSemesters: { id: string; label: string }[];
  setGradesSemesters: (val: { id: string; label: string }[]) => void;
  gradesSelectedSem: string;
  setGradesSelectedSem: (val: string) => void;

  daDropFile: File | null;
  setDaDropFile: (val: File | null) => void;

  /**
   * Course + assignment the user asked to open from a home/calendar row.
   * The assignments page consumes and clears it once its course list is ready.
   */
  daTarget: { courseTitle: string; assignmentTitle: string } | null;
  setDaTarget: (
    val: { courseTitle: string; assignmentTitle: string } | null,
  ) => void;

  curriculumHideCompleted: boolean;
  setCurriculumHideCompleted: (val: boolean) => void;

  leaveDraft: LeaveDraft;
  setLeaveDraft: (patch: Partial<LeaveDraft>) => void;
  clearLeaveDraft: () => void;

  lateHourDraft: LateHourDraft;
  setLateHourDraft: (patch: Partial<LateHourDraft>) => void;
  clearLateHourDraft: () => void;
};

export const useAppStore = create<AppState>((set) => ({
  isModernUI: sessionStorage.getItem('vtop-legacy-mode') !== 'true',
  isPeeking: false,
  currentView:
    (sessionStorage.getItem('vtop-retop-view') as ViewType) || 'dashboard',
  snackbars: [],
  setIsModernUI: (val) => set({ isModernUI: val }),
  setIsPeeking: (val) => set({ isPeeking: val }),
  setCurrentView: (val) => {
    set({
      currentView: val,
      ...(val === 'timetable' ? { ttViewMode: 'grid' } : {}),
    });
    sessionStorage.setItem('vtop-retop-view', val);
    if (window.history.state?.view !== val) {
      window.history.pushState(
        { view: val },
        '',
        window.location.pathname + window.location.search,
      );
    }
  },
  addSnackbar: (snackbar) =>
    set((state) => ({
      snackbars: [
        ...state.snackbars,
        { ...snackbar, id: Math.random().toString(36).slice(2, 11) },
      ].slice(-3),
    })),
  removeSnackbar: (id) =>
    set((state) => ({
      snackbars: state.snackbars.filter((s) => s.id !== id),
    })),

  ttViewMode: 'grid',
  setTtViewMode: (val) => set({ ttViewMode: val }),

  calViewMode: 'grid',
  setCalViewMode: (val) => set({ calViewMode: val }),

  cpOptions: [],
  setCpOptions: (val) => set({ cpOptions: val }),
  cpSearchTerm: '',
  setCpSearchTerm: (val) => set({ cpSearchTerm: val }),
  cpSelectedCourseId: '',
  setCpSelectedCourseId: (val) => set({ cpSelectedCourseId: val }),

  marksSemesters: [],
  setMarksSemesters: (val) => set({ marksSemesters: val }),
  marksSelectedSem: '',
  setMarksSelectedSem: (val) => set({ marksSelectedSem: val }),
  marksSearchQuery: '',
  setMarksSearchQuery: (val) => set({ marksSearchQuery: val }),

  pageSearchQueries: {},
  setPageSearchQuery: (view, val) =>
    set((state) => ({
      pageSearchQueries: { ...state.pageSearchQueries, [view]: val },
    })),
  pageSearchSubmitSeq: {},
  submitPageSearch: (view) =>
    set((state) => ({
      pageSearchSubmitSeq: {
        ...state.pageSearchSubmitSeq,
        [view]: (state.pageSearchSubmitSeq[view] || 0) + 1,
      },
    })),

  gradesSemesters: [],
  setGradesSemesters: (val) => set({ gradesSemesters: val }),
  gradesSelectedSem: '',
  setGradesSelectedSem: (val) => set({ gradesSelectedSem: val }),

  daDropFile: null,
  setDaDropFile: (val) => set({ daDropFile: val }),

  daTarget: null,
  setDaTarget: (val) => set({ daTarget: val }),

  curriculumHideCompleted:
    localStorage.getItem('curriculum_hide_completed') === 'true',
  setCurriculumHideCompleted: (val) => {
    localStorage.setItem('curriculum_hide_completed', String(val));
    set({ curriculumHideCompleted: val });
  },

  leaveDraft: { ...EMPTY_LEAVE_DRAFT },
  setLeaveDraft: (patch) =>
    set((state) => ({ leaveDraft: { ...state.leaveDraft, ...patch } })),
  clearLeaveDraft: () => set({ leaveDraft: { ...EMPTY_LEAVE_DRAFT } }),

  lateHourDraft: { ...EMPTY_LATE_HOUR_DRAFT },
  setLateHourDraft: (patch) =>
    set((state) => ({ lateHourDraft: { ...state.lateHourDraft, ...patch } })),
  clearLateHourDraft: () =>
    set({ lateHourDraft: { ...EMPTY_LATE_HOUR_DRAFT } }),
}));
