import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useGradesData } from '../useGradesData';
import { useDataStore } from '../../store/dataStore';
import type { VTOPNetwork } from '../../utils/network';
import type {
  GradeAssessment,
  GradeCourse,
  GradesData,
} from '../../types/vtop';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const OLD_SEM = 'OLD_SEM';
const NEW_SEM = 'NEW_SEM';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const assessment = (title: string): GradeAssessment => ({
  title,
  maxMark: '10',
  weightage: '5',
  status: '',
  scoredMark: '',
  weightageMark: '',
});

const course = (
  courseId: string,
  assessments?: GradeAssessment[],
): GradeCourse => ({
  code: courseId,
  title: courseId,
  type: 'TH',
  credits: '3',
  l: '3',
  p: '0',
  j: '0',
  c: '3',
  gradingType: 'Core',
  grandTotal: '90',
  grade: 'S',
  courseId,
  notIncludedInGpa: false,
  ...(assessments ? { assessments } : {}),
});

const baseNetwork = (overrides: Record<string, (...args: any[]) => any>) =>
  ({
    getStudentGrades: async () => ({ gpa: '', courses: [] }),
    getStudentGradeHistory: async () => ({ cgpa: null, courses: [] }),
    fetchWithCache: async () => [],
    getGradeDetails: async () => ({}),
    ...overrides,
  }) as unknown as VTOPNetwork;

type Controller = {
  setSem: (sem: string) => void;
  data: ReturnType<typeof useGradesData>;
};
const controller: { current: Controller | null } = { current: null };

function Harness({ network, sem }: { network: VTOPNetwork; sem: string }) {
  const [semesters] = useState([
    { id: OLD_SEM, label: 'Old' },
    { id: NEW_SEM, label: 'New' },
  ]);
  const [selectedSem, setSelectedSem] = useState(sem);
  const data = useGradesData(
    network,
    semesters,
    () => {},
    selectedSem,
    setSelectedSem,
  );
  controller.current = { setSem: setSelectedSem, data };
  return null;
}

let host: HTMLDivElement;
let root: Root | undefined;
let savedStore: ReturnType<typeof useDataStore.getState>;

const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

const render = async (network: VTOPNetwork) => {
  await act(async () => {
    root!.render(<Harness network={network} sem={OLD_SEM} />);
  });
  await flush();
};

beforeEach(() => {
  savedStore = useDataStore.getState();
  useDataStore.setState({ status: 'Online', ttCourses: [] });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host.remove();
  root = undefined;
  controller.current = null;
  useDataStore.setState(savedStore);
});

describe('useGradesData request races', () => {
  it('keeps the newer semester grades when the stale request resolves last', async () => {
    const stale = deferred<GradesData>();
    const fresh = deferred<GradesData>();
    const network = baseNetwork({
      getStudentGrades: async (sem: string) =>
        sem === OLD_SEM ? stale.promise : fresh.promise,
    });
    await render(network);

    await act(async () => controller.current!.setSem(NEW_SEM));
    await flush();
    fresh.resolve({ gpa: 'fresh', courses: [] });
    await flush();
    stale.resolve({ gpa: 'stale', courses: [] });
    await flush();

    expect(controller.current!.data.gradesData?.gpa).toBe('fresh');
  });

  it('drops a spaced detail prefetch after the semester switches', async () => {
    const staleDetail = deferred<{ assessments: GradeAssessment[] }>();
    const network = baseNetwork({
      getStudentGrades: async (sem: string) => ({
        gpa: sem,
        courses: [
          sem === OLD_SEM
            ? course('shared')
            : course('shared', [assessment('Kept')]),
        ],
      }),
      getGradeDetails: async () => staleDetail.promise,
    });
    await render(network);

    await act(async () => controller.current!.setSem(NEW_SEM));
    await flush();
    staleDetail.resolve({ assessments: [assessment('Stale')] });
    await flush();

    const courses = controller.current!.data.gradesData!.courses;
    expect(courses).toHaveLength(1);
    expect(courses[0].assessments?.map((a) => a.title)).toEqual(['Kept']);
  });

  it('ignores the first course detail when a second course is opened', async () => {
    const staleDetail = deferred<{ assessments: GradeAssessment[] }>();
    const freshDetail = deferred<{ assessments: GradeAssessment[] }>();
    const network = baseNetwork({
      getGradeDetails: async (_sem: string, courseId: string) =>
        courseId === 'A' ? staleDetail.promise : freshDetail.promise,
    });
    await render(network);

    await act(async () => {
      controller.current!.data.handleToggleDetails(course('A'));
    });
    await act(async () => {
      controller.current!.data.handleToggleDetails(course('B'));
    });
    freshDetail.resolve({ assessments: [assessment('B')] });
    await flush();
    staleDetail.resolve({ assessments: [assessment('A')] });
    await flush();

    expect(controller.current!.data.expandedCourseId).toBe('B');
  });
});
