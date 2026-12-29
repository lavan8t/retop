import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../../..');
const source = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

describe('timetable grid horizontal scroll affordance', () => {
  it('keeps the scroller and gives it a permanently visible thin thumb', () => {
    const grid = source('src/components/timetable/TimetableGrid.tsx');
    const scroller = grid.match(/className="([^"]*overflow-auto[^"]*)"/);
    expect(scroller).not.toBeNull();
    expect(scroller![1]).toContain('always-visible-scrollbar');
    expect(scroller![1]).toContain('custom-scrollbar');
    // The wide grid is still scrollable; only its affordance changed.
    expect(grid).toContain('grid min-w-400 md:min-w-475 xl:min-w-550 h-full');
  });

  it('styles that class with a visible thumb rather than hiding it', () => {
    const css = source('src/input.css');
    expect(css).toContain(
      '#retop-root .search-scrollbar,\n#retop-root .always-visible-scrollbar {',
    );
    expect(css).toContain(
      '#retop-root .search-scrollbar::-webkit-scrollbar-thumb,\n#retop-root .always-visible-scrollbar::-webkit-scrollbar-thumb {',
    );
    expect(css).toContain('scrollbar-width: thin;');
    expect(css).not.toContain(
      '#retop-root .always-visible-scrollbar::-webkit-scrollbar {\n  display: none;',
    );
  });
});
