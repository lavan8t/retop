import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { GradesPage } from '../grades';
import { useDataStore } from '../../store/dataStore';
import type { VTOPNetwork } from '../../utils/network';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const unpublishedCourse = {
  code: 'CSE1001',
  title: 'Problem Solving',
  type: 'TH',
  credits: '3',
  l: '3',
  p: '0',
  j: '0',
  c: '3',
  gradingType: 'Core',
  grandTotal: '-',
  grade: '-',
  courseId: 'CSE1001',
  notIncludedInGpa: false,
  assessments: [],
};

const network = {
  getStudentGrades: async () => ({ gpa: '', courses: [unpublishedCourse] }),
  getStudentGradeHistory: async () => ({
    cgpa: null,
    courses: [
      {
        code: 'CSE1001',
        title: 'Problem Solving',
        type: 'TH',
        credits: '3',
        grade: '-',
        examMonth: 'Dec-2026',
        resultDeclared: '',
        courseDistribution: '',
        slNo: '1',
      },
    ],
    curriculum: [],
    baskets: [],
  }),
  fetchWithCache: async () => [],
  getGradeDetails: async () => ({}),
} as unknown as VTOPNetwork;

let host: HTMLDivElement;
let root: Root | undefined;
let savedStore: ReturnType<typeof useDataStore.getState>;

const mount = async () => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <GradesPage
        network={network}
        semesters={[{ id: 'FALL26', label: 'Fall 2026' }]}
        setSemesters={() => {}}
        selectedSem="FALL26"
        setSelectedSem={() => {}}
      />,
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
};

beforeEach(() => {
  savedStore = useDataStore.getState();
  useDataStore.setState({ status: 'Online', ttCourses: [] });
});

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
  useDataStore.setState(savedStore);
});

describe('unpublished grades presentation', () => {
  it('shows an em dash with an explanation instead of a fake 0.00 CGPA', async () => {
    await mount();
    const text = host.textContent || '';
    expect(text).toContain('—');
    expect(text).toContain('CGPA not published for this semester');
    expect(text).not.toContain('0.00');
  });

  it('explains rows whose grade is still a dash', async () => {
    await mount();
    expect(host.textContent).toContain('Grades are not published');
    expect(host.querySelector('[role="status"]')).not.toBeNull();
  });

  it('rounds only the outer corners of the connected view group', async () => {
    await mount();
    const group = host.querySelector<HTMLElement>(
      'm3e-button-group[variant="connected"]',
    )!;
    expect(
      group.style.getPropertyValue(
        '--m3e-connected-button-group-medium-inner-shape',
      ),
    ).toBe('0px');
    expect(
      group.style.getPropertyValue(
        '--m3e-connected-button-group-medium-inner-pressed-shape',
      ),
    ).toBe('0px');
  });
});
