import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useCoursePageData } from '../useCoursePage';
import { useDataStore } from '../../store/dataStore';
import { VTOPNetwork } from '../../utils/network';
import type { CoursePageOption, TimetableCourse } from '../../types/vtop';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const OLD_SEM = 'VL20262701';
const NEW_SEM = 'VL20262702';
const AP_OLD_SEM = 'AP2026273';
const AP_NEW_SEM = 'AP2026272';

const ttCourse: TimetableCourse = {
  code: 'CSE1001',
  title: 'Course One',
  type: 'TH',
  credits: '4',
  category: 'Core',
  slot: 'A1',
  venue: 'Room 1',
  faculty: 'Dr X',
  classId: `${OLD_SEM}X1`,
  status: 'Registered',
};

const optionFor = (sem: string): CoursePageOption => ({
  code: 'CSE1001',
  title: 'Course One',
  classId: `${sem}X1`,
  semester: sem,
  type: 'TH',
  credits: '4',
  rawText: 'CSE1001 - Course One',
});

const coursePageHtml = (sem: string) =>
  `<select id="courseId"><option value="x" data-courseid="${sem}X1" data-semestr="${sem}" data-crstype="TH">0 - CSE1001 - Course One - 4</option></select>`;

// The consolidated VTOP page carries every semester in one dropdown.
const allSemHtml = `<select id="courseId">
  <option value="a" data-courseid="${OLD_SEM}X1" data-semestr="${OLD_SEM}" data-crstype="TH">0 - CSE1001 - Old - 4</option>
  <option value="b" data-courseid="${NEW_SEM}X1" data-semestr="${NEW_SEM}" data-crstype="TH">1 - CSE2002 - New - 4</option>
</select>`;

type MockNetwork = {
  getCoursePage: (sem?: string) => Promise<string>;
  fetchFragment: (
    url: string,
    body?: Record<string, string>,
  ) => Promise<string>;
  getApCoursePageShell: () => Promise<string>;
  getApCourseOptions: (sem: string) => Promise<string>;
};

const makeNetwork = (overrides: Partial<MockNetwork> = {}): VTOPNetwork =>
  ({
    getCoursePage: async () => '',
    fetchFragment: async () => '',
    getApCoursePageShell: async () => '',
    getApCourseOptions: async () => '',
    getStudentMarks: async () => [],
    getStudentGrades: async () => ({ courses: [] }),
    getApSlots: async () => '',
    getApFaculty: async () => '',
    getApCourseDetail: async () => '',
    ...overrides,
  }) as unknown as VTOPNetwork;

type Controller = {
  sem: string;
  options: CoursePageOption[];
  selected: string;
  setSem: (sem: string) => void;
  setOptions: (opts: CoursePageOption[]) => void;
  setSelected: (id: string) => void;
};

function Harness({
  network,
  sem,
  options,
  selected,
  controller,
}: {
  network: VTOPNetwork;
  sem: string;
  options: CoursePageOption[];
  selected: string;
  controller: { current: Controller | null };
}) {
  const [currentSem, setSem] = useState(sem);
  const [cpOptions, setOptions] = useState(options);
  const [selectedId, setSelected] = useState(selected);
  controller.current = {
    sem: currentSem,
    options: cpOptions,
    selected: selectedId,
    setSem,
    setOptions,
    setSelected,
  };
  useCoursePageData(
    network,
    cpOptions,
    setOptions,
    currentSem,
    selectedId,
    setSelected,
    '',
    'date',
  );
  return null;
}

let host: HTMLDivElement;
let root: Root | undefined;
const controller: { current: Controller | null } = { current: null };
let savedStore: Partial<ReturnType<typeof useDataStore.getState>>;

const render = async (
  network: VTOPNetwork,
  sem: string,
  opts: CoursePageOption[],
  selected: string,
) => {
  await act(async () => {
    root!.render(
      <Harness
        network={network}
        sem={sem}
        options={opts}
        selected={selected}
        controller={controller}
      />,
    );
  });
  await flush();
};

const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

/** TopBar keeps the all-semesters list and clears only the selected course id. */
const switchSem = async (sem: string) => {
  await act(async () => {
    controller.current!.setSelected('');
    controller.current!.setSem(sem);
  });
  await flush();
};

beforeEach(() => {
  savedStore = useDataStore.getState();
  useDataStore.setState({
    ttSelectedSem: OLD_SEM,
    ttCourses: [ttCourse],
    calGridData: [],
    detailedAttendance: [],
    attendance: [],
    assignments: [],
    ttSemesters: [],
  });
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
  (window as any).happyDOM.setURL('https://vtop.vit.ac.in/');
});

describe('course page semester propagation', () => {
  it('loads the all-semester list without a semester argument and does not refetch on switch', async () => {
    const calls: (string | undefined)[] = [];
    const network = makeNetwork({
      getCoursePage: async (sem) => {
        calls.push(sem);
        return coursePageHtml(OLD_SEM);
      },
    });
    await render(network, OLD_SEM, [], '');

    expect(calls).toEqual([undefined]);

    await switchSem(NEW_SEM);

    expect(calls).toEqual([undefined]);
    expect(controller.current!.options.map((o) => o.semester)).toEqual([
      OLD_SEM,
    ]);
    expect(controller.current!.selected).toBe('');
  });

  it('selects the new semester course immediately from an all-semester list', async () => {
    const network = makeNetwork({ getCoursePage: async () => allSemHtml });
    await render(network, OLD_SEM, [], '');

    expect(controller.current!.options.map((o) => o.semester)).toEqual([
      OLD_SEM,
      NEW_SEM,
    ]);
    expect(controller.current!.selected).toBe(`${OLD_SEM}X1`);

    await switchSem(NEW_SEM);

    expect(controller.current!.selected).toBe(`${NEW_SEM}X1`);
    expect(controller.current!.options.map((o) => o.semester)).toContain(
      NEW_SEM,
    );
    expect(controller.current!.options.map((o) => o.semester)).toContain(
      OLD_SEM,
    );
  });

  it('never relabels timetable courses when the new semester has no options', async () => {
    const network = makeNetwork({ getCoursePage: async () => '<html></html>' });
    await render(network, OLD_SEM, [optionFor(OLD_SEM)], `${OLD_SEM}X1`);

    await switchSem(NEW_SEM);

    expect(controller.current!.options).toEqual([optionFor(OLD_SEM)]);
    expect(controller.current!.selected).toBe('');
  });

  it('does not relabel current-semester timetable courses on the AP fallback', async () => {
    (window as any).happyDOM.setURL('https://vtop.vitap.ac.in/');
    useDataStore.setState({
      ttSelectedSem: AP_OLD_SEM,
      ttCourses: [{ ...ttCourse, classId: `${AP_OLD_SEM}X1` }],
    });
    const network = makeNetwork({
      getApCoursePageShell: async () =>
        `<select id="semesterSubId"><option value="${AP_OLD_SEM}">old</option><option value="${AP_NEW_SEM}" selected>new</option></select>`,
      getApCourseOptions: async () => '<html></html>',
    });
    await render(
      network,
      AP_OLD_SEM,
      [optionFor(AP_OLD_SEM)],
      `${AP_OLD_SEM}X1`,
    );

    await switchSem(AP_NEW_SEM);

    expect(controller.current!.options).toEqual([optionFor(AP_OLD_SEM)]);
    expect(controller.current!.selected).toBe('');
  });

  it('uses a single consolidated cache key and sends no semesterSubId', async () => {
    const net = new VTOPNetwork('csrf', 'reg');
    let key = '';
    let body = '';
    (net as any).fetchWithCache = (
      k: string,
      fetcher: () => Promise<string>,
    ) => {
      key = k;
      return fetcher();
    };
    (net as any).rateLimitedFetch = async (_url: string, init: any) => {
      body = init.body.toString();
      return { ok: true, text: async () => '<html></html>' };
    };

    expect(net.getCoursePage.length).toBe(0);
    await net.getCoursePage();
    expect(key).toBe('course_page_consolidated');
    expect(body).not.toContain('semesterSubId=');
  });
});
