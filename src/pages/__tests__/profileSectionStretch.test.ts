import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = readFileSync(resolve(root, 'src/pages/profile.tsx'), 'utf-8');

describe('profile two-column sections', () => {
  it('stretches paired sections to the same row height instead of items-start', () => {
    expect(source).toContain(
      '<div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-2">',
    );
    expect(source).not.toContain(
      '<div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">',
    );
  });

  it('makes each section and its last row absorb the extra height', () => {
    expect(source).toContain('<section className="flex h-full flex-col">');
    const content = source.match(
      /<div className="([^"]*flex-1[^"]*)">\s*\{children\}/,
    );
    expect(content).not.toBeNull();
    expect(content![1]).toContain('flex flex-1 flex-col gap-0.5');
    expect(content![1]).toContain('[&>*:last-child]:flex-1');
  });
});
