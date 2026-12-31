/**
 * build.ts — Bun-native build script replacing Vite.
 *
 * Usage:
 *   bun run build.ts           # dev build
 *   bun run build.ts --prod    # production (minified)
 *
 * Steps:
 *   1. Clean dist/
 *   2. Bun.build() content scripts (content.ts, injected.ts, background.ts,
 *      webBridge.ts) as IIFE bundles
 *   3. Bun.build() deferred ESM entries + offline & standalone React apps
 *   4. Tailwind CLI for CSS (input.css → style.css, login-theme.css → login.css)
 *   5. Copy HTML files into dist/ with rewritten script paths
 */

import {
  rmSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  existsSync,
  realpathSync,
  statSync,
  readdirSync,
  cpSync,
} from 'fs';
import { resolve, basename } from 'path';
import { homedir } from 'os';
import { gzipSync, deflateRawSync } from 'zlib';

const IS_PROD =
  process.argv.includes('--prod') || process.argv.includes('--production');

// Parse -a / --archive option (crx | xpi | zip)
let archiveType: 'crx' | 'xpi' | 'zip' | null = null;
const aIdx = process.argv.indexOf('-a');
if (aIdx !== -1 && process.argv[aIdx + 1]) {
  archiveType = process.argv[aIdx + 1].toLowerCase() as any;
} else {
  const aArg = process.argv.find((a: string) => a.startsWith('--archive='));
  if (aArg) archiveType = aArg.split('=')[1].toLowerCase() as any;
}

if (archiveType && !['crx', 'xpi', 'zip'].includes(archiveType)) {
  console.error(
    `\x1b[31mError: Invalid archive type '${archiveType}'. Allowed: -a crx | xpi | zip\x1b[0m`,
  );
  process.exit(1);
}

// Build number
const d = new Date();
const pad = (n: number) => n.toString().padStart(2, '0');
const buildNumber =
  d.getFullYear() +
  pad(d.getMonth() + 1) +
  pad(d.getDate()) +
  '_' +
  pad(d.getHours()) +
  pad(d.getMinutes()) +
  pad(d.getSeconds());

const ROOT = resolve('.');
const DIST = resolve('dist');

// The archive is named after the manifest version, never a hardcoded number.
const VERSION = JSON.parse(
  readFileSync(resolve(ROOT, 'manifest.json'), 'utf-8'),
).version as string;

// ── Step 0: Clean dist/ ──────────────────────────────────────────────
try {
  rmSync(DIST, { recursive: true, force: true });
} catch {}
try {
  mkdirSync(resolve(DIST, 'assets'), { recursive: true });
} catch {}

const commonDefine = {
  __BUILD_NUMBER__: JSON.stringify(buildNumber),
  'process.env.NODE_ENV': JSON.stringify('production'),
};

const ignoreCssPlugin = {
  name: 'ignore-css',
  setup(build: import('bun').PluginBuilder) {
    build.onResolve(
      { filter: /\.css$/ },
      (args: import('bun').OnResolveArgs) => {
        return { path: args.path, external: true };
      },
    );
  },
};

// ── Step 1: Build content scripts (IIFE, no splitting) ──────────────
console.log('Building content scripts...');
const contentBuild = await Bun.build({
  entrypoints: [
    resolve(import.meta.dir, 'src/content.ts'),
    resolve(import.meta.dir, 'src/injected.ts'),
    resolve(import.meta.dir, 'src/background.ts'),
    resolve(import.meta.dir, 'src/webBridge.ts'),
  ],
  outdir: DIST,
  target: 'browser',
  format: 'iife',
  splitting: false,
  minify: IS_PROD,
  naming: '[name].[ext]',
  define: commonDefine,
  plugins: [ignoreCssPlugin],
});

if (!contentBuild.success) {
  console.error('Content script build failed:');
  for (const log of contentBuild.logs) console.error(log);
  process.exit(1);
}
console.log('  - content.js, injected.js, background.js, webBridge.js');

// ── Step 1b: Shared ESM build for deferred entries, offline & standalone ───
// content.js stays import-free so it can decide in the first task. Building all
// four ESM entries in a single graph deduplicates React, material, and
// pdf-compress chunks across the dashboard, login, offline, and standalone apps.
console.log('Building ESM entries (login, dashboard, offline, standalone)...');
const esmBuild = await Bun.build({
  entrypoints: [
    resolve(import.meta.dir, 'src/content/login.tsx'),
    resolve(import.meta.dir, 'src/content/dashboard.ts'),
    resolve(import.meta.dir, 'src/offline.tsx'),
    resolve(import.meta.dir, 'src/standalone.tsx'),
  ],
  outdir: DIST,
  target: 'browser',
  format: 'esm',
  splitting: true,
  minify: IS_PROD,
  naming: '[name].[ext]',
  define: commonDefine,
  plugins: [ignoreCssPlugin],
});

if (!esmBuild.success) {
  console.error('ESM entry build failed:');
  for (const log of esmBuild.logs) console.error(log);
  process.exit(1);
}
console.log('  - login.js, dashboard.js, offline.js, standalone.js');

// ESM entries keep their native `import.meta.url`. Bun's code-splitting runtime
// emits `__chunks(import.meta.url, ...)` and resolves every deferred chunk with
// `new URL(path, base)`; rewriting the base to "" makes those dynamic imports
// throw `Invalid base URL` in Chrome. Entering a real ES module via
// `import(chrome.runtime.getURL(...))` gives `import.meta.url` a valid absolute
// base, and the IIFE entries emit no `import.meta`, so no rewriting is needed.

// ── Step 2b: Neutralize pdf.js's eager eval probe ───────────────────────
// pdf.js detects eval support by calling `new Function("")` at module load.
// getretop.web.app forbids unsafe-eval, so that throws a CSP EvalError on every
// page and logs it, even though pdf.js catches it and falls back to its
// non-eval rendering path. The probe is rewritten to take the fallback branch
// directly.
//
// injected.js is skipped on purpose: its `new Function` is an intentional,
// validated call into VTOP's own main world.
let patchedProbes = 0;
for (const file of readdirSync(DIST)) {
  if (!file.endsWith('.js') || file === 'injected.js') continue;
  const p = resolve(DIST, file);
  let src = readFileSync(p, 'utf-8');
  if (!src.includes('new Function')) continue;
  const before = src;
  // Throwing makes the surrounding try/catch return false, which is exactly the
  // value a blocked probe already produced.
  src = src.replace(/new Function\(\s*(["'])\1\s*\)/g, '(() => { throw 0 })()');
  if (src !== before) {
    patchedProbes++;
    writeFileSync(p, src);
  }
}
if (patchedProbes > 0) {
  console.log(`  - neutralized eval probe in ${patchedProbes} bundle file(s)`);
}

// ── Step 3: Build Tailwind CSS + prepend selective material CSS ────
console.log('Building CSS with Tailwind...');

// Selective component stylesheets bundled directly into dist/style.css so
// content scripts, login, offline, and standalone share one stylesheet fetch
// inside the closed Shadow DOM (#retop-host).
const MTRL_STYLESHEETS = [
  'base.css',
  'button.css',
  'button-group.css',
  'card.css',
  'checkbox.css',
  'chips.css',
  'dialog.css',
  'divider.css',
  'extended-fab.css',
  'fab.css',
  'icon-button.css',
  'list.css',
  'loading-indicator.css',
  'menu.css',
  'navigation-bar.css',
  'navigation-rail.css',
  'progress.css',
  'select.css',
  'snackbar.css',
  'switch.css',
  'text-field.css',
  'tooltip.css',
  'top-app-bar.css',
];

function buildMtrlCss(): string {
  const mtrlStylesDir = resolve(ROOT, 'node_modules/material/dist/styles');
  const parts: string[] = [];
  for (const sheet of MTRL_STYLESHEETS) {
    const sheetPath = resolve(mtrlStylesDir, sheet);
    if (!existsSync(sheetPath)) {
      console.error(`Missing material stylesheet: ${sheetPath}`);
      process.exit(1);
    }
    let css = readFileSync(sheetPath, 'utf-8');
    if (sheet === 'base.css') {
      // Shadow DOM trees do not match :root; mirror root token declarations onto
      // :host and #retop-root in a single pass without duplicating :host or
      // breaking :root:not(...) selectors.
      css = css.replace(
        /:where\(:root\)|(^|[},;\s]):root(?![a-zA-Z0-9_:-])/g,
        (match, lead) =>
          match === ':where(:root)'
            ? ':where(:host, #retop-root, :root)'
            : `${lead}:host, #retop-root, :root`,
      );
    }
    parts.push(css);
  }
  return parts.join('\n');
}

const cssBuilds: [string, string, string][] = [
  ['src/input.css', 'style.css', 'style.css'],
  ['src/login-theme.css', 'login.css', 'login.css'],
];

const tailwindCli = resolve(
  ROOT,
  'node_modules/@tailwindcss/cli/dist/index.mjs',
);
for (const [srcRel, outRel, label] of cssBuilds) {
  const proc = Bun.spawnSync(
    [
      process.execPath,
      tailwindCli,
      '-i',
      resolve(ROOT, srcRel),
      '-o',
      resolve(DIST, outRel),
      ...(IS_PROD ? ['--minify'] : []),
    ],
    { cwd: ROOT, stdio: ['inherit', 'inherit', 'inherit'] },
  );

  if (proc.exitCode !== 0) {
    console.error(`Tailwind build failed for ${srcRel}`);
    process.exit(1);
  }
  if (outRel === 'style.css') {
    const mtrlCss = buildMtrlCss();
    const twCss = readFileSync(resolve(DIST, outRel), 'utf-8');
    const layerHeader = mtrlCss.match(/@layer\s+([^;]+);/);
    const mtrlLayers = layerHeader ? layerHeader[1].trim() : '';
    // Declare Tailwind's reset layers BEFORE material so preflight never wipes
    // component styles, while keeping Tailwind components/utilities ABOVE
    // material so explicit utility classes still override layout/sizing cleanly.
    const orderedPrefix = mtrlLayers
      ? `@layer properties, theme, base, ${mtrlLayers}, components, utilities;\n`
      : '';
    writeFileSync(
      resolve(DIST, outRel),
      `${orderedPrefix}${mtrlCss}\n${twCss}`,
    );
    console.log(
      `  - ${label} (includes ${MTRL_STYLESHEETS.length} material sheets)`,
    );
  } else {
    console.log(`  - ${label}`);
  }
}

// Copy the standalone VTOP theme stylesheet into dist/ so the document (not
// just the shadow root) can load it for legacy/native VTOP pages.
try {
  copyFileSync(
    resolve(ROOT, 'src/styles/vtop-dark.css'),
    resolve(DIST, 'vtop-dark.css'),
  );
} catch {}
console.log('  - vtop-dark.css');

// ── Step 4: Copy + rewrite HTML files ───────────────────────────────
console.log('Processing HTML...');

function processHtml(srcPath: string, outName: string, jsEntryName: string) {
  let html = readFileSync(srcPath, 'utf-8');
  // Replace source script tags with built JS
  html = html.replace(
    /<script\s+type="module"\s+src="[^"]*">\s*<\/script>/,
    `<script type="module" src="/${jsEntryName}.js"></script>`,
  );
  writeFileSync(resolve(DIST, outName), html);
}

processHtml(resolve(ROOT, 'offline.html'), 'offline.html', 'offline');
console.log('  - offline.html');
processHtml(resolve(ROOT, 'index.html'), 'index.html', 'standalone');
console.log('  - index.html');

// ── Step 5: Copy static assets ──────────────────────────────────────
console.log('Copying static assets...');

// Copy fonts
const fontsDir = resolve(DIST, 'fonts');
mkdirSync(fontsDir, { recursive: true });
const publicFontsDir = resolve(ROOT, 'public/fonts');
if (existsSync(publicFontsDir)) {
  for (const file of new Bun.Glob('*.{woff2,otf,ttf}').scanSync(
    publicFontsDir,
  )) {
    copyFileSync(resolve(publicFontsDir, file), resolve(fontsDir, file));
  }
  console.log('  - fonts/');
}

// Subset Material Symbols Rounded & Times New Roman Bold into dist/fonts/ when fontTools is installed
const subsetScript = resolve(ROOT, 'scripts/subset-fonts.py');
if (existsSync(subsetScript)) {
  const subsetProc = Bun.spawnSync(['python3', subsetScript], {
    cwd: ROOT,
    stdout: 'inherit',
    stderr: 'pipe',
  });
  if (subsetProc.exitCode !== 0) {
    console.warn(
      `  [warn] font subsetting skipped: ${subsetProc.stderr.toString().trim().split('\n').pop() || 'python3 error'}`,
    );
  }
}

// Copy public assets
const publicAssetsDir = resolve(ROOT, 'public/assets');
const distAssetsDir = resolve(DIST, 'assets');
if (existsSync(publicAssetsDir)) {
  for (const file of new Bun.Glob('*').scanSync(publicAssetsDir)) {
    copyFileSync(resolve(publicAssetsDir, file), resolve(distAssetsDir, file));
  }
  console.log('  - assets/');
  // Optimize oversized vitLogo.svg in dist/ when svgo is installed.
  const vitLogoDist = resolve(distAssetsDir, 'vitLogo.svg');
  if (existsSync(vitLogoDist)) {
    const before = readFileSync(vitLogoDist).byteLength;
    const svgoProc = Bun.spawnSync(
      ['svgo', '--multipass', '-p', '2', '-i', vitLogoDist, '-o', vitLogoDist],
      { cwd: ROOT, stdout: 'ignore', stderr: 'ignore' },
    );
    if (svgoProc.exitCode === 0) {
      const after = readFileSync(vitLogoDist).byteLength;
      console.log(
        `  optimize vitLogo.svg: ${Math.round(before / 1024)} KB -> ${Math.round(after / 1024)} KB`,
      );
    }
  }
}

// Copy PWA manifest (sw.js is generated later from its template)
const pwaManifest = resolve(ROOT, 'public/manifest.webmanifest');
if (existsSync(pwaManifest)) {
  copyFileSync(pwaManifest, resolve(DIST, 'manifest.webmanifest'));
  console.log('  - manifest.webmanifest');
}

// Copy icons
const iconsDir = resolve(ROOT, 'icons');
const distIconsDir = resolve(DIST, 'icons');
if (existsSync(iconsDir)) {
  mkdirSync(distIconsDir, { recursive: true });
  for (const file of new Bun.Glob('*').scanSync(iconsDir)) {
    copyFileSync(resolve(iconsDir, file), resolve(distIconsDir, file));
  }
  console.log('  - icons/');
}

// Note: pdfBundle.ts bundles pdf.worker.mjs directly into its lazy async chunk;
// copying node_modules/@quicktoolsone/pdf-compress/dist/pdf.js here only
// duplicated 2.16 MB inside dist/ and sw.js.

// Copy manifests for dist/
function writeDistManifest(srcPath: string, outName: string) {
  if (!existsSync(srcPath)) return;
  copyFileSync(srcPath, resolve(DIST, outName));
  console.log(`  - ${outName}`);
}

if (
  archiveType === 'xpi' &&
  existsSync(resolve(ROOT, 'manifest.firefox.json'))
) {
  writeDistManifest(resolve(ROOT, 'manifest.firefox.json'), 'manifest.json');
} else {
  writeDistManifest(resolve(ROOT, 'manifest.json'), 'manifest.json');
}
writeDistManifest(
  resolve(ROOT, 'manifest.firefox.json'),
  'manifest.firefox.json',
);

// ── Step 6: Generate the service worker from the real dist shell ───
console.log('Generating service worker...');

const swTemplatePath = resolve(ROOT, 'public/sw.js');
const distManifestPath = resolve(DIST, 'manifest.webmanifest');
if (!existsSync(swTemplatePath) || !existsSync(distManifestPath)) {
  console.error(
    'Service worker generation failed: template or manifest.webmanifest is missing',
  );
  process.exit(1);
}

const distManifest = JSON.parse(readFileSync(distManifestPath, 'utf-8')) as {
  icons?: { src: string }[];
};
const precacheAssets = [
  './',
  './offline.html',
  './offline.js',
  ...readdirSync(DIST)
    .filter((file) => /^chunk-.*\.js$/.test(file))
    .sort()
    .map((file) => `./${file}`),
  './style.css',
  './login.css',
  './manifest.webmanifest',
  ...(distManifest.icons ?? []).map((icon) => icon.src),
  ...[...new Bun.Glob('*').scanSync(fontsDir)]
    .sort()
    .map((file) => `./fonts/${file}`),
];

const missingAssets = precacheAssets.filter(
  (asset) => !existsSync(resolve(DIST, asset.replace(/^\.?\//, ''))),
);
if (missingAssets.length > 0) {
  console.error(
    `Service worker generation failed; missing assets: ${missingAssets.join(', ')}`,
  );
  process.exit(1);
}

let swSource = readFileSync(swTemplatePath, 'utf-8');
if (
  !swSource.includes('__SW_CACHE_NAME__') ||
  !swSource.includes('__SW_PRECACHE_ASSETS__')
) {
  console.error(
    'Service worker generation failed: public/sw.js is missing its placeholders',
  );
  process.exit(1);
}
swSource = swSource
  .replace('__SW_CACHE_NAME__', JSON.stringify(`retop-pwa-${buildNumber}`))
  .replace('__SW_PRECACHE_ASSETS__', JSON.stringify(precacheAssets, null, 2));
writeFileSync(resolve(DIST, 'sw.js'), swSource);
console.log(`  - sw.js (${precacheAssets.length} precached assets)`);

// ── Done: Report sizes ──────────────────────────────────────────────

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

console.log('\nOutput Sizes:');

let totalSize = 0;
let totalGzipSize = 0;

function reportSizes(dir: string, prefix = 'dist/') {
  const files = readdirSync(dir, { withFileTypes: true });
  for (const entry of files) {
    const p = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      reportSizes(p, prefix + entry.name + '/');
    } else {
      const size = statSync(p).size;
      const content = readFileSync(p);
      const gzipSize = gzipSync(content).length;

      totalSize += size;
      totalGzipSize += gzipSize;

      const fileStr = prefix + entry.name;
      const paddingLength = Math.max(1, 48 - fileStr.length);
      const padding = '.'.repeat(paddingLength);

      const sizeStr = formatBytes(size).padStart(9, ' ');
      const gzipStr = formatBytes(gzipSize).padStart(9, ' ');

      console.log(
        `\x1b[36m${fileStr}\x1b[0m ${padding} \x1b[33m${sizeStr}\x1b[0m \x1b[90m│ gzip:\x1b[0m \x1b[33m${gzipStr}\x1b[0m`,
      );
    }
  }
}

reportSizes(DIST);

const totalPaddingLength = Math.max(1, 48 - 'Total Size'.length);
const totalPadding = '.'.repeat(totalPaddingLength);
console.log(
  `\x1b[1mTotal Size\x1b[0m ${totalPadding} \x1b[33m${formatBytes(totalSize).padStart(9, ' ')}\x1b[0m \x1b[90m│ gzip:\x1b[0m \x1b[33m${formatBytes(totalGzipSize).padStart(9, ' ')}\x1b[0m`,
);

console.log(
  `\n\x1b[32m✓ Build Complete! (${IS_PROD ? 'Production' : 'Development'})\x1b[0m`,
);
console.log(`Build Number: ${buildNumber}`);

// ── Optional Archiving Step (-a crx | xpi | zip) ────────────────────
function crc32(buf: Uint8Array): number {
  let table = (globalThis as any).__crcTable;
  if (!table) {
    table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      table[i] = c;
    }
    (globalThis as any).__crcTable = table;
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  }
  return (crc ^ -1) >>> 0;
}

function createZipArchive(sourceDir: string, outputFile: string) {
  const fileEntries: {
    relPath: string;
    compressedData: Uint8Array;
    crc: number;
    uncompressedSize: number;
    compressedSize: number;
  }[] = [];

  function collectFiles(dir: string, base = '') {
    const items = readdirSync(dir, { withFileTypes: true });
    for (const item of items) {
      const fullPath = resolve(dir, item.name);
      const relPath = base ? `${base}/${item.name}` : item.name;
      if (item.isDirectory()) {
        collectFiles(fullPath, relPath);
      } else {
        const uncompressedData = new Uint8Array(readFileSync(fullPath));
        const compressedData = new Uint8Array(deflateRawSync(uncompressedData));
        const crc = crc32(uncompressedData);
        fileEntries.push({
          relPath,
          compressedData,
          crc,
          uncompressedSize: uncompressedData.length,
          compressedSize: compressedData.length,
        });
      }
    }
  }

  collectFiles(sourceDir);

  const localHeaders: Uint8Array[] = [];
  const centralHeaders: Uint8Array[] = [];
  let currentOffset = 0;

  for (const file of fileEntries) {
    const nameBytes = new TextEncoder().encode(file.relPath);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const view = new DataView(localHeader.buffer);
    view.setUint32(0, 0x04034b50, true);
    view.setUint16(4, 20, true);
    view.setUint16(6, 0, true);
    view.setUint16(8, 8, true); // Method 8 = Deflate
    view.setUint16(10, 0, true);
    view.setUint16(12, 0, true);
    view.setUint32(14, file.crc, true);
    view.setUint32(18, file.compressedSize, true);
    view.setUint32(22, file.uncompressedSize, true);
    view.setUint16(26, nameBytes.length, true);
    view.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localHeaders.push(localHeader);
    localHeaders.push(file.compressedData);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cView = new DataView(centralHeader.buffer);
    cView.setUint32(0, 0x02014b50, true);
    cView.setUint16(4, 20, true);
    cView.setUint16(6, 20, true);
    cView.setUint16(8, 0, true);
    cView.setUint16(10, 8, true); // Method 8 = Deflate
    cView.setUint16(12, 0, true);
    cView.setUint16(14, 0, true);
    cView.setUint32(16, file.crc, true);
    cView.setUint32(20, file.compressedSize, true);
    cView.setUint32(24, file.uncompressedSize, true);
    cView.setUint16(28, nameBytes.length, true);
    cView.setUint16(30, 0, true);
    cView.setUint16(32, 0, true);
    cView.setUint16(34, 0, true);
    cView.setUint16(36, 0, true);
    cView.setUint32(38, 0, true);
    cView.setUint32(42, currentOffset, true);
    centralHeader.set(nameBytes, 46);

    centralHeaders.push(centralHeader);
    currentOffset += localHeader.length + file.compressedData.length;
  }

  const centralDirOffset = currentOffset;
  let centralDirSize = 0;
  for (const ch of centralHeaders) centralDirSize += ch.length;

  const eocd = new Uint8Array(22);
  const eView = new DataView(eocd.buffer);
  eView.setUint32(0, 0x06054b50, true);
  eView.setUint16(4, 0, true);
  eView.setUint16(6, 0, true);
  eView.setUint16(8, fileEntries.length, true);
  eView.setUint16(10, fileEntries.length, true);
  eView.setUint32(12, centralDirSize, true);
  eView.setUint32(16, centralDirOffset, true);
  eView.setUint16(20, 0, true);

  const allParts = [...localHeaders, ...centralHeaders, eocd];
  const totalArchiveSize = allParts.reduce((acc, p) => acc + p.length, 0);
  const finalZip = new Uint8Array(totalArchiveSize);
  let writeOffset = 0;
  for (const part of allParts) {
    finalZip.set(part, writeOffset);
    writeOffset += part.length;
  }

  try {
    if (existsSync(outputFile)) {
      rmSync(outputFile, { force: true });
    }
    writeFileSync(outputFile, finalZip);
  } catch (err: any) {
    if (
      err.code === 'EUNKNOWN' ||
      err.code === 'EBUSY' ||
      err.code === 'EPERM'
    ) {
      console.warn(
        `\n\x1b[33mWarning: ${outputFile} is locked by another program (likely Firefox).\x1b[0m`,
      );
      const fallbackFile = outputFile.replace(
        /\.(zip|xpi)$/,
        `-${Date.now()}.$1`,
      );
      console.log(`Writing to fallback file instead: ${fallbackFile}`);
      writeFileSync(fallbackFile, finalZip);
    } else {
      throw err;
    }
  }
}

if (archiveType) {
  // Alias crx to zip since CRX requires private key signing. Chrome expects ZIP for Web Store or unpacked.
  const actualArchiveType = archiveType === 'crx' ? 'zip' : archiveType;
  const archiveFilename = `retop-v${VERSION}.${actualArchiveType}`;
  const archivePath = resolve(ROOT, archiveFilename);

  if (
    archiveType === 'xpi' &&
    existsSync(resolve(ROOT, 'manifest.firefox.json'))
  ) {
    writeDistManifest(resolve(ROOT, 'manifest.firefox.json'), 'manifest.json');
  }

  console.log(
    `\n\x1b[36mCreating ${archiveType.toUpperCase()} archive:\x1b[0m ${archiveFilename}...`,
  );
  createZipArchive(DIST, archivePath);

  const archiveSize = statSync(archivePath).size;
  console.log(
    `\x1b[32m✓ Archive Created!\x1b[0m (${formatBytes(archiveSize)}) → ${archiveFilename}`,
  );
}

const shouldCopy =
  process.argv.includes('--copy') || process.argv.includes('--sync');
if (shouldCopy) {
  const target = resolve(homedir(), 'storage/documents/dist');
  try {
    mkdirSync(resolve(homedir(), 'storage/documents'), { recursive: true });
    // Copy over: pruning the target could delete unrelated user files.
    cpSync(DIST, target, { recursive: true });
    console.log(`\x1b[32m✓ Synced dist/ -> ${target}\x1b[0m`);
  } catch (err) {
    console.warn(`\x1b[33mWarning: Failed to copy to ${target}\x1b[0m`, err);
  }
}
