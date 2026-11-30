import { describe, expect, it } from 'bun:test';
import { findSemesterOptions, parseHTMLFast } from '../parser-utils';

describe('findSemesterOptions', () => {
  it('prefers the semester dropdown over an earlier unrelated select', () => {
    const doc = parseHTMLFast(`
      <select id="program"><option value="P1">B.Tech CSE</option></select>
      <select id="semesterSubId"><option value="VL20262701">Fall 2026-27</option></select>
    `);

    const values = findSemesterOptions(doc).map((opt) =>
      opt.getAttribute('value'),
    );
    expect(values).toEqual(['VL20262701']);
  });
});
