import { describe, expect, it } from 'bun:test';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const REPO = resolve(import.meta.dir, '../../..');

describe('build --copy', () => {
  it('copies over the target without deleting unrelated files', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'retop-copy-safety-'));
    const home = join(tmp, 'home');
    const target = join(home, 'storage/documents/dist');
    mkdirSync(target, { recursive: true });
    writeFileSync(join(target, 'sentinel.txt'), 'keep me');

    // Run the real build in an isolated cwd: only dist/ and HOME differ.
    const root = join(tmp, 'build-root');
    mkdirSync(root);
    for (const dir of ['src', 'public', 'icons', 'node_modules']) {
      symlinkSync(join(REPO, dir), join(root, dir), 'dir');
    }
    for (const file of [
      'build.ts',
      'manifest.json',
      'manifest.firefox.json',
      'tsconfig.json',
      'index.html',
      'offline.html',
      'package.json',
      'bun.lock',
    ]) {
      cpSync(join(REPO, file), join(root, file));
    }

    const proc = Bun.spawnSync({
      cmd: [process.execPath, join(REPO, 'build.ts'), '--copy'],
      cwd: root,
      env: { ...process.env, HOME: home },
      stdout: 'pipe',
      stderr: 'pipe',
    });
    if (proc.exitCode !== 0) {
      throw new Error(proc.stderr.toString() + proc.stdout.toString());
    }
    expect(proc.exitCode).toBe(0);
    expect(readFileSync(join(target, 'sentinel.txt'), 'utf-8')).toBe('keep me');
    expect(existsSync(join(target, 'sw.js'))).toBe(true);
  }, 120_000);
});
