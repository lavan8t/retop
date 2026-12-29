import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../../..');
const source = readFileSync(
  resolve(root, 'src/components/layout/TopBarSearch.tsx'),
  'utf-8',
);

describe('omnibox field shape', () => {
  it('uses rounded-2xl (16px) outlined field styling with Material tokens', () => {
    expect(source).toContain('rounded-2xl');
    expect(source).toContain('border-(--mtrl-sys-color-outline)');
    expect(source).toContain('bg-(--mtrl-sys-color-surface-container-low)');
    expect(source).not.toContain('--m3e-form-field-container-shape');
  });
});
