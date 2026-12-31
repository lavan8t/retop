import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import { getParserForKey, VTOPNetwork } from '../network';
import { parseCoursePage } from '../../parsers/course-page';

describe('screen caching coverage', () => {
  const beforeHost = window.location.hostname;

  beforeEach(() => {
    Object.defineProperty(window.location, 'hostname', {
      configurable: true,
      value: 'vtop.vit.ac.in',
    });
  });

  afterEach(() => {
    Object.defineProperty(window.location, 'hostname', {
      configurable: true,
      value: beforeHost,
    });
  });

  it('registers parseCoursePage for consolidated options and course details cache keys', () => {
    expect(getParserForKey('course_page_consolidated')).toBe(parseCoursePage);
    expect(getParserForKey('course_details_VL20262701_12345_TH')).toBe(
      parseCoursePage,
    );
  });

  it('caches finance receipt HTML and passes forceRefresh through course detail requests', async () => {
    const net = new VTOPNetwork('csrf', '24BDS0155');
    const calls: { key: string; force: boolean; ttl: number | undefined }[] =
      [];
    (net as any).fetchWithCache = (
      key: string,
      _fetcher: () => Promise<string>,
      force = false,
      ttl?: number,
    ) => {
      calls.push({ key, force, ttl });
      return Promise.resolve('<html></html>');
    };

    await net.getCourseDetails('VL20262701', '99999', 'TH', false);
    await net.getCourseDetails('VL20262701', '99999', 'TH', true);
    await net.getFinanceReceiptHtml('INV001', 'APP001');
    await net.getStudentGrades('VL20252601', false, true);

    expect(calls).toEqual([
      {
        key: 'course_details_VL20262701_99999_TH',
        force: false,
        ttl: undefined,
      },
      {
        key: 'course_details_VL20262701_99999_TH',
        force: true,
        ttl: undefined,
      },
      { key: 'finance_receipt_INV001_APP001', force: false, ttl: undefined },
      { key: 'grades_data_VL20252601', force: false, ttl: Infinity },
    ]);
  });

  it('caches all VIT-AP course page cascade requests', async () => {
    Object.defineProperty(window.location, 'hostname', {
      configurable: true,
      value: 'vtop.vitap.ac.in',
    });
    const net = new VTOPNetwork('csrf', '26BEE7068');
    const keys: string[] = [];
    (net as any).fetchWithCache = (key: string) => {
      keys.push(key);
      return Promise.resolve('');
    };

    await net.getApCoursePageShell();
    await net.getApCourseOptions('AP2026273');
    await net.getApSlots('CLS1', 'AP2026273');
    await net.getApFaculty('CLS1', '4058', 'AP2026273');
    await net.getApCourseDetail('CLS1', '4058', 'BAIJU B V', 'AP2026273');

    expect(keys).toEqual([
      'ap_course_page_shell',
      'ap_course_options_AP2026273',
      'ap_course_slots_AP2026273_CLS1',
      'ap_course_faculty_AP2026273_CLS1_4058',
      'ap_course_detail_AP2026273_CLS1_4058_BAIJU_B_V',
    ]);
  });
});
