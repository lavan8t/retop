import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = readFileSync(resolve(root, 'src/pages/profile.tsx'), 'utf-8');

describe('profile two-column sections', () => {
  it('aligns paired sections to their natural height with items-start', () => {
    expect(source).toContain('grid-cols-1 items-start');
    expect(source).toContain('lg:grid-cols-2');
    expect(source).not.toContain('items-stretch gap-5 lg:grid-cols-2');
    expect(source).not.toContain('items-stretch gap-6 lg:grid-cols-2');
  });

  it('does not stretch the last row of a shorter section', () => {
    expect(source).toContain('<section className="flex flex-col">');
    expect(source).not.toContain('[&>*:last-child]:flex-1');
  });
});
