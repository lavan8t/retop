import { beforeEach, describe, expect, it, mock } from 'bun:test';
import { createDASlice } from '../slices/daSlice';
import type { VTOPNetwork } from '../../utils/network';

const OLD_SEM = 'STALE_SEM';
const NEW_SEM = 'FALL26';

const makeSlice = () => {
  let state: Record<string, any> = {};
  const set = (partial: any) => {
    state = {
      ...state,
      ...(typeof partial === 'function' ? partial(state) : partial),
    };
  };
  const get = () => state;
  state = {
    ...(createDASlice(set as any, get as any, {} as any) as Record<
      string,
      any
    >),
  };
  return { getState: get, setState: set };
};

const network = {
  getDASemesters: async () => [{ id: NEW_SEM, label: 'Fall 2026' }],
} as unknown as VTOPNetwork;

describe('DA remembered semester', () => {
  beforeEach(() => localStorage.clear());

  it('falls back to the first new semester when the remembered id is stale', async () => {
    localStorage.setItem('retop-da-selected-sem', OLD_SEM);
    const { getState, setState } = makeSlice();
    const fetchDACourses = mock(async () => {});
    setState({ fetchDACourses });

    await getState().fetchDASemesters(network);

    expect(fetchDACourses).toHaveBeenCalledWith(network, NEW_SEM, false);
    expect(getState().daSelectedSem).toBe(NEW_SEM);
    expect(localStorage.getItem('retop-da-selected-sem')).toBe(NEW_SEM);
  });

  it('keeps a remembered id that is still offered and loads courses when none are cached in state', async () => {
    localStorage.setItem('retop-da-selected-sem', NEW_SEM);
    const { getState, setState } = makeSlice();
    const fetchDACourses = mock(async () => {});
    setState({ fetchDACourses });

    await getState().fetchDASemesters(network);

    expect(fetchDACourses).toHaveBeenCalledWith(network, NEW_SEM, false);
    expect(getState().daSelectedSem).toBe(NEW_SEM);
  });

  it('keeps a remembered id without refetching when courses for it are already loaded', async () => {
    localStorage.setItem('retop-da-selected-sem', NEW_SEM);
    const { getState, setState } = makeSlice();
    const fetchDACourses = mock(async () => {});
    setState({
      fetchDACourses,
      daCoursesSem: NEW_SEM,
      daCourses: [
        {
          classId: 'c1',
          code: 'CSE1001',
          title: 'Loaded Course',
          type: 'TH',
          faculty: 'Dr. A',
        },
      ],
    });

    await getState().fetchDASemesters(network);

    expect(fetchDACourses).not.toHaveBeenCalled();
    expect(getState().daSelectedSem).toBe(NEW_SEM);
  });
});
