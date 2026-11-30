import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = readFileSync(resolve(root, 'src/pages/app.tsx'), 'utf-8');

describe('omnibox scrim', () => {
  it('dims the page behind the open search panel', () => {
    expect(source).toContain('fixed inset-0 z-[999989] bg-black/40');
    // The scrim stays the click-away target for closing the panel.
    expect(source).toContain('onMouseDown={() => setIsOmniboxOpen(false)}');
  });
});
