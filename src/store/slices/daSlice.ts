import { StateCreator } from 'zustand';
import { DataState } from '../dataStore';
import { VTOPNetwork } from '../../utils/network';
import {
  DACourse,
  DAAssignment,
  parseDASemesters,
  parseDACourses,
  parseDAAssignments,
} from '../../parsers/digital-assignments';
import { readRememberedSem, rememberSem } from '../../utils/semesterMemory';

export interface DASlice {
  daSemesters: { id: string; label: string; isLatest?: boolean }[];
  daSelectedSem: string;
  daCoursesSem: string;
  daCourses: DACourse[];
  daCoursesGeneration: number;
  daAssignments: Record<string, DAAssignment[]>; // classId -> assignments
  daLoading: boolean;
  daError: string | null;
  fetchDASemesters: (network: VTOPNetwork, force?: boolean) => Promise<void>;
  fetchDACourses: (
    network: VTOPNetwork,
    semesterId: string,
    force?: boolean,
  ) => Promise<void>;
  fetchDAAssignments: (
    network: VTOPNetwork,
    classId: string,
    force?: boolean,
    background?: boolean,
  ) => Promise<void>;
  setDaSelectedSem: (semId: string) => void;
}

const latestDASemId = (
  sems: { id: string; isLatest?: boolean }[],
): string | undefined => sems.find((s) => s.isLatest)?.id ?? sems[0]?.id;

export const createDASlice: StateCreator<DataState, [], [], DASlice> = (
  set,
  get,
) => ({
  daSemesters: [],
  daSelectedSem: readRememberedSem('da'),
  daCoursesSem: '',
  daCourses: [],
  daCoursesGeneration: 0,
  daAssignments: {},
  daLoading: false,
  daError: null,

  setDaSelectedSem: (semId: string) => {
    rememberSem('da', semId);
    set((state) => ({
      daSelectedSem: semId,
      daCoursesGeneration: state.daCoursesGeneration + 1,
      ...(semId !== state.daSelectedSem
        ? { daCourses: [], daCoursesSem: '', daError: null }
        : {}),
    }));
  },

  fetchDASemesters: async (network: VTOPNetwork, force = false) => {
    const { status } = get();
    if (status === 'Demo Mode Active') {
      set({
        daSemesters: [
          { id: 'demo', label: 'Fall Semester 2026-27', isLatest: true },
        ],
        daSelectedSem: 'demo',
      });
      await get().fetchDACourses(network, 'demo');
      return;
    }

    set({ daLoading: true, daError: null });
    let startedCoursesFetch = false;
    try {
      const html = await network.getDASemesters(force);
      const sems = typeof html === 'string' ? parseDASemesters(html) : html;
      set({ daSemesters: sems });
      if (sems.length > 0) {
        const remembered = get().daSelectedSem;
        const validRemembered =
          Boolean(remembered) && sems.some((sem) => sem.id === remembered);
        const targetSem = validRemembered
          ? remembered
          : latestDASemId(sems) || sems[0].id;
        if (!validRemembered) {
          // A remembered id from a past VTOP term has no courses to fetch.
          get().setDaSelectedSem(targetSem);
        }
        if (
          !validRemembered ||
          get().daCoursesSem !== targetSem ||
          get().daCourses.length === 0
        ) {
          startedCoursesFetch = true;
          await get().fetchDACourses(network, targetSem, force);
        }
      }
    } catch (e: any) {
      if (e.message !== 'OFFLINE_CACHE_MISS') {
        set({ daError: e.message || 'Failed to fetch DA semesters' });
      } else {
        set({ status: 'Offline - Not Synced' });
      }
    } finally {
      if (!startedCoursesFetch) set({ daLoading: false });
    }
  },

  fetchDACourses: async (
    network: VTOPNetwork,
    semesterId: string,
    force = false,
  ) => {
    const { status } = get();
    if (status === 'Demo Mode Active') {
      set({
        daCoursesSem: semesterId,
        daCourses: [
          {
            classId: '123',
            code: 'CS101',
            title: 'Problem Solving and Programming',
            type: 'TH',
            faculty: 'Dr. Demo',
          },
        ],
      });
      return;
    }

    // A later switch or refresh owns the course list from here on.
    const generation = get().daCoursesGeneration + 1;
    set({ daLoading: true, daError: null, daCoursesGeneration: generation });
    try {
      const latestId = latestDASemId(get().daSemesters);
      const isPastSemester = Boolean(latestId && semesterId !== latestId);
      const html = await network.getDACourses(
        semesterId,
        force,
        isPastSemester,
      );
      const courses = typeof html === 'string' ? parseDACourses(html) : html;
      if (get().daCoursesGeneration !== generation) return;
      set({ daCourses: courses, daCoursesSem: semesterId });
    } catch (e: any) {
      if (get().daCoursesGeneration !== generation) return;
      if (e.message !== 'OFFLINE_CACHE_MISS') {
        set({ daError: e.message || 'Failed to fetch DA courses' });
      } else {
        set({ status: 'Offline - Not Synced' });
      }
    } finally {
      if (get().daCoursesGeneration === generation) {
        set({ daLoading: false });
      }
    }
  },

  fetchDAAssignments: async (
    network: VTOPNetwork,
    classId: string,
    force = false,
    background = false,
  ) => {
    const { status } = get();
    if (status === 'Demo Mode Active') return;

    if (!background) set({ daLoading: true, daError: null });
    try {
      // Find which semester this course belongs to
      const latestId = latestDASemId(get().daSemesters);
      const isPastSemester = Boolean(
        latestId && get().daSelectedSem !== latestId,
      );

      const html = await network.getDAForCourse(classId, force, isPastSemester);
      const assignments =
        typeof html === 'string' ? parseDAAssignments(html) : html;
      set((state) => ({
        daAssignments: {
          ...state.daAssignments,
          [classId]: assignments,
        },
      }));
    } catch (e: any) {
      if (e.message !== 'OFFLINE_CACHE_MISS') {
        if (!background) {
          set({ daError: e.message || 'Failed to fetch assignments' });
        }
      } else if (!background) {
        set({ status: 'Offline - Not Synced' });
      }
    } finally {
      if (!background) set({ daLoading: false });
    }
  },
});
