import { describe, expect, it } from 'bun:test';
import { isSameDayExam, parseExamScheduleData } from '../exam-schedule';

describe('isSameDayExam', () => {
  it('reads DD-MM-YYYY dates, including days 1-12', () => {
    expect(isSameDayExam('03-11-2026', new Date(2026, 10, 3))).toBe(true);
    expect(isSameDayExam('12-07-2026', new Date(2026, 6, 12))).toBe(true);
    expect(isSameDayExam('24-11-2026', new Date(2026, 10, 24))).toBe(true);
    expect(isSameDayExam('03-11-2026', new Date(2026, 2, 11))).toBe(false);
  });
});

describe('parseExamScheduleData table selection', () => {
  it('uses the exam table when an unrelated table appears first', () => {
    const html = `
      <table><tr><td>layout</td></tr></table>
      <table class="customTable">
        <tr><td colspan="13">FAT</td></tr>
        <tr><td>1</td><td>CSE101</td><td>DS</td><td>ETH</td><td>CLS1</td><td>A1</td>
            <td>24-11-2026</td><td>FN</td><td>09:30</td><td>10:00 - 13:00</td></tr>
      </table>`;

    const { groups } = parseExamScheduleData(html);
    expect(groups).toHaveLength(1);
    expect(groups[0].examType).toBe('FAT');
    expect(groups[0].entries[0].courseCode).toBe('CSE101');
  });
});
