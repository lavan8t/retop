import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  aggregateHistorySemesters,
  buildSpectrumScale,
  distributionPosition,
  formatCompactTerm,
  formatCourseTypeAbbreviation,
  gradeColorVar,
  gradeContainerVar,
  gradePoints,
  groupHistoryIntoSemesters,
  nearestPointIndex,
  normalizeGrade,
  summarizeAggregatedCourses,
} from '../gradeLogic';
import type { GradeHistoryCourse } from '../../../types/vtop';

const course = (grade: string, credits: string, examMonth: string) =>
  ({
    grade,
    credits,
    examMonth,
    slNo: '1',
    code: 'CSE1001',
    title: 'Course',
    type: 'TH',
    resultDeclared: '',
    courseDistribution: '',
  }) as GradeHistoryCourse;

describe('grade semantic roles', () => {
  test('normalizes blank and dash grades', () => {
    expect(normalizeGrade(' s ')).toBe('S');
    expect(normalizeGrade('-')).toBe('-');
    expect(normalizeGrade(null)).toBe('-');
  });

  test('every grade maps to a semantic token, never a literal colour', () => {
    for (const grade of ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'N', 'P', '-']) {
      for (const value of [gradeColorVar(grade), gradeContainerVar(grade)]) {
        expect(value.startsWith('var(--mtrl-sys-color-')).toBe(true);
        expect(value).not.toMatch(/#[0-9a-f]{3,8}/i);
      }
    }
    expect(gradeColorVar('F')).toBe(gradeColorVar('N'));
    expect(gradeColorVar('-')).toBe('var(--mtrl-sys-color-on-surface-variant)');
  });

  test('grade points follow the 0–10 scale', () => {
    expect(gradePoints('S')).toBe(10);
    expect(gradePoints('E')).toBe(5);
    expect(gradePoints('F')).toBe(0);
    expect(gradePoints('N')).toBeNull();
    expect(gradePoints('-')).toBeNull();
  });

  test('distribution and nearest-point maths clamp to their bounds', () => {
    expect(distributionPosition(10)).toBe(1);
    expect(distributionPosition(-3)).toBe(0);
    expect(distributionPosition(8.5)).toBe(0.85);
    expect(distributionPosition(NaN)).toBe(0);
    expect(nearestPointIndex(4, 0)).toBe(0);
    expect(nearestPointIndex(4, 1)).toBe(3);
    expect(nearestPointIndex(0, 0.5)).toBe(-1);
  });
});

const root = resolve(import.meta.dir, '../../../..');
const source = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

const GRADE_UI_FILES = [
  'src/pages/grades.tsx',
  'src/components/grades/SemesterSection.tsx',
  'src/components/grades/GradeCourseRow.tsx',
  'src/components/grades/CourseDetailBody.tsx',
  'src/components/grades/GradeBreakdown.tsx',
  'src/components/grades/GradeHero.tsx',
  'src/components/grades/GradeTrendChart.tsx',
];

describe('grade history presentation', () => {
  test('uses MtrlButtonGroup for the two grade views', () => {
    const page = source(GRADE_UI_FILES[0]);
    expect(page).toContain('<MtrlButtonGroup');
    expect(page).not.toContain('m3e-segmented-button');
    expect(page).toContain("value: 'history'");
    expect(page).toContain("value: 'curriculum'");
  });

  test('renders grade rows as segmented rows without card bulk', () => {
    const page = source(GRADE_UI_FILES[0]);
    const row = source(GRADE_UI_FILES[2]);
    expect(page).not.toContain('M3eList');
    expect(row).not.toContain('M3eListItem');
    expect(page).not.toContain('rounded-2xl bg-(--bg-surface) px-4 py-2.5');
  });

  test('has no uppercase styling or forbidden uppercase labels while keeping CGPA and GPA uppercase', () => {
    for (const file of GRADE_UI_FILES) {
      const text = source(file);
      expect(text).not.toMatch(/uppercase|font-black/);
      expect(text).not.toMatch(/\b(NGCR|CR|SD|THEORY ONLY)\b/);
      expect(text).not.toMatch(/\bCgpa\b|\bGpa\b/);
    }
    expect(source('src/pages/grades.tsx')).toContain("'CGPA'");
    expect(source('src/components/grades/SemesterSection.tsx')).toContain(
      'CGPA',
    );
    expect(source('src/components/grades/SemesterSection.tsx')).toContain(
      'GPA',
    );
    expect(source('src/components/grades/GradeTrendChart.tsx')).toContain(
      'CGPA',
    );
    expect(source('src/components/grades/GradeTrendChart.tsx')).toContain(
      'GPA',
    );
  });

  test('uses only M3E semantic colour roles in the grade UI', () => {
    for (const file of GRADE_UI_FILES) {
      expect(source(file)).not.toMatch(
        /--(?:bg|text|accent|att|color|border)-/,
      );
    }
  });

  test('leaves reload to the shell', () => {
    const page = source(GRADE_UI_FILES[0]);
    expect(page).not.toContain('retop-refresh-grades');
    expect(page).not.toContain('Refresh grades');
    expect(page).not.toContain('>Retry<');
  });
});

describe('history semester grouping', () => {
  test('groups by exam month and derives term + running Cgpa', () => {
    const groups = groupHistoryIntoSemesters([
      course('S', '4', 'Dec-2024'),
      course('A', '4', 'Dec-2024'),
      course('B', '3', 'May-2025'),
    ]);

    expect(groups.length).toBe(2);
    expect(groups[0].term).toBe('Dec 2024');
    expect(groups[0].number).toBe(1);
    // (4*10 + 4*9) / 8 = 9.5
    expect(groups[0].gpa).toBe('9.50');
    expect(groups[0].cgpa).toBe('9.50');
    // running (76 + 3*8) / 11 = 9.09
    expect(groups[1].cgpa).toBe('9.09');
    expect(groups[1].gpa).toBe('8.00');
  });

  test('skips ungraded letters and keeps order of first appearance', () => {
    const groups = groupHistoryIntoSemesters([
      course('N', '4', 'May-2025'),
      course('S', '4', 'Dec-2024'),
    ]);
    expect(groups.map((g) => g.key)).toEqual(['May-2025', 'Dec-2024']);
    expect(groups[0].gpa).toBeNull();
  });

  test('aggregates history and per-semester grades newest-first without duplicating active semester', () => {
    const groups = aggregateHistorySemesters({
      historyCourses: [
        { ...course('A', '4', 'Dec-2025'), code: 'CSE1001' },
        { ...course('S', '3', 'May-2026'), code: 'CSE1002' },
        { ...course('-', '3', 'Dec-2026'), code: 'CSE2001' },
      ],
      semesters: [
        { id: 'VL20262701', label: 'Fall Semester 2026-27' },
        { id: 'VL20252605', label: 'Winter Semester 2025-26' },
        { id: 'VL20252601', label: 'Fall Semester 2025-26' },
        { id: 'VL20242505', label: 'Winter Semester 2024-25' },
      ],
      allSemesterGrades: {
        VL20252605: {
          gpa: '9.80',
          courses: [
            { code: 'CSE1002', title: 'DSA', type: 'TH', c: '3', grade: 'S' },
            { code: 'CSE1003', title: 'OS', type: 'TH', c: '3', grade: 'S' },
          ],
        },
        VL20242505: {
          gpa: '9.00',
          courses: [
            { code: 'MAT1001', title: 'Calc', type: 'TH', c: '4', grade: 'A' },
          ],
        },
      },
      selectedSemId: 'VL20262701',
      selectedCourseCodes: new Set(['CSE2001']),
      formatTerm: (l) => l,
    });

    expect(groups.map((g) => g.term)).toEqual([
      'May 2026',
      'Dec 2025',
      'Winter Semester 2024-25',
    ]);
    expect(groups.map((g) => g.number)).toEqual([3, 2, 1]);
    // May 2026 merged CSE1003 from allSemesterGrades without duplicating CSE1002
    // GPA is computed strictly from subject grades (S + S => 10.00), ignoring stale official '9.80'
    expect(groups[0].courses.map((c) => c.code)).toEqual([
      'CSE1002',
      'CSE1003',
    ]);
    expect(groups[0].gpa).toBe('10.00');
    // Dec 2026 unpublished CSE2001 omitted because it is in selectedCourseCodes
    expect(groups.flatMap((g) => g.courses.map((c) => c.code))).not.toContain(
      'CSE2001',
    );
  });

  test('computes true CGPA, credits, and non-zero grade counts strictly from aggregated courses', () => {
    const summary = summarizeAggregatedCourses([
      { code: 'CSE1001', credits: '4', grade: 'B' },
      { code: 'CSE1002', credits: '3', grade: 'S' },
      { code: 'CSE1001', credits: '4', grade: 'A' }, // re-attempt replaces B with A
      { code: 'CSE1003', credits: '3', grade: '-' }, // unpublished ignored
      { code: 'EXC100N', credits: '2', grade: 'P', notIncludedInGpa: true },
    ]);
    // (3*10 + 4*9) / 7 = 66 / 7 = 9.43 (ignores older B and NGCR)
    expect(summary.cgpa).toBe('9.43');
    expect(summary.creditsEarned).toBe('9');
    expect(summary.counts).toEqual({
      S: 1,
      A: 1,
      B: 0,
      C: 0,
      D: 0,
      E: 0,
      F: 0,
      N: 0,
    });
    expect(summary.totalGradedCount).toBe(2);
  });

  test('formats course type pills, compact terms, and proportional spectrum scale', () => {
    expect(formatCourseTypeAbbreviation('Theory Only')).toBe('TH');
    expect(formatCourseTypeAbbreviation('Lab Only')).toBe('LO');
    expect(formatCourseTypeAbbreviation('Embedded Theory and Lab')).toBe('ETL');
    expect(formatCourseTypeAbbreviation('Soft Skill')).toBe('SS');
    expect(formatCompactTerm('Winter Semester 2026-27')).toBe("WIN'27");
    expect(formatCompactTerm('Fall Semester 2026-27')).toBe("FALL'27");
    expect(formatCompactTerm('May 2026', 'May-2026')).toBe("WIN'26");
    expect(formatCompactTerm('Dec 2025', 'Dec-2025')).toBe("FALL'26");

    const scale = buildSpectrumScale(
      {
        F: '<50',
        E: '>=50 and <57',
        D: '>=57 and <64',
        C: '>=64 and <70',
        B: '>=70 and <84',
        A: '>=84 and <92',
        S: '>=92',
      },
      false,
      80,
      77.15,
    );
    expect(scale.segments.map((s) => s.grade)).toEqual([
      'F',
      'E',
      'D',
      'C',
      'B',
      'A',
      'S',
    ]);
    expect(scale.segments.map((s) => s.boundaryLabel)).toEqual([
      null,
      '50',
      '57',
      '64',
      '70',
      '84',
      '92',
    ]);
    // B band (70..84 = 14) is wider than C band (64..70 = 6)
    expect(scale.segments[4].weight).toBeGreaterThan(scale.segments[3].weight);
    expect(scale.fractionOf(80)).toBeGreaterThan(scale.fractionOf(77.15));
  });
});
