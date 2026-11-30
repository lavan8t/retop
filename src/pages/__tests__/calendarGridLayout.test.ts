import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = readFileSync(resolve(root, 'src/pages/calendar.tsx'), 'utf-8');

describe('calendar month grid', () => {
  it('caps the grid width and gives long labels room to grow', () => {
    const grid = source.match(
      /<div className="(grid grid-cols-7[^"]*)">\s*\{Array\.from\(\{ length: data\.startOffset \}/,
    );
    expect(grid).not.toBeNull();
    expect(grid![1]).toContain('max-w-5xl');
    expect(grid![1]).toContain('mx-auto');
    expect(grid![1]).toContain('lg:auto-rows-[minmax(120px,auto)]');
    expect(grid![1]).not.toContain('lg:auto-rows-[minmax(105px,auto)]');
  });

  it('does not clamp event titles to three lines on desktop', () => {
    expect(source).toContain(
      'line-clamp-2 md:line-clamp-3 lg:line-clamp-none',
    );
  });

  it('labels otherwise blank cells so their color is explained', () => {
    expect(source).toContain('const hasNoEvent =');
    expect(source).toContain('!day.info &&');
    expect(source).toContain('!day.isHoliday &&');
    expect(source).toContain('!day.isExam &&');
    expect(source).toContain('!day.isInstructional;');
    expect(source).toContain("{hasNoEvent && (");
    expect(source).toContain("? 'Weekend'");
    expect(source).toContain(": 'No event'}");
    expect(source).toContain('day.dateObj.getDay()');
  });
});
