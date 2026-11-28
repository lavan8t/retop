import { beforeEach, describe, expect, it } from 'bun:test';
import {
  coursePageSemesterKey,
  readLastCoursePageSemester,
  writeLastCoursePageSemester,
} from '../coursePageSemester';
import { createTimetableSlice } from '../../store/slices/timetableSlice';

const ACCOUNT_A = '21BCE0001';
const ACCOUNT_B = '21BCE0002';
const SEM_A = 'VL20262701';
const SEM_B = 'VL20262702';

const makeSlice = () => {
  let state: Record<string, any> = {};
  const set = (partial: any) => {
    state = {
      ...state,
      ...(typeof partial === 'function' ? partial(state) : partial),
    };
  };
  const get = () => state;
  const slice = createTimetableSlice(set as any, get as any, {} as any);
  state = { ...(slice as Record<string, any>) };
  return { slice, getState: () => state };
};

describe('course page semester persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('scopes the key by account and round-trips the last pick', () => {
    expect(coursePageSemesterKey(ACCOUNT_A)).toBe(
      `retop_cp_sem_${ACCOUNT_A}`,
    );
    expect(readLastCoursePageSemester(ACCOUNT_A)).toBeNull();
    writeLastCoursePageSemester(SEM_A, ACCOUNT_A);
    expect(readLastCoursePageSemester(ACCOUNT_A)).toBe(SEM_A);
    expect(readLastCoursePageSemester(ACCOUNT_B)).toBeNull();
  });

  it('ignores empty or oversized values', () => {
    writeLastCoursePageSemester('', ACCOUNT_A);
    writeLastCoursePageSemester('   ', ACCOUNT_A);
    writeLastCoursePageSemester('X'.repeat(65), ACCOUNT_A);
    expect(readLastCoursePageSemester(ACCOUNT_A)).toBeNull();

    localStorage.setItem(coursePageSemesterKey(ACCOUNT_A), '  ');
    expect(readLastCoursePageSemester(ACCOUNT_A)).toBeNull();
  });

  it('hydrates the store from the persisted value and persists setter writes', () => {
    localStorage.setItem('retop_active_user', ACCOUNT_A);
    writeLastCoursePageSemester(SEM_A, ACCOUNT_A);

    const first = makeSlice();
    expect(first.getState().cpSelectedSem).toBe(SEM_A);

    first.slice.setCpSelectedSem(SEM_B);
    expect(first.getState().cpSelectedSem).toBe(SEM_B);
    expect(localStorage.getItem(coursePageSemesterKey(ACCOUNT_A))).toBe(SEM_B);

    // A different signed-in account starts from its own preference, not this one.
    localStorage.setItem('retop_active_user', ACCOUNT_B);
    const second = makeSlice();
    expect(second.getState().cpSelectedSem).toBe('');
  });
});
