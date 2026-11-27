import { describe, expect, it } from 'bun:test';
import { resolveLiveBrief, type LiveBriefInput } from '../liveBrief';

const now = new Date('2026-11-27T10:00:00');

const classAt = (time: string) => ({
  course: { code: 'CSE101', title: 'Compiler Design', venue: 'SMV111' } as any,
  time,
  status: 'Next' as const,
});

const base = (): LiveBriefInput => ({
  now,
  classes: [],
  assignments: [],
  exams: [],
  holidays: [],
});

describe('resolveLiveBrief', () => {
  it('prefers an ongoing class with a five-minute grace period', () => {
    const input = base();
    input.classes = [classAt('09:30 AM - 12:30 PM')];
    expect(resolveLiveBrief(input).state).toBe('ongoing-class');
  });

  it('prefers an assignment due today over an upcoming class', () => {
    const input = base();
    input.classes = [classAt('04:00 PM')];
    input.assignments = [{ title: 'DA1', course: 'CSE101', dueDate: '2026-11-27' }];
    const brief = resolveLiveBrief(input);
    expect(brief.state).toBe('assignment-today');
    expect(brief.badge).toContain('In 13h');
  });

  it('ignores submitted assignments and picks the next class', () => {
    const input = base();
    input.classes = [classAt('11:30 AM')];
    input.assignments = [
      { title: 'DA1', course: 'CSE101', dueDate: '2026-11-27', status: 'submitted' },
    ];
    expect(resolveLiveBrief(input).state).toBe('upcoming-class');
  });

  it('uses the nearest exam and falls back to a future assignment', () => {
    const examInput = base();
    examInput.exams = [
      {
        examType: 'FAT',
        entries: [
          {
            courseCode: 'CSE101',
            courseTitle: 'Compiler Design',
            examDate: '2026-11-28',
            venue: 'SMV111',
          } as any,
        ],
      },
    ];
    expect(resolveLiveBrief(examInput).badge).toBe('Tomorrow');

    const assignmentInput = base();
    assignmentInput.assignments = [
      { title: 'DA2', course: 'CSE101', dueDate: '2026-12-02' },
    ];
    expect(resolveLiveBrief(assignmentInput).state).toBe('future-assignment');
  });

  it('falls back to holiday then all clear', () => {
    const holidayInput = base();
    holidayInput.holidays = ['Diwali'];
    expect(resolveLiveBrief(holidayInput).state).toBe('holiday');
    expect(resolveLiveBrief(base()).state).toBe('all-clear');
  });
});
