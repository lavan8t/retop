import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';

const offline = readFileSync(
  new URL('../../offline.tsx', import.meta.url),
  'utf8',
);

describe('offline active-user lookup', () => {
  it('matches the lowercase active-user key against uppercase cached registration numbers', () => {
    // A backup import writes retop_active_user in lowercase; the cached users
    // keep the original case. A case-sensitive find silently picks users[0].
    expect(offline).toContain(
      'users.find((u) => u.regNo.toUpperCase() === activeRegNo)',
    );
    expect(offline).toContain(').toUpperCase();');
    expect(offline).not.toContain('users.find((u) => u.regNo === activeRegNo)');
  });
});
