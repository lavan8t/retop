import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { TopBar } from '../TopBar';
import { ContentRouter } from '../ContentRouter';
import { useAppStore } from '../../../store/appStore';
import { useDataStore } from '../../../store/dataStore';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const SEM1 = 'VL20262701';
const SEM2 = 'VL20262702';
const semesters = [
  { id: SEM1, label: 'Fall Semester 2026-27' },
  { id: SEM2, label: 'Spring Semester 2026-27' },
];

import type { CoursePageOption } from '../../../types/vtop';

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
];

// The consolidated endpoint can answer with only the current semester; the
// all-semesters dropdown is already in cpOptions and must survive a switch.
const currentSemHtml = `<select id="courseId"><option value="a" data-courseid="${SEM1}X1" data-semestr="${SEM1}" data-crstype="TH">0 - CSE1001 - Old Course - 4</option></select>`;

let getCoursePageCalls = 0;
const net: any = {
  getCoursePage: async () => {
    getCoursePageCalls++;
    return currentSemHtml;
  },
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
let root: Root;
let savedData: any;
let savedApp: any;

beforeEach(() => {
  getCoursePageCalls = 0;
  savedData = useDataStore.getState();
  savedApp = useAppStore.getState();
  useDataStore.setState({
    ttSemesters: semesters as any,
    cpSemesters: semesters as any,
    cpSelectedSem: SEM1,
    ttSelectedSem: SEM1,
    ttCourses: [],
    attendance: [],
    assignments: [],
    calGridData: [],
    detailedAttendance: [],
    pageSyncTimes: {},
  } as any);
  useAppStore.setState({
    cpOptions: options,
    cpSelectedCourseId: `${SEM1}X1`,
    cpSearchTerm: '',
    currentView: 'coursePage',
  } as any);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  useDataStore.setState(savedData);
  useAppStore.setState(savedApp);
  (window as any).happyDOM.setURL('https://vtop.vit.ac.in/');
});

const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

describe('course page semester switch (UI)', () => {
  it('keeps the all-semesters list and immediately shows the new semester course', async () => {
    await act(async () => {
      root.render(
        <>
          <TopBar
            currentView="coursePage"
            contentTitle="Course Page"
            handleLinkClick={() => {}}
            setCurrentView={() => {}}
            pinnedLinks={[]}
            network={net}
          />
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
          />
        </>,
      );
    });
    await flush();
    expect(host.textContent).toContain('Old Course');

    const semInput = host.querySelector(
      '.topbar-semester input[role="combobox"]',
    ) as HTMLInputElement | null;
    expect(semInput).not.toBeNull();
    await act(async () => {
      useDataStore.getState().setCpSelectedSem(SEM2);
    });
    await flush();

    expect(useDataStore.getState().cpSelectedSem).toBe(SEM2);
    expect(getCoursePageCalls).toBe(0);
    expect(useAppStore.getState().cpOptions.map((o) => o.semester)).toEqual([
      SEM1,
      SEM2,
    ]);
    expect(useAppStore.getState().cpSelectedCourseId).toBe(`${SEM2}X1`);
    expect(host.textContent).toContain('New Course');
    expect(host.textContent).not.toContain(
      'No courses found for this semester',
    );
  });
});
