import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = readFileSync(
  resolve(root, 'src/pages/course-page.tsx'),
  'utf-8',
);

describe('course selector shape', () => {
  it('uses MtrlSelect with the outlined variant for the course picker', () => {
    expect(source).toContain('<MtrlSelect');
    expect(source).toContain('variant="outlined"');
    expect(source).toContain('label="Choose course"');
  });
});
