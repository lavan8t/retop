import { beforeEach, describe, expect, it } from 'bun:test';
import { createTimetableSlice } from '../slices/timetableSlice';
import { scopedPreferenceKey } from '../../utils/attendanceSemester';

const ACCOUNT = '21BCE0001';
const PAST_SEM = 'VL20252401';
// scopedPreferenceKey reads the active account at call time.
const rememberedKey = () => scopedPreferenceKey('retop-tt-selected-sem');

const makeSlice = () => {
  let state: Record<string, any> = {};
  const set = (partial: any) => {
    state = {
      ...state,
      ...(typeof partial === 'function' ? partial(state) : partial),
    };
  };
  const get = () => state;
  state = createTimetableSlice(set as any, get as any, {} as any) as Record<
    string,
    any
  >;
  return { getState: get, loadTimetable: state.loadTimetable };
};

const network: any = {
  fetchWithCache: async () => '<html>data not available</html>',
};

describe('timetable semester persistence', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('retop_active_user', ACCOUNT);
  });

  it('remembers a semester chosen through loadTimetable', async () => {
    const { getState, loadTimetable } = makeSlice();

    await loadTimetable(network, 'csrf', ACCOUNT, PAST_SEM, true);

    expect(getState().ttSelectedSem).toBe(PAST_SEM);
    expect(localStorage.getItem(rememberedKey())).toBe(PAST_SEM);
  });

  it('keeps the choice when a later load uses that semester', async () => {
    const { loadTimetable } = makeSlice();
    await loadTimetable(network, 'csrf', ACCOUNT, PAST_SEM, true);
    localStorage.removeItem(rememberedKey());

    await loadTimetable(network, 'csrf', ACCOUNT, PAST_SEM);

    expect(localStorage.getItem(rememberedKey())).toBe(PAST_SEM);
  });
});
