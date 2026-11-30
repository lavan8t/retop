import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const offline = readFileSync(
  new URL('../../offline.tsx', import.meta.url),
  'utf8',
);

describe('offline account dedup', () => {
  it('carries the campus into the cached user so the dashboard keeps the right one', () => {
    const dedup = offline.match(
      /cleanUsersMap\.set\(key,\s*\{([\s\S]*?)\}\);/,
    )?.[1];
    expect(dedup).toContain('campus: rawUser.campus || existing?.campus');
    // launchDashboard persists that campus into the profile record.
    expect(offline).toContain("campus: user.campus || 'vellore'");
  });
});
