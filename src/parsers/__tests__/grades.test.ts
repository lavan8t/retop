import { describe, expect, test } from 'bun:test';
import { parseGradeHistory } from '../grades';

/** VTOP wraps "CGPA Details" across a newline, so text() XPath misses it. */
const html = `
  <div class="box-header"><h3 class="box-title">CGPA
      Details</h3></div>
  <div class="box-body"><table><tbody>
    <tr><td>Credits Registered</td><td>Credits Earned</td><td>CGPA</td>
        <td>S</td><td>A</td><td>B</td><td>C</td><td>D</td><td>E</td><td>F</td><td>N</td></tr>
    <tr><td>94.0</td><td>94.0</td><td>8.62</td>
        <td>13</td><td>8</td><td>15</td><td>2</td><td>0</td><td>0</td><td>0</td><td>0</td></tr>
  </tbody></table></div>`;

describe('parseGradeHistory CGPA', () => {
  test('reads CGPA when the header text is wrapped', () => {
    const parsed = parseGradeHistory(html);

    expect(parsed.cgpa?.cgpa).toBe('8.62');
    expect(parsed.cgpa?.creditsEarned).toBe('94.0');
  });

  test('still reads a single-line header', () => {
    const singleLine = html.replace('CGPA\n      Details', 'CGPA Details');
    expect(parseGradeHistory(singleLine).cgpa?.cgpa).toBe('8.62');
  });
});
