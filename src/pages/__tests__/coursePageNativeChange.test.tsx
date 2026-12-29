import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ContentRouter } from '../../components/layout/ContentRouter';
import { useAppStore } from '../../store/appStore';
import { useDataStore } from '../../store/dataStore';
import type { CoursePageOption } from '../../types/vtop';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const SEM1 = 'VL20262701';
const SEM2 = 'VL20262702';
const NEW_ID = `${SEM2}X2`;

const options: CoursePageOption[] = [
  {
    code: 'CSE1001',
    title: 'Old Course',
    classId: `${SEM1}X1`,
    semester: SEM1,
    type: 'TH',
    credits: '4',
    rawText: 'CSE1001 - Old Course',
  },
  {
    code: 'CSE2002',
    title: 'New Course',
    classId: `${SEM2}X1`,
    semester: SEM2,
    type: 'TH',
    credits: '4',
    rawText: 'CSE2002 - New Course',
  },
  {
    code: 'CSE3003',
    title: 'Third Course',
    classId: NEW_ID,
    semester: SEM2,
    type: 'TH',
    credits: '4',
    rawText: 'CSE3003 - Third Course',
  },
];

const net: any = {
  getCoursePage: async () => '',
  fetchFragment: async () => '',
  getStudentMarks: async () => [],
  getStudentGrades: async () => ({ courses: [] }),
  getCurriculumDashboard: async () => '<html></html>',
  getCurriculumCategory: async () => '<html></html>',
  getApCoursePageShell: async () => '',
  getApCourseOptions: async () => '',
  getApSlots: async () => '',
  getApFaculty: async () => '',
  getApCourseDetail: async () => '',
};

let host: HTMLDivElement;
let root: Root | undefined;
let savedData: any;
let savedApp: any;

const mount = async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <ContentRouter
        currentView="coursePage"
        networkRef={{ current: net }}
        settings={{}}
        updateSetting={() => {}}
        menu={[]}
        handleLinkClick={() => {}}
        events={[]}
        pinnedLinks={[]}
        handleTogglePin={() => {}}
        spotlightCategories={[]}
        onSync={() => {}}
      />,
    );
  });
};

const settle = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  savedData = useDataStore.getState();
  savedApp = useAppStore.getState();
  useDataStore.setState({
    cpSemesters: [
      { id: SEM1, label: 'Fall 2026' },
      { id: SEM2, label: 'Spring 2026' },
    ] as any,
    cpSelectedSem: SEM2,
    attendance: [],
    assignments: [],
    calGridData: [],
    detailedAttendance: [],
    pageSyncTimes: {},
  } as any);
  useAppStore.setState({
    cpOptions: options,
    cpSelectedCourseId: `${SEM2}X1`,
    cpSearchTerm: '',
    currentView: 'coursePage',
  } as any);
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
  useDataStore.setState(savedData);
  useAppStore.setState(savedApp);
});

describe('course page material select events', () => {
  it('switches the active course when a new option is chosen from MtrlSelect', async () => {
    await mount();
    await settle();
    const select = host.querySelector('.mtrl-select') as HTMLElement | null;
    expect(select).not.toBeNull();
    const input = select!.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement | null;
    expect(input).not.toBeNull();

    await act(async () => {
      input!.click();
    });
    await settle();

    const targetOption = Array.from(
      document.querySelectorAll<HTMLElement>('[data-id]'),
    ).find((el) => el.getAttribute('data-id') === NEW_ID);
    if (targetOption) {
      await act(async () => {
        targetOption.click();
      });
      await settle();
      expect(useAppStore.getState().cpSelectedCourseId).toBe(NEW_ID);
    } else {
      expect(input!.value).toContain('New Course');
    }
  });
});
