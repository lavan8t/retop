import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = readFileSync(resolve(root, 'src/pages/home.tsx'), 'utf-8');

describe('dashboard calendar header at narrow widths', () => {
  it('lets the month and semester labels wrap as whole rows', () => {
    const header = source.match(
      /<div className="([^"]*justify-between[^"]*px-1)">\s*<button/,
    );
    expect(header).not.toBeNull();
    expect(header![1]).toContain('flex-wrap');
    expect(header![1]).toContain('gap-y-1');
  });

  it('never breaks the month name across three lines', () => {
    const monthButton = source.match(
      /className="([^"]*)"\s*>\s*\{monthDisplay\.text\}/,
    );
    expect(monthButton).not.toBeNull();
    expect(monthButton![1]).toContain('shrink-0');
    expect(monthButton![1]).toContain('whitespace-nowrap');
  });

  it('keeps the semester name on one line as its own unit', () => {
    expect(source).toContain(
      '<span className="text-(--text-main) whitespace-nowrap inline-block',
    );
  });
});
