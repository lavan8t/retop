import { describe, expect, it } from 'bun:test';
import { scoreFuzzyCandidate, scoreFuzzyText } from '../fuzzySearch';

describe('fuzzySearch', () => {
  it('ranks exact > prefix > substring > subsequence > typo', () => {
    const exact = scoreFuzzyText('marks', 'marks');
    const prefix = scoreFuzzyText('mark', 'marks view');
    const sub = scoreFuzzyText('view', 'marks view');
    const subseq = scoreFuzzyText('mkvw', 'marks view');
    const typo = scoreFuzzyText('mrks', 'marks');

    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(sub);
    expect(sub).toBeGreaterThan(subseq);
    expect(typo).toBeGreaterThan(0);
  });

  it('matches common abbreviations, transpositions, and typos', () => {
    expect(scoreFuzzyCandidate('atnd', 'Class Attendance')).toBeGreaterThan(0);
    expect(
      scoreFuzzyCandidate('attendence', 'Class Attendance'),
    ).toBeGreaterThan(0);
    expect(scoreFuzzyCandidate('curiclm', 'Curriculum')).toBeGreaterThan(0);
    expect(scoreFuzzyCandidate('tm tbl', 'Time Table')).toBeGreaterThan(0);
    expect(scoreFuzzyCandidate('grds', 'Grades View')).toBeGreaterThan(0);
    expect(
      scoreFuzzyCandidate('asignmnt', 'Assignments', ['digital assignments']),
    ).toBeGreaterThan(0);
    expect(
      scoreFuzzyCandidate('late nite', 'Late Hour Request', ['late hour']),
    ).toBe(0);
    expect(
      scoreFuzzyCandidate('late hr', 'Late Hour Request', ['late hour']),
    ).toBeGreaterThan(0);
    expect(
      scoreFuzzyCandidate('calender', 'Academic Calendar'),
    ).toBeGreaterThan(0);
  });

  it('rejects unrelated queries cleanly', () => {
    expect(scoreFuzzyCandidate('zzzzqqq', 'Class Attendance')).toBe(0);
    expect(scoreFuzzyCandidate('xyz', 'Marks View')).toBe(0);
  });
});
