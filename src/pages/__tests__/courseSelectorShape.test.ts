import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = readFileSync(
  resolve(root, 'src/pages/course-page.tsx'),
  'utf-8',
);

describe('course selector shape', () => {
  it('matches the pill outline of its form-field container', () => {
    expect(source).toContain(
      "'--m3e-outlined-form-field-container-shape': '9999px'",
    );
    expect(source).toContain("'--m3e-select-container-shape': '9999px'");
    expect(source).toContain('id="course-selector"');
  });
});
