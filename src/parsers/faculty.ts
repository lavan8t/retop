import { FacultyProfile, FacultySearchHit } from '../types/vtop';
import {
  parseHTMLFast,
  validateParsed,
  Versioned,
} from '../utils/parser-utils';

const EMP_ID_RE = /^[A-Za-z]{0,3}\d+$/;
const clean = (s: string | null | undefined): string =>
  (s || '').replace(/\s+/g, ' ').trim();

/**
 * Parses search hits from `/vtop/hrms/EmployeeSearchForStudent`.
 */
export function parseFacultySearchResults(
  html: string,
): Versioned<FacultySearchHit[]> {
  if (!html) return validateParsed([], 'faculty');
  const doc = parseHTMLFast(html);
  const hits: FacultySearchHit[] = [];

  for (const row of Array.from(doc.querySelectorAll('table tr'))) {
    const actionEls = Array.from(row.querySelectorAll('button[id], td[id]'));
    const empId =
      actionEls
        .map((el) => (el.getAttribute('id') || '').trim())
        .find((id) => id.length > 0 && /^\d+$/.test(id)) || '';
    if (!empId) continue;

    const cells = Array.from(row.querySelectorAll('td'))
      .map((td) => clean(td.textContent))
      .filter((t) => t.length > 0 && !EMP_ID_RE.test(t));

    if (
      cells.length === 0 ||
      cells[0].toLowerCase().includes('name of the faculty')
    ) {
      continue;
    }

    hits.push({
      empId,
      name: cells[0] || '',
      designation: cells[1] || '',
      school: cells[2] || '',
    });
  }

  return validateParsed(hits, 'faculty');
}

/**
 * Parses detailed faculty card + embedded photo from `/vtop/hrms/EmployeeSearch1ForStudent`.
 */
export function parseFacultyProfile(
  html: string,
  empId: string,
): Versioned<FacultyProfile> | null {
  if (!html) return null;
  const doc = parseHTMLFast(html);

  let foundAny = false;
  const profile: FacultyProfile = {
    empId,
    name: '',
    designation: '',
    department: '',
    school: '',
    email: '',
    cabin: '',
  };

  for (const row of Array.from(doc.querySelectorAll('table tr'))) {
    const cells = Array.from(row.querySelectorAll('td'));
    if (cells.length < 2) continue;

    const label = clean(cells[0].textContent)
      .toLowerCase()
      .replace(/[:\s]+$/g, '');
    const value = clean(cells[1].textContent);

    if (
      label.startsWith('name of the faculty') ||
      label.startsWith('faculty name')
    ) {
      profile.name = value;
      foundAny = true;
    } else if (label.startsWith('designation')) {
      profile.designation = value;
      foundAny = true;
    } else if (
      label.startsWith('name of department') ||
      label.startsWith('department')
    ) {
      profile.department = value;
      foundAny = true;
    } else if (label.startsWith('school')) {
      profile.school = value;
      foundAny = true;
    } else if (label.startsWith('e-mail') || label.startsWith('email')) {
      profile.email = value;
      foundAny = true;
    } else if (label.startsWith('cabin')) {
      profile.cabin = value;
      foundAny = true;
    }
  }

  const photo = Array.from(doc.querySelectorAll('img[src]'))
    .map((img) => (img.getAttribute('src') || '').trim())
    .find((src) => src.startsWith('data:image/'));
  if (photo) profile.photoDataUrl = photo;

  return foundAny ? validateParsed(profile, 'faculty') : null;
}
