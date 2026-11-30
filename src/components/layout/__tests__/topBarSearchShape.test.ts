import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../../..');
const source = readFileSync(
  resolve(root, 'src/components/layout/TopBarSearch.tsx'),
  'utf-8',
);

describe('omnibox field shape', () => {
  it('uses one 16px radius on the injected base and both outline caps', () => {
    expect(source).toContain('border-radius:16px!important');
    expect(source).not.toContain('border-radius:999px!important');
    expect(source).toContain("'--m3e-form-field-container-shape': '16px'");
    expect(source).toContain(
      "'--m3e-outlined-form-field-container-shape': '16px'",
    );
    expect(source).not.toMatch(/'9(?:99|999)px'/);
  });
});
