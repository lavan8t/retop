import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../../..');
const source = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

describe('minimum readable type scale', () => {
  it('raises dashboard weekday labels to at least 11px', () => {
    const day = source('src/components/home/LazyCalendarDay.tsx');
    const label = day.match(
      /className={`([^`]*uppercase mt-0\.5[^`]*)`}/,
    );
    expect(label).not.toBeNull();
    expect(label![1]).toContain('text-[11px] sm:text-[12px]');
    expect(label![1]).not.toContain('text-[8px]');
    expect(label![1]).not.toContain('text-[9px]');
  });

  it('raises dashboard TH/LO/SS codes to 11px without widening the column', () => {
    const rows = source('src/components/home/HomeRows.tsx');
    expect(rows).toContain(
      '<span className="w-5 text-center text-[11px] font-medium">',
    );
    expect(rows).not.toContain('w-5 text-center text-[10px]');
  });

  it('raises both grade trend axis label sets to 11px', () => {
    const chart = source('src/components/grades/GradeTrendChart.tsx');
    expect(chart).toContain(
      'fill-(--md-sys-color-on-surface-variant) text-[11px] opacity-60',
    );
    const xAxis = chart.match(/className={`text-\[(\d+(?:\.\d+)?)px\] \$\{/);
    expect(xAxis).not.toBeNull();
    expect(Number(xAxis![1])).toBeGreaterThanOrEqual(11);
    expect(chart).not.toContain('text-[9.5px]');
    expect(chart).not.toContain('text-[9px]');
  });
});
