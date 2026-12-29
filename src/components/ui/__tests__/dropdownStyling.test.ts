import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../../..');
const source = readFileSync(
  resolve(root, 'src/components/ui/Dropdown.tsx'),
  'utf-8',
);

describe('semester dropdown styling', () => {
  it('delegates to MtrlSelect with outlined variant and placeholder', () => {
    expect(source).toContain('<MtrlSelect');
    expect(source).toContain('variant="outlined"');
    expect(source).toContain('placeholder={placeholder}');
    expect(source).not.toContain('m3e-');
  });

  it('preserves selection behavior and option ids', () => {
    expect(source).toContain('String(o.id) === nextId');
    expect(source).toContain('onChange(match.id)');
    expect(source).toContain('id: String(opt.id)');
    expect(source).toContain('formatSemesterShorthand(sem.label || sem.id)');
  });
});
