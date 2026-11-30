import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const fontPath = resolve(root, 'public/fonts/material-symbols-rounded.woff2');

describe('Material Symbols Rounded font', () => {
  it('is a real WOFF2 asset where all three @font-face rules point', () => {
    const font = readFileSync(fontPath);
    expect(font.subarray(0, 4).toString('ascii')).toBe('wOF2');
    expect(font.length).toBeGreaterThan(100_000);

    for (const file of [
      'src/styles/fonts.css',
      'src/webBridge.ts',
      'src/utils/bridge.ts',
    ]) {
      expect(readFileSync(resolve(root, file), 'utf-8')).toContain(
        'material-symbols-rounded.woff2',
      );
    }
  });
});
