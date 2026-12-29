import { beforeEach, describe, expect, it } from 'bun:test';
import { createDASlice } from '../slices/daSlice';
import type { DACourse } from '../../parsers/digital-assignments';
import type { VTOPNetwork } from '../../utils/network';

const OLD_SEM = 'OLD_SEM';
const NEW_SEM = 'NEW_SEM';

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
};

const course = (classId: string): DACourse => ({
  classId,
  code: 'CS101',
  title: classId,
  type: 'TH',
  faculty: 'Dr X',
});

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

describe('DA course request races', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the newer semester courses when the stale request resolves last', async () => {
    const stale = deferred<DACourse[]>();
    const fresh = deferred<DACourse[]>();
    const network = {
      getDACourses: async (sem: string) =>
        sem === OLD_SEM ? stale.promise : fresh.promise,
    } as unknown as VTOPNetwork;
    const { getState, setState } = makeSlice();
    setState({
      status: 'Online',
      daSemesters: [{ id: OLD_SEM }, { id: NEW_SEM }],
    });

    getState().setDaSelectedSem(OLD_SEM);
    const oldRequest = getState().fetchDACourses(network, OLD_SEM);
    getState().setDaSelectedSem(NEW_SEM);
    const newRequest = getState().fetchDACourses(network, NEW_SEM);

    fresh.resolve([course('new-class')]);
    await newRequest;
    stale.resolve([course('old-class')]);
    await oldRequest;

    expect(getState().daCourses.map((c: DACourse) => c.classId)).toEqual([
      'new-class',
    ]);
    expect(getState().daLoading).toBe(false);
  });

  it('does not let an older refresh overwrite a newer one for the same semester', async () => {
    const stale = deferred<DACourse[]>();
    const fresh = deferred<DACourse[]>();
    const responses = [stale.promise, fresh.promise];
    const network = {
      getDACourses: async () => responses.shift()!,
    } as unknown as VTOPNetwork;
    const { getState } = makeSlice();

    const oldRequest = getState().fetchDACourses(network, NEW_SEM, true);
    const newRequest = getState().fetchDACourses(network, NEW_SEM, true);

    fresh.resolve([course('new-class')]);
    await newRequest;
    stale.resolve([course('old-class')]);
    await oldRequest;

    expect(getState().daCourses.map((c: DACourse) => c.classId)).toEqual([
      'new-class',
    ]);
  });
});
