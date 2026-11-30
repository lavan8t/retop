import { describe, expect, it } from 'bun:test';
import { parseCalendarDays } from '../calendar';

const GRID = `
  <table class="calendar-table"><tbody>
    <tr><td><span>2</span> No instructional day (Rain)</td></tr>
    <tr><td><span>3</span> Non-Instructional Day</td></tr>
    <tr><td><span>4</span> Instructional day</td></tr>
  </tbody></table>`;

describe('parseCalendarDays exam flag', () => {
  it('does not treat vacation text as an exam', () => {
    const grid = `
      <table><tbody>
        <tr><td><span>5</span> Winter Vacation</td></tr>
        <tr><td><span>6</span> CAT 1</td></tr>
        <tr><td><span>7</span> FAT</td></tr>
      </tbody></table>`;

    const days = parseCalendarDays(grid, 'JUL 2026');
    expect(days.map((d) => d.isExam)).toEqual([false, true, true]);
  });
});

describe('parseCalendarDays instructional flag', () => {
  it('does not mark negated instructional days as instructional', () => {
    const days = parseCalendarDays(GRID, 'JUL 2026');
    expect(days.map((d) => d.isInstructional)).toEqual([false, false, true]);
  });
});

describe('parseCalendarDays table selection', () => {
  it('ignores numeric cells from a stray layout table', () => {
    const grid = `
      <table><tbody>
        <tr><td><span>9</span> Layout cell</td></tr>
      </tbody></table>
      <table class="calendar-table"><tbody>
        <tr><td><span>4</span> Instructional day</td></tr>
      </tbody></table>`;

    const days = parseCalendarDays(grid, 'JUL 2026');
    expect(days).toHaveLength(1);
    expect(days[0].dayNumber).toBe('4');
  });

  it('falls back to any table when no calendar table exists', () => {
    const days = parseCalendarDays(
      '<table><tbody><tr><td><span>7</span> CAT 1</td></tr></tbody></table>',
      'JUL 2026',
    );
    expect(days.map((d) => d.dayNumber)).toEqual(['7']);
  });
});
