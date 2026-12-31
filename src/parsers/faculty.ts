import { FacultyProfile, FacultySearchHit } from '../types/vtop';
import {
  parseHTMLFast,
  validateParsed,
  Versioned,
} from '../utils/parser-utils';

const EMP_ID_RE = /^[A-Za-z]{0,3}\d+$/;
const TITLE_PREFIX_RE = /\b(dr|prof|mr|ms|mrs)\.?\s+/gi;
const clean = (s: string | null | undefined): string =>
  (s || '').replace(/\s+/g, ' ').trim();

/**
 * Extracts a numeric/alphanumeric employee ID from a timetable/attendance
 * faculty string like "12345 - DR. JANE DOE - SCOPE".
 */
export function extractFacultyEmpId(raw: string): string | null {
  if (!raw) return null;
  for (const part of raw.split(/\s*-\s*/)) {
    const trimmed = part.trim();
    if (trimmed && EMP_ID_RE.test(trimmed)) return trimmed;
  }
  return null;
}

/**
 * Canonical faculty name with employee ID, honorific titles, school suffix,
 * and punctuation stripped so timetable/attendance/profile names match.
 */
export function normalizeFacultyName(raw: string): string {
  if (!raw) return '';
  const segment = raw
    .split(/\s*-\s*/)
    .map((p) => p.trim())
    .find((p) => p.length > 0 && !EMP_ID_RE.test(p));
  if (!segment) return '';
  return segment
    .replace(TITLE_PREFIX_RE, '')
    .replace(/[^A-Za-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function facultyKey(raw: string): string {
  return normalizeFacultyName(raw).toLowerCase();
}

/** Display-friendly faculty name extracted from a raw VTOP string. */
export function formatFacultyDisplayName(raw: string): string {
  const segment = raw
    .split(/\s*-\s*/)
    .map((p) => p.trim())
    .find((p) => p.length > 0 && !EMP_ID_RE.test(p));
  const base = (segment || raw || '').replace(/\s+/g, ' ').trim();
  if (!base) return '';
  return base.replace(/\b([a-zA-Z])([a-zA-Z]*)\b/g, (_m, first, rest) => {
    const word = first + rest;
    if (/^(dr|mr|ms|er)$/i.test(word)) {
      return first.toUpperCase() + rest.toLowerCase();
    }
    if (word.length <= 2 && word === word.toUpperCase()) return word;
    return first.toUpperCase() + rest.toLowerCase();
  });
}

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

/**
 * Defensively parses VTOP's `hrms/viewHodDeanDetails` HTML into Dean & HoD
 * FacultyProfile entries (ported from retop-app's VtopFacultyApi.kt).
 */
export function parseHodDeanDetails(html: string): Versioned<FacultyProfile[]> {
  if (!html) return validateParsed([], 'faculty');
  const doc = parseHTMLFast(html);
  const results: FacultyProfile[] = [];
  const seenTables = new Set<Element>();

  const extractFromTable = (table: Element, roleHint: string) => {
    const fields: Record<string, string> = {};
    let photo =
      table
        .querySelector('img[src^="data:image/"]')
        ?.getAttribute('src')
        ?.trim() || '';

    for (const row of Array.from(table.querySelectorAll('tr'))) {
      const cells = Array.from(row.querySelectorAll('th, td'));
      if (cells.length >= 2) {
        const key = clean(cells[0].textContent).toLowerCase().replace(/:$/, '');
        const value = clean(cells[1].textContent);
        if (key && value) fields[key] = value;
        if (!photo) {
          photo =
            cells[1]
              .querySelector('img[src^="data:image/"]')
              ?.getAttribute('src')
              ?.trim() || '';
        }
      } else if (cells.length === 1 && !photo) {
        photo =
          cells[0]
            .querySelector('img[src^="data:image/"]')
            ?.getAttribute('src')
            ?.trim() || '';
      }
    }

    const entries = Object.entries(fields);
    const findVal = (pred: (k: string) => boolean) =>
      entries.find(([k]) => pred(k))?.[1] || '';

    const name = findVal((k) => k.includes('name'));
    if (!name) return;

    const rawEmpId = findVal((k) => k.includes('emp') || k === 'id');
    const empId =
      rawEmpId ||
      `lead_${roleHint.toLowerCase()}_${name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')}`;
    const rawDesignation = findVal(
      (k) => k.includes('designation') || k.includes('role'),
    );

    results.push({
      empId,
      name,
      designation: rawDesignation || roleHint || '',
      department: findVal(
        (k) => k.includes('department') || k.includes('dept'),
      ),
      school: findVal((k) => k.includes('school')),
      email: findVal((k) => k.includes('mail')),
      cabin: findVal(
        (k) =>
          k.includes('cabin') || k.includes('room') || k.includes('office'),
      ),
      ...(photo ? { photoDataUrl: photo } : {}),
    });
  };

  const hintFromText = (txt: string): string => {
    const low = txt.toLowerCase();
    if (low.includes('dean')) return 'Dean';
    if (low.includes('hod') || low.includes('head')) return 'HoD';
    return '';
  };

  const containers = Array.from(
    doc.querySelectorAll('.card, .box, .panel, div[class*="card"], table'),
  );
  for (const el of containers) {
    if (el.tagName.toLowerCase() === 'table') {
      if (seenTables.has(el)) continue;
      seenTables.add(el);
      const heading = el.previousElementSibling?.textContent || '';
      extractFromTable(el, hintFromText(heading));
    } else {
      const nestedTables = Array.from(el.querySelectorAll('table'));
      if (nestedTables.length === 1) {
        const tbl = nestedTables[0];
        if (seenTables.has(tbl)) continue;
        seenTables.add(tbl);
        const headerText =
          el.querySelector(
            'h1, h2, h3, h4, h5, .card-header, .box-title, .panel-heading',
          )?.textContent || '';
        extractFromTable(tbl, hintFromText(headerText));
      }
    }
  }

  const deduped: FacultyProfile[] = [];
  const seenKeys = new Set<string>();
  for (const p of results) {
    const key = p.empId || p.name.toLowerCase();
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    deduped.push(p);
  }
  return validateParsed(deduped, 'faculty');
}
