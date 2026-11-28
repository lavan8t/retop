import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
// dataStore must evaluate first: dashboardSlice -> dashboardInterceptor -> dataStore.
import '../../store/dataStore';
import { createDashboardSlice } from '../slices/dashboardSlice';
import { setCachedData, scopedCacheKey } from '../../utils/cache';
import { writeLastCoursePageSemester } from '../../utils/coursePageSemester';
import { scopedPreferenceKey } from '../../utils/attendanceSemester';

const ACCOUNT = '21BCE0001';
const NEW_SEM = 'VL20262701';
const PAST_SEM = 'VL20252401';

const semHtml = (ids: string[]) =>
  `<select id="semesterSubId">${ids
    .map((id) => `<option value="${id}">${id}</option>`)
    .join('')}</select>`;

const makeSlice = () => {
  let state: Record<string, any> = {};
  const set = (partial: any) => {
    state = {
      ...state,
      ...(typeof partial === 'function' ? partial(state) : partial),
    };
  };
  const get = () => state;
  const slice = createDashboardSlice(set as any, get as any, {} as any);
  state = {
    ...(slice as Record<string, any>),
    loadTimetable: async () => {},
  };
  return { getState: () => state, fetchDashboardData: slice.fetchDashboardData };
};

describe('dashboard course page semester sync', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('retop_active_user', ACCOUNT);
    (window as any).__RETOP_OFFLINE__ = true;
    await setCachedData(
      scopedCacheKey('tt_semester_list', ACCOUNT),
      semHtml([NEW_SEM, PAST_SEM]),
    );
    await setCachedData(
      scopedCacheKey('cal_semester_list', ACCOUNT),
      semHtml([NEW_SEM, PAST_SEM]),
    );
  });

  afterEach(() => {
    (window as any).__RETOP_OFFLINE__ = false;
  });

  it('restores a valid persisted choice before applying the default', async () => {
    writeLastCoursePageSemester(PAST_SEM, ACCOUNT);
    const slice = makeSlice();

    await slice.fetchDashboardData({} as any, 'csrf', ACCOUNT);

    expect(slice.getState().ttSelectedSem).toBe(NEW_SEM);
    expect(slice.getState().cpSelectedSem).toBe(PAST_SEM);
  });

  it('does not overwrite the persisted choice on a later sync', async () => {
    writeLastCoursePageSemester(PAST_SEM, ACCOUNT);
    const slice = makeSlice();
    await slice.fetchDashboardData({} as any, 'csrf', ACCOUNT);
    expect(slice.getState().cpSelectedSem).toBe(PAST_SEM);

    // A later sync still offers the past semester but defaults to the newest.
    localStorage.setItem(
      scopedPreferenceKey('retop-tt-selected-sem'),
      NEW_SEM,
    );
    await slice.fetchDashboardData({} as any, 'csrf', ACCOUNT);

    expect(slice.getState().ttSelectedSem).toBe(NEW_SEM);
    expect(slice.getState().cpSelectedSem).toBe(PAST_SEM);
    expect(localStorage.getItem(`retop_cp_sem_${ACCOUNT}`)).toBe(PAST_SEM);
  });

  it('falls back to the default when the persisted semester is unknown', async () => {
    writeLastCoursePageSemester('VL19990000', ACCOUNT);
    const slice = makeSlice();

    await slice.fetchDashboardData({} as any, 'csrf', ACCOUNT);

    expect(slice.getState().cpSelectedSem).toBe(NEW_SEM);
  });
});
