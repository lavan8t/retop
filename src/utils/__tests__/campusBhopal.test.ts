import { afterEach, describe, expect, it } from 'bun:test';
import {
  campusFromHost,
  campusLabel,
  deriveCampus,
  isVtopHost,
  usesCoursePageCascade,
} from '../campus';
import { getVtopBaseUrl } from '../vtopClient';
import { isLiveVtopContext } from '../vtopBridge';
import { isVtopDownloadUrl } from '../courseDownloads';
import {
  buildOfflineRedirectUrl,
  parseSafeVtopFromUrl,
} from '../offlineNavigation';
import { getDestinationView, isViewAvailableOnCampus } from '../routes';
import {
  getCampusLunchCol,
  getCampusSlotTimings,
  getClassesForDate,
  getGridPositions,
} from '../timetable-slots';
import { parseStudentReceipts } from '../../parsers/receipts';
import { asciiTypesForCampus, getAsciiConfig } from '../../components/asciiArt';

const originalLocation = window.location;

afterEach(() => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: originalLocation,
  });
});

describe('VIT Bhopal campus support', () => {
  it('maps the Bhopal host, rejects lookalikes, and honors stored campus', () => {
    expect(isVtopHost('vtop.vitbhopal.ac.in')).toBe(true);
    expect(isVtopHost('sub.vtop.vitbhopal.ac.in')).toBe(true);
    expect(isVtopHost('vtop.vitbhopal.ac.in.evil.com')).toBe(false);
    expect(campusFromHost('vtop.vitbhopal.ac.in')).toBe('bhopal');
    expect(campusLabel('bhopal')).toBe('BHOPAL');
    expect(getVtopBaseUrl('bhopal')).toBe('https://vtop.vitbhopal.ac.in');
    expect(deriveCampus('getretop.web.app', 'bhopal')).toBe('bhopal');
    expect(deriveCampus('vtop.vitbhopal.ac.in.evil.com', 'chennai')).toBe(
      'chennai',
    );
    expect(usesCoursePageCascade('bhopal')).toBe(true);
    expect(usesCoursePageCascade('vitap')).toBe(true);
    expect(usesCoursePageCascade('vellore')).toBe(false);
    expect(usesCoursePageCascade('chennai')).toBe(false);
    expect(asciiTypesForCampus('bhopal')).toEqual(['BPL']);
    expect(getAsciiConfig('BPL')).toBeDefined();
  });

  it('recognizes Bhopal in live context, downloads, offline redirects, and routes', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { hostname: 'vtop.vitbhopal.ac.in' },
    });
    expect(isLiveVtopContext()).toBe(true);
    expect(isVtopDownloadUrl('https://vtop.vitbhopal.ac.in/vtop/x')).toBe(true);
    expect(
      isVtopDownloadUrl('https://vtop.vitbhopal.ac.in.evil.com/vtop/x'),
    ).toBe(false);
    expect(
      buildOfflineRedirectUrl(
        'chrome-extension://ext/offline.html',
        'https://vtop.vitbhopal.ac.in/vtop/content',
      ),
    ).toBe(
      `chrome-extension://ext/offline.html?campus=bhopal&from=${encodeURIComponent('https://vtop.vitbhopal.ac.in/vtop/content')}`,
    );
    expect(
      parseSafeVtopFromUrl('https://vtop.vitbhopal.ac.in/vtop/content'),
    ).toBe('https://vtop.vitbhopal.ac.in/vtop/content');

    expect(isViewAvailableOnCampus('biometric', 'bhopal')).toBe(true);
    expect(
      getDestinationView({
        title: 'My Curriculum',
        url: 'academics/common/Curriculum',
      }),
    ).toBe('curriculum');
  });

  it('maps Bhopal unified 90-minute slots across Mon-Sat without double counting', () => {
    expect(getCampusLunchCol('bhopal')).toBe(3);
    expect(getCampusSlotTimings('bhopal').Theory).toHaveLength(8);
    expect(getCampusSlotTimings('bhopal').Theory[0]).toEqual({
      start: '08:30',
      end: '10:00',
    });
    expect(getCampusSlotTimings('bhopal').Theory[4]).toEqual({
      start: '13:15',
      end: '14:45',
    });
    expect(getGridPositions('A21+A22+A23', 'bhopal')).toEqual([
      { day: 0, col: 4 },
      { day: 2, col: 4 },
      { day: 4, col: 4 },
    ]);
    expect(getGridPositions('D13+E23', 'bhopal')).toEqual([
      { day: 5, col: 0 },
      { day: 5, col: 7 },
    ]);

    const monday = new Date(2026, 11, 28); // Mon Dec 28, 2026
    const classes = getClassesForDate(
      monday,
      [
        {
          code: 'CSE1001',
          title: 'Sample Course',
          type: 'LTP',
          credits: '4.0',
          ltpjc: '2 1 1 0 4.0',
          category: 'Core',
          slot: 'A21+A22+A23',
          venue: 'AB02-101',
          faculty: 'Faculty',
          classId: 'BL2026270500001',
          status: 'Registered and Approved',
        },
      ],
      null,
      { campus: 'bhopal' },
    );
    expect(classes).toHaveLength(1);
    expect(classes[0].time).toBe('13:15 - 14:45');
    expect(classes[0].isLab).toBe(false);
  });

  it('parses Bhopal 5-column duplicate-receipt tables without keeping the header row', () => {
    const html = `
      <input type="hidden" id="applno" value="APP123">
      <input type="hidden" id="regno" value="24XXX0001">
      <table class="table table-bordered">
        <tbody>
          <tr>
            <td>RECEIPT NUMBER</td>
            <td>DATE</td>
            <td>AMOUNT</td>
            <td>CAMPUS CODE</td>
            <td>VIEW</td>
          </tr>
          <tr>
            <td>12345</td>
            <td>10-JUL-2026</td>
            <td>10000.0</td>
            <td>BHOPAL</td>
            <td><button type="button" onclick="javascript:doDuplicateReceipt('12345/8/BPL');">View</button></td>
          </tr>
        </tbody>
      </table>
    `;
    const parsed = parseStudentReceipts(html);
    expect(parsed.applno).toBe('APP123');
    expect(parsed.regno).toBe('24XXX0001');
    expect(parsed.receipts).toEqual([
      {
        invoiceNumber: '12345/8/BPL',
        receiptNumber: '12345',
        date: '10-JUL-2026',
        amount: 10000,
        campus: 'BHOPAL',
        duplicateReceiptNo: '12345/8/BPL',
      },
    ]);
  });
});
