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
  getStudentMarks: async () => '',
} as unknown as VTOPNetwork;

const publishedCgpa = {
  creditsRegistered: '120',
  creditsEarned: '94',
  cgpa: '8.62',
  s: '0',
  a: '0',
  b: '0',
  c: '0',
  d: '0',
  e: '0',
  f: '0',
  n: '0',
};

const mixedNetwork = {
  ...network,
  getStudentGradeHistory: async () => ({
    cgpa: publishedCgpa,
    courses: [
      {
        code: 'CSE1002',
        title: 'Published Course',
        type: 'TH',
        credits: '3',
        grade: 'S',
        examMonth: 'May-2026',
        resultDeclared: 'Jun-2026',
        courseDistribution: '',
        slNo: '1',
      },
      {
        code: 'CSE1001',
        title: 'Problem Solving',
        type: 'TH',
        credits: '3',
        grade: '-',
        examMonth: 'Dec-2026',
        resultDeclared: '',
        courseDistribution: '',
        slNo: '2',
      },
    ],
    curriculum: [],
    baskets: [],
  }),
} as unknown as VTOPNetwork;

let host: HTMLDivElement;
let root: Root | undefined;
let savedStore: ReturnType<typeof useDataStore.getState>;

const mount = async (pageNetwork: VTOPNetwork = network) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <GradesPage
        network={pageNetwork}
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

  it('omits the unpublished-grades banner cleanly', async () => {
    await mount();
    expect(host.textContent).not.toContain('Grades are not published');
    expect(host.querySelector('[role="status"]')).toBeNull();
  });

  it('computes CGPA strictly from aggregated subject grades, ignoring stale official VTOP CGPA', async () => {
    await mount(mixedNetwork);
    const text = host.textContent || '';
    // Only CSE1002 (S, 3cr) is graded in mixedNetwork -> 10.00, NOT stale 8.62
    expect(text).toContain('10.00');
    expect(text).not.toContain('8.62');
    expect(text).not.toContain('Grades are not published');
  });

  it('shows only non-zero grade breakdown entries derived from present courses inline', async () => {
    await mount(mixedNetwork);
    const breakdown = host.querySelector('[aria-label="Grade Breakdown"]');
    expect(breakdown).not.toBeNull();
    expect(breakdown!.textContent).toContain('S');
    expect(breakdown!.textContent).toContain('1');
    for (const absent of ['A', 'B', 'C', 'D', 'E', 'F', 'N']) {
      expect(breakdown!.textContent).not.toContain(absent);
    }
  });

  it('renders aggregated past semesters below the active semester without duplicating active courses', async () => {
    await mount(mixedNetwork);
    const text = host.textContent || '';
    expect(text).toContain("WIN'26");
    expect(text).toContain('Published Course');
    const activeOccurrences = (text.match(/Problem Solving/g) || []).length;
    expect(activeOccurrences).toBe(1);
  });

  it('renders a connected Material button group for the view toggle', async () => {
    await mount();
    const group = host.querySelector<HTMLElement>(
      '.mtrl-button-group--connected[role="group"]',
    );
    expect(group).not.toBeNull();
    expect(
      group!.querySelectorAll('button.mtrl-button-group__button'),
    ).toHaveLength(2);
  });

  it('keeps ungraded current-semester course pills empty instead of defaulting to N', async () => {
    await mount();
    const pill = host.querySelector<HTMLButtonElement>(
      'button[aria-haspopup="menu"]',
    );
    expect(pill).not.toBeNull();
    expect(pill!.getAttribute('aria-label')).toContain(
      'Select predicted grade',
    );
    expect(pill!.textContent?.replace('arrow_drop_down', '').trim()).toBe('');
  });

  it('portals GradeDetailDialog directly into #retop-root outside transformed ancestors', async () => {
    const outer = document.createElement('div');
    outer.id = 'retop-root';
    document.body.appendChild(outer);
    const transformed = document.createElement('div');
    transformed.style.transform = 'translateY(0%)';
    outer.appendChild(transformed);

    const prevShadow = (globalThis as any).__retopShadowRoot;
    const shadowHost = document.createElement('div');
    const shadow = shadowHost.attachShadow({ mode: 'closed' });
    const shadowRootDiv = document.createElement('div');
    shadowRootDiv.id = 'retop-root';
    shadow.appendChild(shadowRootDiv);
    const mountDiv = document.createElement('div');
    mountDiv.style.transform = 'translateY(0%)';
    shadowRootDiv.appendChild(mountDiv);
    document.body.appendChild(shadowHost);
    (globalThis as any).__retopShadowRoot = shadow;

    const r = createRoot(mountDiv);
    await act(async () => {
      r.render(
        <GradesPage
          network={mixedNetwork}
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
    const rowBtn =
      mountDiv.querySelector<HTMLButtonElement>('#grades-course-0')!;
    await act(async () => {
      rowBtn.click();
    });
    // Dialog must sit directly under shadowRootDiv, NOT inside transformed mountDiv.
    const dialog = shadowRootDiv.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(mountDiv.querySelector('[role="dialog"]')).toBeNull();

    await act(async () => r.unmount());
    shadowHost.remove();
    outer.remove();
    (globalThis as any).__retopShadowRoot = prevShadow;
  });
});
