import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dir, '../../..');
const source = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

describe('PWA offline shell', () => {
  it('precache generation includes fonts and the PDF worker', () => {
    const build = source('build.ts');
    expect(build).toContain('scanSync(fontsDir)');
    expect(build).toContain('`./fonts/${file}`');
    expect(build).toContain('scanSync(pdfjsDistDir)');
    expect(build).toContain('`./pdf.js/${file}`');

    const sw = source('public/sw.js');
    for (const ext of ['.mjs', '.otf', '.ttf', '.woff2']) {
      expect(sw).toContain(`'${ext}'`);
    }
  });

  it('registers the service worker on the main PWA entry', () => {
    expect(source('index.html')).toContain(
      "navigator.serviceWorker.register('/sw.js')",
    );
  });
});
