import { describe, expect, it } from 'bun:test';
import { parseStudentAttendance } from '../attendance';

const row = (percentage: string) => `
  <tr>
    <td>1</td>
    <td>General (Semester)</td>
    <td>BCSE203E - Web Programming - Embedded Theory</td>
    <td>VL2026270102310 - TAA1 - PRP124</td>
    <td>Dr A</td>
    <td>66</td>
    <td>79</td>
    <td>${percentage}</td>
    <td>-</td>
    <td><a href="#">details</a></td>
  </tr>`;

describe('parseStudentAttendance percentage', () => {
  it('rounds fractional percentages like the dashboard parser', () => {
    const html = `
      <table id="AttendanceDetailDataTable"><tbody>
        ${row('83.6%')}${row('83.99%')}${row('75%')}
      </tbody></table>`;

    const courses = parseStudentAttendance(html);
    expect(courses.map((c) => c.percentage)).toEqual([84, 84, 75]);
  });
});
