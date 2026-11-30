import { describe, expect, it } from 'bun:test';
import { parseStudentMarks } from '../marks';

describe('parseStudentMarks course codes', () => {
  it('accepts codes with leading digits and two-letter prefixes', () => {
    const html = `
      <table class="customTable"><tbody>
        <tr><td>1</td><td>CLS1</td><td>21BCE1001</td><td>Calculus</td><td>Theory</td>
            <td>4</td><td>Dr A</td><td>A1</td></tr>
        <tr><td>2</td><td>CLS2</td><td>CS101</td><td>Programming</td><td>Theory</td>
            <td>4</td><td>Dr B</td><td>B1</td></tr>
        <tr><td>3</td><td>CLS3</td><td>BCSE203E</td><td>DSA</td><td>Theory</td>
            <td>4</td><td>Dr C</td><td>C1</td></tr>
      </tbody></table>`;

    const courses = parseStudentMarks(html);
    expect(courses.map((c) => c.code)).toEqual([
      '21BCE1001',
      'CS101',
      'BCSE203E',
    ]);
  });
});
