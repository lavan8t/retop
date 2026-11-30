import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

describe('unused worker surface removed', () => {
  it('does not request the barcode host permission in either manifest', () => {
    for (const name of ['manifest.json', 'manifest.firefox.json']) {
      const manifest = JSON.parse(source(name));
      expect(
        manifest.host_permissions.some((host: string) =>
          host.includes('barcode'),
        ),
      ).toBe(false);
    }
  });

  it('does not handle or register the unused commands', () => {
    const background = source('src/background.ts');
    for (const action of ['FETCH_BARCODE', 'GET_STORAGE', 'SET_STORAGE']) {
      expect(background).not.toContain(action);
    }
    expect(background).not.toContain("from './utils/url'");
  });
});
