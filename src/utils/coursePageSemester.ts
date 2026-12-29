/**
 * Last-picked Course Page semester, scoped by the active account so one
 * student's choice never leaks into another's. Mirrors attendanceSemester.
 */
import { currentCacheAccount } from './attendanceSemester';

const MAX_SEM_ID_LENGTH = 64;

export const coursePageSemesterKey = (
  account: string = currentCacheAccount(),
): string =>
  `retop_cp_sem_${(account || currentCacheAccount()).trim() || 'anon'}`;

export function readLastCoursePageSemester(account?: string): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(coursePageSemesterKey(account));
    if (!raw) return null;
    const semId = raw.trim();
    return semId && semId.length <= MAX_SEM_ID_LENGTH ? semId : null;
  } catch {
    return null;
  }
}

export function writeLastCoursePageSemester(
  semId: string,
  account?: string,
): void {
  if (typeof localStorage === 'undefined') return;
  const value = String(semId ?? '').trim();
  if (!value || value.length > MAX_SEM_ID_LENGTH) return;
  try {
    localStorage.setItem(coursePageSemesterKey(account), value);
  } catch {}
}
