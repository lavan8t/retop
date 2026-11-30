import { describe, expect, it } from 'bun:test';
import { parseExamScheduleData } from '../exam-schedule';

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
