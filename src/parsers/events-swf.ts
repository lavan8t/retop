import {
  SwfBoardMemberCertificateItem,
  SwfEventItem,
  SwfEventsData,
  SwfRegisteredEventItem,
} from '../types/vtop';
import {
  parseHTMLFast,
  validateParsed,
  Versioned,
} from '../utils/parser-utils';

const clean = (s: string | null | undefined): string =>
  (s || '').replace(/\s+/g, ' ').trim();

function extractDescriptionFromCol(descCol: Element): {
  modalId: string;
  targetId: string;
  description: string;
} {
  const modal = descCol.querySelector('.modal');
  const modalId = modal?.getAttribute('id')?.trim() || '';
  const descBtn = descCol.querySelector('button, [data-target]');
  const targetId = (descBtn?.getAttribute('data-target') || '')
    .replace(/^#/, '')
    .trim();
  const description = clean(modal?.querySelector('.modal-body')?.textContent);
  return { modalId, targetId, description };
}

/**
 * Parses `/vtop/event/swf/loadEventRegistration` into upcoming events,
 * registered events, and board member certificates.
 */
export function parseSwfEvents(html: string): Versioned<SwfEventsData> {
  const empty: SwfEventsData = {
    upcomingEvents: [],
    registeredEvents: [],
    boardMemberCertificates: [],
  };
  if (!html) return validateParsed(empty, 'swfEvents');

  const doc = parseHTMLFast(html);
  const successMessage =
    clean(doc.getElementById('error1')?.textContent) || undefined;
  const errorMessage =
    clean(doc.getElementById('error2')?.textContent) || undefined;

  const upcomingEvents: SwfEventItem[] = [];
  const table1 = doc.querySelector('table#dataTable1');
  if (table1) {
    for (const row of Array.from(table1.querySelectorAll('tbody tr'))) {
      const cols = Array.from(row.querySelectorAll('td'));
      if (cols.length < 10) continue;

      const title = clean(cols[2].textContent);
      if (!title) continue;

      const { modalId, targetId, description } = extractDescriptionFromCol(
        cols[3],
      );
      const regCol = cols[9];
      const regBtn = regCol.querySelector(
        'button, input[type="button"], a[onclick*="doEventRegistraiton"]',
      );
      const onclick = regBtn?.getAttribute('onclick') || '';
      const regMatch = onclick.match(
        /doEventRegistraiton\s*\(\s*['"]([^'"]+)['"]\s*\)/,
      );
      const btnEventId = regMatch?.[1]?.trim() || '';
      const eventId = btnEventId || modalId || targetId;

      const regText = clean(regCol.textContent);
      const isRegistrationOpen =
        Boolean(regBtn) && !regText.toLowerCase().includes('closed');

      upcomingEvents.push({
        eventId,
        serialNo: clean(cols[0].textContent),
        association: clean(cols[1].textContent),
        title,
        description,
        eventDate: clean(cols[4].textContent),
        eventTime: clean(cols[5].textContent),
        days: clean(cols[6].textContent),
        registrationDate: clean(cols[7].textContent),
        venue: clean(cols[8].textContent),
        isRegistrationOpen,
        registrationStatusText: isRegistrationOpen
          ? 'Register'
          : regText || 'Closed',
      });
    }
  }

  const registeredEvents: SwfRegisteredEventItem[] = [];
  const table2 = doc.querySelector('table#dataTable2');
  if (table2) {
    for (const row of Array.from(table2.querySelectorAll('tbody tr'))) {
      const cols = Array.from(row.querySelectorAll('td'));
      if (cols.length < 10) continue;

      const title = clean(cols[2].textContent);
      if (!title) continue;

      const { modalId, targetId, description } = extractDescriptionFromCol(
        cols[3],
      );

      const certCol = cols[10];
      const certBtn = certCol?.querySelector(
        'button[name="downloadBtn1"], #downloadBtn1, button[data-eventid]',
      );
      const certEventId = certBtn?.getAttribute('data-eventid')?.trim() || '';
      const hasCertificate = Boolean(certBtn);
      const certText = clean(certCol?.textContent);
      const certificateStatus =
        !hasCertificate && certText ? certText : undefined;

      const achieverCol = cols[11];
      const achieverBtn = achieverCol?.querySelector(
        'button[name="downloadBtn2"], #downloadBtn2, button[data-eventid]',
      );
      const achieverEventId =
        achieverBtn?.getAttribute('data-eventid')?.trim() || '';
      const hasAchieverCertificate = Boolean(achieverBtn);

      const eventId = certEventId || achieverEventId || modalId || targetId;

      registeredEvents.push({
        eventId,
        serialNo: clean(cols[0].textContent),
        association: clean(cols[1].textContent),
        title,
        description,
        eventDate: clean(cols[4].textContent),
        eventTime: clean(cols[5].textContent),
        days: clean(cols[6].textContent),
        registrationDate: clean(cols[7].textContent),
        venue: clean(cols[8].textContent),
        isRegistrationOpen: false,
        registrationStatusText: clean(cols[9].textContent),
        status: clean(cols[9].textContent),
        hasCertificate,
        certificateStatus,
        hasAchieverCertificate,
      });
    }
  }

  const boardMemberCertificates: SwfBoardMemberCertificateItem[] = [];
  const table3 = doc.querySelector('table#dataTable3');
  if (table3) {
    for (const row of Array.from(table3.querySelectorAll('tbody tr'))) {
      const cols = Array.from(row.querySelectorAll('td'));
      if (cols.length < 5) continue;
      const btn = cols[4].querySelector(
        'button[name="downloadBtn"], button[data-associationid]',
      );
      boardMemberCertificates.push({
        serialNo: clean(cols[0].textContent),
        year: clean(cols[1].textContent),
        clubName: clean(cols[2].textContent),
        position: clean(cols[3].textContent),
        associationId: btn?.getAttribute('data-associationid')?.trim() || '',
        generatedYear: btn?.getAttribute('data-generatedyear')?.trim() || '',
        roleId: btn?.getAttribute('data-roleid')?.trim() || '',
      });
    }
  }

  return validateParsed(
    {
      upcomingEvents,
      registeredEvents,
      boardMemberCertificates,
      successMessage,
      errorMessage,
    },
    'swfEvents',
  );
}
