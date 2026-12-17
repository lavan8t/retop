import { LeaveEntry, LeaveFormSpec } from '../types/vtop';
import {
  parseHTMLFast,
  validateParsed,
  Versioned,
} from '../utils/parser-utils';
import { parseLateHourResponseMsg, parseLateHourSelectOpts } from './late-hour';

const cleanText = (s: string | null | undefined): string =>
  (s || '').replace(/\s+/g, ' ').trim();

/** Checks whether VTOP returned a module-unavailable notice for hostel leave. */
export function extractLeaveUnavailableReason(html: string): string | null {
  if (!html) return null;
  const lower = html.toLowerCase();
  if (lower.includes('day scholar')) {
    return 'Hostel leave requests are only available for hostellers.';
  }
  if (
    lower.includes('not permitted') ||
    lower.includes('not authorised') ||
    lower.includes('not authorized')
  ) {
    return 'Hostel leave is not available for your account.';
  }
  return null;
}

/**
 * Parses `hostels/student/leave/2` (`#LeaveRequestForm`) to discover
 * leave type options, proctor/approver name, and hidden/submit metadata.
 */
export function parseLeaveInitForm(html: string): Versioned<LeaveFormSpec> {
  if (!html) {
    return validateParsed(
      {
        formAvailable: false,
        leaveTypes: [],
        hiddenFields: {},
        submitUrl: 'hostels/student/leave/3',
        submitControl: 'submitControl2',
        message: 'No response from VTOP',
      },
      'leaveRequest',
    );
  }

  const unavailable = extractLeaveUnavailableReason(html);
  if (unavailable) {
    return validateParsed(
      {
        formAvailable: false,
        leaveTypes: [],
        hiddenFields: {},
        submitUrl: 'hostels/student/leave/3',
        submitControl: 'submitControl2',
        message: unavailable,
      },
      'leaveRequest',
    );
  }

  const doc = parseHTMLFast(html);
  const form = doc.getElementById('LeaveRequestForm');
  const leaveTypes = parseLateHourSelectOpts(html, 'leaveCode');

  let approver = '';
  if (form) {
    const approverLabel = form.querySelector('label[for="approver"]');
    if (approverLabel?.parentElement) {
      const span = approverLabel.parentElement.querySelector('span');
      if (span) approver = cleanText(span.textContent);
    }
  }

  const hiddenFields: Record<string, string> = {};
  let contactFieldName: string | undefined;
  if (form) {
    form.querySelectorAll('input, select, textarea').forEach((el) => {
      const name = el.getAttribute('name')?.trim();
      if (!name || name === '_csrf' || name === 'authorizedID') return;
      const type = (el.getAttribute('type') || '').toLowerCase();
      if (type === 'hidden') {
        hiddenFields[name] = el.getAttribute('value') || '';
      }
      if (/contact|mobile|phone|msisdn/i.test(name)) {
        contactFieldName = name;
      }
    });
  }

  const submitBtn =
    form?.querySelector('[data-urlText], [data-urltext]') ||
    doc.querySelector('#submitControl2');
  const submitUrl =
    submitBtn?.getAttribute('data-urlText')?.trim() ||
    submitBtn?.getAttribute('data-urltext')?.trim() ||
    'hostels/student/leave/3';
  const submitControl =
    submitBtn?.getAttribute('data-controlName')?.trim() ||
    submitBtn?.getAttribute('data-controlname')?.trim() ||
    'submitControl2';

  const msgText =
    cleanText(
      doc.querySelector('#DataBlockMessage, .alert, .text-danger')?.textContent,
    ) || undefined;

  return validateParsed(
    {
      formAvailable: Boolean(form && leaveTypes.length > 0),
      approver: approver || undefined,
      leaveTypes,
      hiddenFields,
      submitUrl,
      submitControl,
      contactFieldName,
      message: msgText,
    },
    'leaveRequest',
  );
}

/**
 * Parses `hostels/student/leave/4` (active/pending) or `/6` (history) rows.
 */
export function parseLeaveRows(html: string): Versioned<LeaveEntry[]> {
  if (!html) return validateParsed([], 'leaveRequest');
  const doc = parseHTMLFast(html);
  const tables = Array.from(doc.querySelectorAll('table'));
  const table =
    tables.find((t) => {
      const txt = (t.textContent || '').toLowerCase();
      return txt.includes('leave') || t.querySelectorAll('tr').length > 1;
    }) || tables[0];

  if (!table) return validateParsed([], 'leaveRequest');

  const rows = Array.from(table.querySelectorAll('tr'));
  const headerRow = rows.find((r) => r.querySelectorAll('th').length > 0);
  const headers = headerRow
    ? Array.from(headerRow.querySelectorAll('th')).map((th) =>
        cleanText(th.textContent).toLowerCase(),
      )
    : [];

  const idxOf = (matchers: string[]) =>
    headers.findIndex((h) => matchers.some((m) => h.includes(m)));

  const typeIdx = idxOf(['type']);
  const fromIdx = idxOf(['from']);
  const toIdx = idxOf(['to']);
  const placeIdx = idxOf(['place']);
  const reasonIdx = idxOf(['reason']);
  const statusIdx = idxOf(['status']);
  const appliedIdx = headers.findIndex(
    (h) =>
      (h.includes('apply') || h.includes('applied') || h.includes('date')) &&
      !h.includes('from') &&
      !h.includes('to'),
  );
  const contactIdx = idxOf(['contact', 'mobile', 'phone']);
  const approvedByIdx = idxOf([
    'approved by',
    'approver',
    'warden',
    'authority',
    'action by',
    'approved',
  ]);

  const entries: LeaveEntry[] = [];
  for (const row of rows) {
    const tds = Array.from(row.querySelectorAll('td'));
    if (tds.length === 0) continue;
    const texts = tds.map((td) => cleanText(td.textContent));
    if (texts.length < 3) continue;

    const idInput = row.querySelector(
      'input[name*="leave"], input[name*="id"], input[type="hidden"], input[type="checkbox"], input[type="radio"]',
    ) as HTMLInputElement | null;
    const rowHtml = row.innerHTML || '';
    const idVal =
      idInput?.getAttribute('value')?.trim() ||
      rowHtml.match(/leaveId=([^&"'\s]+)/i)?.[1] ||
      '';

    const cancelEl = row.querySelector(
      'input[data-controlname="cancelButton"], input[data-urltext], button[data-controlname="cancelButton"], button[data-urltext]',
    );
    const cancelUrl =
      cancelEl?.getAttribute('data-urltext')?.trim() ||
      cancelEl?.getAttribute('data-urlText')?.trim() ||
      undefined;
    const cancelControl =
      cancelEl?.getAttribute('data-controlname')?.trim() ||
      cancelEl?.getAttribute('data-controlName')?.trim() ||
      undefined;

    const getCol = (idx: number, fallback: number) =>
      idx >= 0 && idx < texts.length ? texts[idx] : texts[fallback] || '';

    entries.push({
      id: idVal,
      leaveType: getCol(typeIdx, 1),
      fromDateTime: getCol(fromIdx, 2),
      toDateTime: getCol(toIdx, 3),
      place: getCol(placeIdx, 4),
      reason: getCol(reasonIdx, 5),
      contactNo:
        contactIdx >= 0 && contactIdx < texts.length ? texts[contactIdx] : '',
      appliedDate:
        appliedIdx >= 0 && appliedIdx < texts.length ? texts[appliedIdx] : '',
      status:
        statusIdx >= 0 && statusIdx < texts.length
          ? texts[statusIdx]
          : texts[texts.length - 1] || '',
      approvedBy:
        approvedByIdx >= 0 && approvedByIdx < texts.length
          ? texts[approvedByIdx]
          : texts.length >= 9
            ? texts[texts.length - 2]
            : '',
      cancelUrl,
      cancelControl,
    });
  }

  return validateParsed(entries, 'leaveRequest');
}

export function isActiveLeaveStatus(status: string): boolean {
  const upper = status.toUpperCase();
  return (
    upper.includes('WAITING') ||
    upper.includes('PENDING') ||
    upper.includes('APPLIED') ||
    upper.includes('RAISED')
  );
}

/** Parses submit/cancel feedback using shared VTOP message extraction rules. */
export function parseLeaveActionMsg(html: string): Versioned<{
  ok: boolean;
  text: string;
}> {
  const base = parseLateHourResponseMsg(html);
  const msg = base.text;
  const upper = msg.toUpperCase();
  const duplicatePending =
    upper.includes('ALREADY') &&
    (upper.includes('PENDING') || upper.includes('APPROVAL'));
  const cancelledOk = upper.includes('CANCEL') && base.ok;

  if (duplicatePending) {
    return validateParsed(
      {
        ok: false,
        text: 'You already have a leave request awaiting approval. Cancel or wait for it before applying again.',
      },
      'leaveRequest',
    );
  }
  return validateParsed(
    {
      ok: base.ok || cancelledOk,
      text: msg,
    },
    'leaveRequest',
  );
}
