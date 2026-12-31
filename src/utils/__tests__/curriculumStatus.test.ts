import { describe, expect, it } from 'bun:test';
import {
  deriveCategoryStatuses,
  isCreditRequirementMet,
  resolveCategoryCredits,
  type CategoryStatusInput,
} from '../../parsers/curriculum';
import type { CurriculumCategory, CurriculumCourse } from '../../types/vtop';

const categories: CurriculumCategory[] = [
  {
    id: 'PCB',
    title: 'Professional Core',
    credits: '12',
    maxCredits: '16',
    isCompleted: false,
  },
  {
    id: 'PE',
    title: 'Professional Elective',
    credits: '6',
    maxCredits: '6',
    isCompleted: true,
  },
];

function course(
  code: string,
  overrides: Partial<CurriculumCourse> = {},
): CurriculumCourse {
  return {
    sl: '1',
    code,
    title: `Course ${code}`,
    type: 'TH',
    credits: '4',
    l: '3',
    t: '0',
    p: '0',
    j: '0',
    basket: 'Core',
    ...overrides,
  };
}

function baseInput(
  overrides: Partial<CategoryStatusInput> = {},
): CategoryStatusInput {
  return {
    categories,
    coursesByCategory: {},
    failedCategoryIds: new Set(),
    loadingCategoryIds: new Set(),
    hideCompleted: false,
    completedCodes: new Set(),
    searchQuery: '',
    ...overrides,
  };
}

describe('deriveCategoryStatuses', () => {
  it('reports a real zero-course category as empty, never as a bare count', () => {
    const result = deriveCategoryStatuses(baseInput());
    expect(result.PCB).toEqual({ count: 0, status: 'empty' });
    expect(result.PE).toEqual({ count: 0, status: 'empty' });
  });

  it('reports a failed category as failed even when courses happen to exist', () => {
    const result = deriveCategoryStatuses(
      baseInput({
        coursesByCategory: { PCB: [course('CSE1001')] },
        failedCategoryIds: new Set(['PCB']),
      }),
    );
    expect(result.PCB.status).toBe('failed');
  });

  it('prioritises loading over other states', () => {
    const result = deriveCategoryStatuses(
      baseInput({
        loadingCategoryIds: new Set(['PCB']),
        failedCategoryIds: new Set(['PCB']),
      }),
    );
    expect(result.PCB.status).toBe('loading');
  });

  it('counts loaded courses and reports ready', () => {
    const result = deriveCategoryStatuses(
      baseInput({
        coursesByCategory: { PCB: [course('CSE1001'), course('CSE1002')] },
      }),
    );
    expect(result.PCB).toEqual({ count: 2, status: 'ready' });
  });

  it('hides completed courses and reports hidden-completed when nothing remains', () => {
    const result = deriveCategoryStatuses(
      baseInput({
        hideCompleted: true,
        coursesByCategory: {
          PCB: [
            course('CSE1001', { isCompleted: true }),
            course('CSE1002', { isCompleted: true }),
          ],
        },
      }),
    );
    expect(result.PCB.status).toBe('hidden-completed');
    expect(result.PCB.count).toBe(0);
  });

  it('honours the completed-code set from grade history when hiding', () => {
    const result = deriveCategoryStatuses(
      baseInput({
        hideCompleted: true,
        completedCodes: new Set(['CSE1001']),
        coursesByCategory: { PCB: [course('CSE1001')] },
      }),
    );
    expect(result.PCB.status).toBe('hidden-completed');
  });

  it('keeps ready status when some completed courses are hidden but others remain', () => {
    const result = deriveCategoryStatuses(
      baseInput({
        hideCompleted: true,
        completedCodes: new Set(['CSE1001']),
        coursesByCategory: { PCB: [course('CSE1001'), course('CSE1002')] },
      }),
    );
    expect(result.PCB).toEqual({ count: 1, status: 'ready' });
  });

  it('applies the search query before counting and reports empty for no matches', () => {
    const result = deriveCategoryStatuses(
      baseInput({
        searchQuery: 'graphs',
        coursesByCategory: { PCB: [course('CSE1001')] },
      }),
    );
    expect(result.PCB).toEqual({ count: 0, status: 'empty' });
  });
});

describe('resolveCategoryCredits & isCreditRequirementMet', () => {
  it('prefers Grade History curriculum rows over dashboard max/max echoes', () => {
    const res = resolveCategoryCredits({
      category: {
        id: 'DC',
        title: 'Discipline Core',
        credits: '47',
        maxCredits: '47',
        isCompleted: true,
      },
      historyCurriculum: [
        { title: 'Discipline Core', required: '47', earned: '36' },
      ],
      historyBaskets: [],
      completedCodes: new Set(),
    });
    expect(res).toEqual({
      earned: 36,
      required: 47,
      earnedLabel: '36',
      requiredLabel: '47',
      isComplete: false,
      hasValue: true,
    });
  });

  it('matches aliases via badge codes and ignores Total rows', () => {
    const res = resolveCategoryCredits({
      category: {
        id: 'SPE',
        title: 'Specialization Elective',
        credits: '21',
        maxCredits: '21',
        isCompleted: true,
      },
      historyCurriculum: [
        { title: 'Total Credits', required: '162', earned: '95.5' },
        { title: 'Programme Elective', required: '21', earned: '21' },
      ],
      historyBaskets: [],
      completedCodes: new Set(),
    });
    expect(res.earnedLabel).toBe('21');
    expect(res.requiredLabel).toBe('21');
    expect(res.isComplete).toBe(true);
  });

  it('falls back to basket totals when Curriculum Details has no row', () => {
    const res = resolveCategoryCredits({
      category: {
        id: 'OE',
        title: 'Open Elective',
        credits: '9',
        maxCredits: '9',
        isCompleted: true,
      },
      historyCurriculum: [],
      historyBaskets: [
        {
          title: 'Humanities',
          distributionType: 'Open Elective',
          required: '6',
          earned: '3',
        },
        {
          title: 'Management',
          distributionType: 'Open Elective',
          required: '3',
          earned: '0',
        },
      ],
      completedCodes: new Set(),
    });
    expect(res.earned).toBe(3);
    expect(res.required).toBe(9);
    expect(res.isComplete).toBe(false);
  });

  it('never fakes a completion tick when dashboard echoes max and no history exists', () => {
    const withoutCourses = resolveCategoryCredits({
      category: {
        id: 'FC',
        title: 'Foundation Core',
        credits: '53',
        maxCredits: '53',
        isCompleted: true,
      },
      historyCurriculum: [],
      historyBaskets: [],
      loadedCourses: [],
      completedCodes: new Set(),
    });
    expect(withoutCourses.isComplete).toBe(false);
    expect(withoutCourses.earnedLabel).toBe('');
    expect(withoutCourses.requiredLabel).toBe('53');

    const withCourses = resolveCategoryCredits({
      category: {
        id: 'FC',
        title: 'Foundation Core',
        credits: '53',
        maxCredits: '53',
        isCompleted: true,
      },
      historyCurriculum: [],
      historyBaskets: [],
      loadedCourses: [
        course('MAT1001', { credits: '4', isCompleted: false }),
        course('PHY1001', { credits: '4', isCompleted: false }),
      ],
      completedCodes: new Set(['MAT1001']),
    });
    expect(withCourses.earned).toBe(4);
    expect(withCourses.required).toBe(53);
    expect(withCourses.isComplete).toBe(false);
  });

  it('handles genuine partial dashboard values and completion checks', () => {
    expect(isCreditRequirementMet(9.5, 12)).toBe(false);
    expect(isCreditRequirementMet(12, 12)).toBe(true);
    expect(isCreditRequirementMet(12, 9)).toBe(true);
    expect(isCreditRequirementMet(0, 0)).toBe(false);
    const partial = resolveCategoryCredits({
      category: {
        id: 'DLES',
        title: 'Discipline-linked Engineering Sciences',
        credits: '9.5',
        maxCredits: '12',
        isCompleted: false,
      },
      historyCurriculum: [],
      historyBaskets: [],
      completedCodes: new Set(),
    });
    expect(partial.earnedLabel).toBe('9.5');
    expect(partial.requiredLabel).toBe('12');
    expect(partial.isComplete).toBe(false);
  });

  it('hides empty 0/0 categories like Bridge Course when nothing completed', () => {
    const empty = resolveCategoryCredits({
      category: {
        id: 'BC',
        title: 'Bridge Course',
        credits: '0',
        maxCredits: '0',
        isCompleted: false,
      },
      historyCurriculum: [],
      historyBaskets: [],
      completedCodes: new Set(),
    });
    expect(empty.hasValue).toBe(false);
    expect(empty.isComplete).toBe(false);
  });
});
