import {
  setCachedData,
  getCachedDataWithTimestamp,
  removeCacheKey,
  scopedCacheKey,
} from './cache';
import { useAppStore } from '../store/appStore';
import {
  parseAcademicStats,
  parseCourseDetails,
  parseDigitalAssignments,
} from '../parsers/dashboard';
import { parseEvents } from '../parsers/events';
import { parseSemesters, parseTimetable } from '../parsers/timetable';
import {
  parseCalendarSemesters,
  parseCalendarGroupsAndMonths,
} from '../parsers/calendar';
import { parseMarksSemesters, parseStudentMarks } from '../parsers/marks';
import {
  parseGradesSemesters,
  parseGrades,
  parseGradeHistory,
  parseGradeDetails,
} from '../parsers/grades';
import {
  parseDASemesters,
  parseDACourses,
  parseDAAssignments,
} from '../parsers/digital-assignments';
import {
  parseStudentAttendance,
  parseAttendanceDetail,
} from '../parsers/attendance';
import {
  parseExamSemesters,
  parseExamScheduleData,
} from '../parsers/exam-schedule';
import { parseStudentProfile } from '../parsers/profile';
import {
  parseCurriculumDashboard,
  parseCurriculumCourses,
} from '../parsers/curriculum';
import { parseLateHourRows } from '../parsers/late-hour';
import { parseLeaveRows } from '../parsers/leave';
import { parseStudentReceipts } from '../parsers/receipts';
import { parseSwfEvents } from '../parsers/events-swf';
import { parseCoursePage } from '../parsers/course-page';
import {
  executeVtopRequest,
  isNativeAndroidBridgeAvailable,
} from './vtopBridge';
import { getVtopBaseUrl, VtopCampus } from './vtopClient';
import { currentCampus, isVtopHost, usesCoursePageCascade } from './campus';
import {
  createSessionFacts,
  extractCsrfFromHtml,
  extractRegNoFromHtml,
  isSessionExpiredHtml,
  readApiAuthorizedId,
  readSessionFactsFromDocument,
  SESSION_EXPIRED_MESSAGE,
  type VtopSession,
} from './sessionFacts';
import { currentAuthId } from './attendanceSemester';
import { stripProfilePhotosForCache } from './profileCache';
import { Versioned } from '../parsers/version';
import { LeaveEntry, PaymentReceiptsData, SwfEventsData } from '../types/vtop';

/**
 * Offline gate for cached reads: the bundled offline demo surface, a real
 * offline browser, or a non-VTOP origin skips the network entirely.
 */
const isOfflineNetworkEnv = (): boolean =>
  !isNativeAndroidBridgeAvailable() &&
  ((typeof window !== 'undefined' && (window as any).__RETOP_OFFLINE__) ||
    (typeof navigator !== 'undefined' && !navigator.onLine) ||
    (typeof location !== 'undefined' &&
      !isVtopHost(location.hostname) &&
      !location.protocol.includes('chrome-extension') &&
      !location.protocol.includes('moz-extension')));

/**
 * Offline gate for live VTOP requests. Same surface/origin rules as the
 * cache-read gate, except a browser-reported offline state
 * (`navigator.onLine`) does not block the request here.
 */
const isOfflineRequestEnv = (): boolean =>
  !isNativeAndroidBridgeAvailable() &&
  ((typeof window !== 'undefined' && (window as any).__RETOP_OFFLINE__) ||
    (typeof location !== 'undefined' &&
      !isVtopHost(location.hostname) &&
      !location.protocol.includes('chrome-extension') &&
      !location.protocol.includes('moz-extension')));

export const getParserForKey = (
  key: string,
): ((html: string) => any) | null => {
  if (key === 'dashboard_stats') return parseAcademicStats;
  if (key === 'dashboard_attendance') return parseCourseDetails;
  if (key === 'dashboard_da') return parseDigitalAssignments;
  if (key === 'dashboard_events') return parseEvents;
  if (key === 'tt_semester_list' || key === 'tt_semesters')
    return parseSemesters;
  if (key === 'cal_semester_list' || key === 'cal_semesters')
    return parseCalendarSemesters;
  if (key === 'exam_schedule_view' || key === 'exam_semesters')
    return parseExamSemesters;
  if (
    key === 'marks_view' ||
    key === 'marks_view_initial' ||
    key === 'marks_semesters' ||
    key === 'marks_semester_list'
  )
    return parseMarksSemesters;
  if (
    key === 'grades_view' ||
    key === 'grades_semesters' ||
    key === 'grades_semester_list'
  )
    return parseGradesSemesters;
  if (
    key === 'grade_history_data' ||
    key === 'grade_history_data_v2' ||
    key === 'student_grade_history'
  )
    return parseGradeHistory;
  if (key === 'curriculum_dashboard' || key === 'curriculum')
    return parseCurriculumDashboard;
  if (key === 'student_profile_data' || key === 'student_profile')
    return parseStudentProfile;
  if (key === 'late_hour_status' || key === 'late_hour_history')
    return parseLateHourRows;
  if (key === 'leave_status' || key === 'leave_history') return parseLeaveRows;
  if (key === 'student_receipts') return parseStudentReceipts;
  if (key === 'swf_events') return parseSwfEvents;
  if (key === 'course_page_consolidated') return parseCoursePage;
  if (key === 'da_semester_list' || key === 'da_semesters')
    return parseDASemesters;

  if (key.startsWith('course_details_')) return parseCoursePage;

  if (key.startsWith('attendance_detailed_')) return parseStudentAttendance;
  if (key.startsWith('attendance_records_')) return parseAttendanceDetail;
  if (key.startsWith('tt_') || key.startsWith('timetable_'))
    return parseTimetable;
  if (key.startsWith('marks_data_')) return parseStudentMarks;
  if (key.startsWith('grades_data_')) return parseGrades;
  if (key.startsWith('grade_details_')) return parseGradeDetails;
  if (key.startsWith('da_courses_')) return parseDACourses;
  if (key.startsWith('da_class_') || key.startsWith('da_view_'))
    return parseDAAssignments;
  if (key.startsWith('exam_schedule_data_')) return parseExamScheduleData;
  if (key.startsWith('curriculum_cat_')) return parseCurriculumCourses;
  if (key.startsWith('cal_groups_')) return parseCalendarGroupsAndMonths;

  return null;
};

export type VtopNetworkErrorReason =
  | 'http_error'
  | 'network_halted'
  | 'download_failed'
  | 'invalid_response'
  | 'session_expired'
  | 'empty_response';

/** Network failures carry a reason so UI owners can choose the notification. */
export class VtopNetworkError extends Error {
  constructor(
    public readonly reason: VtopNetworkErrorReason,
    message: string,
  ) {
    super(message);
    this.name = 'VtopNetworkError';
  }
}

/** Turns a typed network failure into a message for dialogs/snackbars. */
export function describeNetworkError(error: unknown, fallback: string): string {
  if (!(error instanceof VtopNetworkError)) return fallback;
  if (error.reason === 'session_expired') return SESSION_EXPIRED_MESSAGE;
  return error.message || fallback;
}

export async function diagnoseNetworkError(): Promise<string> {
  // 1. Check internet connectivity first
  let hasInternet = typeof navigator !== 'undefined' ? navigator.onLine : true;
  if (hasInternet) {
    try {
      await window.fetch('https://www.google.com/generate_204', {
        method: 'HEAD',
        mode: 'no-cors',
        cache: 'no-store',
        signal: AbortSignal.timeout(2500),
      });
      hasInternet = true;
    } catch {
      hasInternet = false;
    }
  }

  if (!hasInternet) {
    return 'No internet connection. Please check your network.';
  }

  // 2. Internet is working, now test VTOP server & session status
  try {
    const res = await window.fetch('/vtop/open/page', {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok) {
      if (res.status === 401 || res.status === 403) {
        return SESSION_EXPIRED_MESSAGE;
      }
      return 'VTOP server is slow or unreachable. You may need to log in again.';
    }

    const html = await res.text();
    if (
      isSessionExpiredHtml(html) ||
      html.includes('login') ||
      html.includes('authorizedID') ||
      html.includes('vtopLogin') ||
      html.includes('Session Expired')
    ) {
      return SESSION_EXPIRED_MESSAGE;
    }
  } catch {
    return 'VTOP is slow or unreachable. You may need to log in again.';
  }

  return 'VTOP is slow or unreachable. You may need to log in again.';
}

export class VTOPNetwork {
  /** The one session seam; csrf/authorizedID below are read-only adapters. */
  public readonly session: VtopSession;

  public get csrf(): string {
    return this.session.csrf;
  }

  public get authorizedID(): string {
    return this.session.regNo;
  }

  public static has404Error = false;
  private static hasDiagnosticRun = false;
  private static activeInstances: Set<VTOPNetwork> = new Set();
  private static domObserverInitialized = false;

  public static handleNetworkFailure(reason?: string, isFatal = false) {
    // Never trigger fatal lock if device is offline
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    if (isFatal) {
      VTOPNetwork.has404Error = true;

      if (!VTOPNetwork.hasDiagnosticRun) {
        VTOPNetwork.hasDiagnosticRun = true;

        return diagnoseNetworkError().then((msg) => {
          window.dispatchEvent(
            new CustomEvent('retop-toast', {
              detail: { message: msg, type: 'error' },
            }),
          );
          if (msg === SESSION_EXPIRED_MESSAGE) {
            const { hostname, pathname } = window.location;
            const onVtop = isVtopHost(hostname);
            const onAuthRoute =
              /\/vtop\/(login|vtopLogin|open\/page|prelogin)/.test(pathname);
            if (onVtop && !onAuthRoute) {
              window.location.assign('/vtop/login');
              return;
            }
          }
          // Transient failure (or already on a login route): allow requests again.
          VTOPNetwork.resetNetworkErrorState();
        });
      }
    }
  }

  public static resetNetworkErrorState() {
    VTOPNetwork.has404Error = false;
    VTOPNetwork.hasDiagnosticRun = false;
  }

  private static setupDOMTokenObserver() {
    if (typeof window !== 'undefined' && !VTOPNetwork.domObserverInitialized) {
      VTOPNetwork.domObserverInitialized = true;
      window.addEventListener('online', () => {
        VTOPNetwork.resetNetworkErrorState();
      });
    }
  }

  public syncTokensFromDOM() {
    VTOPNetwork.setupDOMTokenObserver();
    if (typeof document === 'undefined') return;
    this.session.refresh();
  }

  private static requestTimestamps: number[] = [];

  private inFlightRequests: Map<string, Promise<string>> = new Map();

  private async enforceRateLimit() {
    const MIN_COOLDOWN = 500; // 0.5s minimum between requests
    const MAX_REQUESTS = 60; // 60 requests per minute
    const WINDOW_MS = 60000; // 1 minute

    const now = Date.now();
    let projectedTime = now;

    // Keep only timestamps within the rolling window (or in the future)
    VTOPNetwork.requestTimestamps = VTOPNetwork.requestTimestamps.filter(
      (t) => now - t < WINDOW_MS,
    );

    // 1. Enforce minimum cooldown of 1s
    const lastProjectedTime =
      VTOPNetwork.requestTimestamps.length > 0
        ? VTOPNetwork.requestTimestamps[
            VTOPNetwork.requestTimestamps.length - 1
          ]
        : 0;

    if (projectedTime - lastProjectedTime < MIN_COOLDOWN) {
      projectedTime = lastProjectedTime + MIN_COOLDOWN;
    }

    // 2. Enforce max requests per minute window
    if (VTOPNetwork.requestTimestamps.length >= MAX_REQUESTS) {
      const oldestRelevantRequest =
        VTOPNetwork.requestTimestamps[
          VTOPNetwork.requestTimestamps.length - MAX_REQUESTS
        ];
      if (projectedTime - oldestRelevantRequest < WINDOW_MS) {
        projectedTime = oldestRelevantRequest + WINDOW_MS;
      }
    }

    VTOPNetwork.requestTimestamps.push(projectedTime);

    const waitTime = projectedTime - now;
    if (waitTime > 0) {
      await new Promise((resolve) => setTimeout(resolve, waitTime));
    }
  }

  private async rateLimitedFetch(
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> {
    if (VTOPNetwork.has404Error) {
      throw new VtopNetworkError(
        'network_halted',
        'Network requests halted due to previous VTOP error.',
      );
    }

    const urlStr =
      typeof input === 'string'
        ? input
        : (input as any).url || input.toString();

    const isOfflineMode = isOfflineRequestEnv();

    if (isOfflineMode) {
      return new Response('', { status: 200 });
    }

    await this.enforceRateLimit();

    if (isNativeAndroidBridgeAvailable()) {
      try {
        const campus =
          (localStorage.getItem('retop_campus') as VtopCampus) || 'vellore';
        const base = getVtopBaseUrl(campus);
        const fullUrl = urlStr.startsWith('http')
          ? urlStr
          : `${base}${urlStr.startsWith('/') ? '' : '/'}${urlStr}`;

        const method = (init?.method || 'GET').toUpperCase() as 'GET' | 'POST';
        const headers: Record<string, string> = {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
          Accept:
            'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          Origin: base,
          Referer: `${base}/vtop/content`,
        };

        if (init?.headers) {
          if (init.headers instanceof Headers) {
            init.headers.forEach((v, k) => {
              headers[k] = v;
            });
          } else if (Array.isArray(init.headers)) {
            init.headers.forEach(([k, v]) => {
              headers[k] = v;
            });
          } else {
            Object.assign(headers, init.headers);
          }
        }

        let bodyStr: string | undefined = undefined;
        if (init?.body) {
          if (typeof init.body === 'string') {
            bodyStr = init.body;
          } else if (init.body instanceof URLSearchParams) {
            bodyStr = init.body.toString();
          }
        }

        const vtopResp = await executeVtopRequest({
          url: fullUrl,
          method,
          headers,
          body: bodyStr,
        });

        const respHeaders = new Headers();
        Object.entries(vtopResp.headers).forEach(([k, v]) => {
          respHeaders.set(k, v);
        });

        return new Response(vtopResp.body, {
          status: vtopResp.status,
          headers: respHeaders,
        });
      } catch (err: any) {
        throw err;
      }
    }

    try {
      // A hung request must not leave the UI spinning forever: abort it and let
      // the caller's catch handle it like any other failure.
      const signal = init?.signal
        ? AbortSignal.any([init.signal, AbortSignal.timeout(30000)])
        : AbortSignal.timeout(30000);
      const response = await window.fetch(input, { ...init, signal });
      if (!response.ok) {
        const isOffline = typeof navigator !== 'undefined' && !navigator.onLine;

        if (
          !isOffline &&
          (response.status === 401 || response.status === 403)
        ) {
          VTOPNetwork.handleNetworkFailure(
            `HTTP Status ${response.status}`,
            true,
          );
        }
        throw new VtopNetworkError(
          'http_error',
          `HTTP Status ${response.status}`,
        );
      }
      return response;
    } catch (err: any) {
      throw err;
    }
  }

  async fetchVtopApi(
    endpoint: string,
    params: Record<string, string> = {},
  ): Promise<string> {
    const isOfflineMode = isOfflineRequestEnv();

    if (isOfflineMode) {
      return '';
    }

    // 1. Sync live tokens from DOM prior to sending request
    this.syncTokensFromDOM();

    const url = endpoint.startsWith('/') ? endpoint : `/vtop/${endpoint}`;
    const body = new URLSearchParams();

    // 2. Always use current active instance tokens
    const activeCsrf = params._csrf || this.csrf;
    const activeAuthId =
      params.authorizedID || readApiAuthorizedId() || this.authorizedID;

    body.append('_csrf', activeCsrf);
    body.append('authorizedID', activeAuthId);

    for (const [key, value] of Object.entries(params)) {
      if (key !== '_csrf' && key !== 'authorizedID') {
        body.append(key, value);
      }
    }

    // Auto-append timestamp for cache busting if not specified
    if (!params.x && !params.nocache)
      body.append('x', new Date().toUTCString());

    const response = await this.rateLimitedFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: body,
    });

    if (!response.ok) throw new Error(`Status ${response.status}`);
    const text = await response.text();

    // 3. Self-healing token update from response payload
    const newCsrf = extractCsrfFromHtml(text);
    if (newCsrf && newCsrf !== this.csrf) {
      console.log(
        '[VTOPNetwork] Dynamic CSRF token self-healed from API response',
      );
    }
    this.session.update({
      csrf: newCsrf || undefined,
      regNo: extractRegNoFromHtml(text) || undefined,
    });

    return text;
  }

  constructor(csrf: string, authorizedID: string) {
    this.session = createSessionFacts({ csrf, regNo: authorizedID });
    VTOPNetwork.activeInstances.clear();
    VTOPNetwork.activeInstances.add(this);
  }

  public updateTokens(csrf?: string | null, authorizedID?: string | null) {
    this.session.update({
      csrf: csrf || undefined,
      regNo: authorizedID || undefined,
    });
  }

  /**
   * Fetches the latest VTOP native captcha image source.
   */
  async getNativeCaptcha(): Promise<{ captchaImage: string }> {
    try {
      const response = await this.rateLimitedFetch('/vtop/get/new/captcha', {
        method: 'GET',
        headers: {
          'X-Requested-With': 'XMLHttpRequest',
        },
      });

      if (!response.ok) throw new Error('Failed to fetch captcha');

      const text = await response.text();
      const match = text.match(/src="([^"]+)"/);
      const captchaImage = match ? match[1] : '';

      return { captchaImage };
    } catch (err) {
      console.error('[VTOP Network] Captcha Fetch Failed', err);
      throw err;
    }
  }

  public async fetchWithCache<T = any>(
    key: string,
    fetcher: () => Promise<string>,
    forceRefresh = false,
    customExpiryMs?: number,
    validate?: (data: string) => boolean,
    customParser?: (html: string) => T,
  ): Promise<any> {
    const stableId = currentAuthId() || this.authorizedID || '';
    const userScopedKey = scopedCacheKey(key, stableId);
    const parser = customParser || getParserForKey(key);
    const isProfileKey =
      key === 'student_profile_data' || key === 'student_profile';
    const forCache = (value: any): any =>
      isProfileKey ? stripProfilePhotosForCache(value) : value;

    const shouldSkipEmptyCache = (value: unknown) => {
      if (
        (key.startsWith('marks_data_') || key.startsWith('da_courses_')) &&
        Array.isArray(value) &&
        value.length === 0
      ) {
        return true;
      }
      if (
        key === 'course_page_consolidated' &&
        value &&
        typeof value === 'object'
      ) {
        const opts = (value as { options?: unknown[] }).options;
        return Array.isArray(opts) && opts.length === 0;
      }
      if (
        key.startsWith('course_details_') &&
        value &&
        typeof value === 'object'
      ) {
        const d = value as {
          materials?: unknown[];
          syllabus?: unknown[];
          books?: unknown[];
          outcomes?: unknown[];
        };
        return (
          (!d.materials || d.materials.length === 0) &&
          (!d.syllabus || d.syllabus.length === 0) &&
          (!d.books || d.books.length === 0) &&
          (!d.outcomes || d.outcomes.length === 0)
        );
      }
      return false;
    };

    const doFetchAndCache = async () => {
      try {
        const data = await fetcher();

        const isErrorPage =
          typeof data === 'string' &&
          (data.includes('<title>404') ||
            data.includes('HTTP Status 404') ||
            data.includes('404 Not Found') ||
            data.includes('404 - File or directory not found') ||
            data.includes('<title>Error</title>'));

        if (isErrorPage) {
          console.warn(`[VTOP Network] 404/Error response for ${key}`);
        } else if (
          data &&
          (typeof data !== 'string' || data.length > 50) &&
          (typeof data !== 'string' || !data.includes('Invalid')) &&
          (!validate || (typeof data === 'string' && validate(data)))
        ) {
          if (parser && typeof data === 'string') {
            try {
              const parsed = parser(data);
              if (!shouldSkipEmptyCache(parsed)) {
                setCachedData(userScopedKey, forCache(parsed));
              }
              return parsed;
            } catch (err) {
              // Raw HTML is not a valid parsed value: cache it and reads would
              // keep retrying the broken parser for days.
              console.warn(
                `[retop] Parsing before cache failed for ${key}:`,
                err,
              );
              throw err;
            }
          } else {
            setCachedData(userScopedKey, forCache(data));
          }
        }
        return data;
      } catch (err) {
        throw err;
      } finally {
        this.inFlightRequests.delete(userScopedKey);
      }
    };

    const isOffline = isOfflineNetworkEnv();
    if (forceRefresh && !isOffline) {
      if (this.inFlightRequests.has(userScopedKey)) {
        return await this.inFlightRequests.get(userScopedKey)!;
      }
      const promise = doFetchAndCache();
      this.inFlightRequests.set(userScopedKey, promise);
      return await promise;
    }

    const cachedInfo = await getCachedDataWithTimestamp<any>(
      userScopedKey,
      customExpiryMs,
    );

    if (
      cachedInfo &&
      cachedInfo.data !== undefined &&
      cachedInfo.data !== null
    ) {
      let EXPIRY_MS =
        customExpiryMs !== undefined ? customExpiryMs : 5 * 24 * 60 * 60 * 1000;

      if (customExpiryMs === undefined) {
        if (
          key.includes('tt_') ||
          key.includes('cal_') ||
          key.includes('timetable') ||
          key.includes('calendar')
        ) {
          EXPIRY_MS = 5 * 24 * 60 * 60 * 1000; // 5 days
        } else if (key.includes('menu')) {
          EXPIRY_MS = 2 * 24 * 60 * 60 * 1000; // 2 days
        } else {
          EXPIRY_MS = 1 * 24 * 60 * 60 * 1000; // 1 day default for others
        }
      }

      const age = Date.now() - (cachedInfo.timestamp || 0);

      let resolvedData = cachedInfo.data;
      if (typeof resolvedData === 'string' && parser) {
        try {
          resolvedData = parser(resolvedData);
          setCachedData(userScopedKey, forCache(resolvedData));
        } catch (err) {
          // A previously poisoned (or now incompatible) entry must not be
          // served as raw HTML or left to fail again on the next read.
          console.warn(`[retop] Cached parse failed for ${key}:`, err);
          await removeCacheKey(userScopedKey);
          throw err;
        }
      }

      if (isOffline) {
        return resolvedData;
      }

      if (shouldSkipEmptyCache(resolvedData)) {
        await removeCacheKey(userScopedKey);
      } else {
        if (age > EXPIRY_MS) {
          if (!this.inFlightRequests.has(userScopedKey)) {
            console.log(`[VTOP Network] BG Fetch Triggered: ${userScopedKey}`);
            const promise = doFetchAndCache();
            this.inFlightRequests.set(userScopedKey, promise);
            promise.catch((e) =>
              console.warn(`BG Fetch Failed: ${userScopedKey}`, e),
            );
          }
        }

        return resolvedData;
      }
    }

    if (isOffline) {
      // cache.ts already migrated any legacy generic copy into this scope.
      console.warn(`[VTOP Network] Offline cache miss for: ${userScopedKey}`);
      throw new Error('OFFLINE_CACHE_MISS');
    }

    if (this.inFlightRequests.has(userScopedKey)) {
      return await this.inFlightRequests.get(userScopedKey)!;
    }

    console.log(`[VTOP Network] Fetching: ${userScopedKey}`);
    const promise = doFetchAndCache();
    this.inFlightRequests.set(userScopedKey, promise);
    return promise;
  }

  private async waitForLegacyLoad() {
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        const checkInterval = setInterval(() => {
          const loader = document.getElementById('progressGIF');

          const isHidden =
            !loader ||
            loader.style.display === 'none' ||
            loader.classList.contains('d-none');

          if (isHidden) {
            clearInterval(checkInterval);
            resolve();
          }
        }, 100);
        // The loader can stay visible forever if VTOP never finishes. Give up
        // instead of leaving the caller waiting for a promise that never
        // settles.
        setTimeout(() => {
          clearInterval(checkInterval);
          resolve();
        }, 30000);
      }, 300);
    });
  }

  private executeScripts(container: HTMLElement) {
    const scripts = container.querySelectorAll('script');
    scripts.forEach((oldScript) => {
      const newScript = document.createElement('script');
      Array.from(oldScript.attributes).forEach((attr) =>
        newScript.setAttribute(attr.name, attr.value),
      );
      newScript.appendChild(
        document.createTextNode(oldScript.textContent || ''),
      );
      oldScript.parentNode?.replaceChild(newScript, oldScript);
    });
  }

  async getExamScheduleView(): Promise<string> {
    return this.fetchWithCache('exam_schedule_view', async () => {
      return this.fetchVtopApi('examinations/StudExamSchedule', {
        verifyMenu: 'true',
      });
    });
  }

  async getExamScheduleData(semesterSubId: string): Promise<string> {
    return this.fetchWithCache(
      `exam_schedule_data_${semesterSubId}`,
      async () => {
        return this.fetchVtopApi(
          'examinations/doSearchExamScheduleForStudent',
          {
            semesterSubId,
          },
        );
      },
    );
  }

  async getCurriculumDashboard(): Promise<string> {
    const cacheKey = 'curriculum_dashboard';
    return this.fetchWithCache(cacheKey, async () => {
      return this.fetchFragment('academics/common/Curriculum');
    });
  }

  async getCurriculumCategory(categoryId: string): Promise<string> {
    const cacheKey = `curriculum_cat_${categoryId}`;

    return this.fetchWithCache(cacheKey, async () => {
      const url = 'academics/common/curriculumCategoryView';
      const params = new URLSearchParams();
      params.append('_csrf', this.csrf);
      params.append('authorizedID', this.authorizedID);
      params.append('categoryId', categoryId);
      params.append('x', new Date().toUTCString());

      const response = await this.rateLimitedFetch(`/vtop/${url}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: params,
      });

      if (!response.ok) throw new Error(`Status ${response.status}`);
      return await response.text();
    });
  }

  /** Submit a same-origin POST form, the way VTOP's own download buttons do. */
  private postDownloadForm(
    action: string,
    fields: Record<string, string>,
  ): void {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = action;
    form.target = '_blank';
    form.style.display = 'none';

    const inputs = {
      _csrf: this.csrf,
      authorizedID: this.authorizedID,
      ...fields,
    };
    for (const [key, value] of Object.entries(inputs)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = key;
      input.value = value;
      form.appendChild(input);
    }

    document.body.appendChild(form);
    form.submit();
    setTimeout(() => form.remove(), 1000);
  }

  downloadSyllabus(courseCode: string) {
    // VTOP's curriculum page posts courseCode to courseSyllabusDownload1;
    // the GET path variant 404s.
    this.postDownloadForm('/vtop/courseSyllabusDownload1', { courseCode });
  }

  async getDASemesters(forceRefresh = false): Promise<string> {
    return this.fetchWithCache(
      'da_semesters',
      async () => {
        return this.fetchFragment('examinations/StudentDA', {
          verifyMenu: 'true',
          nocache: `@(${new Date().getTime()})`,
        });
      },
      forceRefresh,
    );
  }

  async getTimetable(
    semesterSubId: string,
    forceRefresh = false,
    isPastSemester = false,
  ): Promise<string> {
    const cacheKey = `tt_${semesterSubId}`;
    return this.fetchWithCache(
      cacheKey,
      async () => {
        return await this.fetchVtopApi('processViewTimeTable', {
          semesterSubId: semesterSubId,
        });
      },
      forceRefresh,
      isPastSemester ? Infinity : undefined,
    );
  }

  async getMarksView(forceRefresh = false): Promise<string> {
    return this.fetchWithCache(
      'marks_view_initial',
      () => this.fetchFragment('examinations/StudentMarkView'),
      forceRefresh,
    );
  }

  async getStudentMarks(
    semesterSubId: string,
    forceRefresh = false,
    isPastSemester = false,
  ): Promise<string> {
    const cacheKey = `marks_data_${semesterSubId}`;

    return this.fetchWithCache(
      cacheKey,
      async () => {
        const url = 'examinations/doStudentMarkView';
        const body = new URLSearchParams();
        body.append('_csrf', this.csrf);
        body.append('authorizedID', this.authorizedID);
        body.append('semesterSubId', semesterSubId);
        body.append('x', new Date().toUTCString());

        const response = await this.rateLimitedFetch(`/vtop/${url}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: body,
        });

        if (!response.ok) throw new Error(`Status ${response.status}`);
        return await response.text();
      },
      forceRefresh,
      isPastSemester ? Infinity : undefined,
    );
  }

  async getDACourses(
    semesterSubId: string,
    forceRefresh = false,
    isPastSemester = false,
  ): Promise<string> {
    const cacheKey = `da_courses_${semesterSubId}`;
    return this.fetchWithCache(
      cacheKey,
      async () => {
        return this.fetchVtopApi('examinations/doDigitalAssignment', {
          semesterSubId,
        });
      },
      forceRefresh,
      isPastSemester ? Infinity : undefined,
    );
  }

  async getDAForCourse(
    classId: string,
    forceRefresh = false,
    isPastSemester = false,
  ): Promise<string> {
    const cacheKey = `da_class_${classId}`;
    return this.fetchWithCache(
      cacheKey,
      async () => {
        return this.fetchVtopApi('examinations/processDigitalAssignment', {
          classId,
        });
      },
      forceRefresh,
      isPastSemester ? Infinity : undefined,
    );
  }

  async getDAUploadView(
    classId: string,
    code: string,
    forceRefresh = false,
  ): Promise<string> {
    const cacheKey = `da_upload_view_${classId}_${code}`;
    return this.fetchWithCache(
      cacheKey,
      async () => {
        return this.fetchVtopApi(
          'examinations/processDigitalAssignmentUpload',
          {
            classId,
            mode: code,
          },
        );
      },
      forceRefresh,
    );
  }

  async uploadStudentDA(
    classId: string,
    code: string,
    opt: string,
    file: File,
  ): Promise<string> {
    const url = 'examinations/doDAssignmentUploadMethod';
    const formData = new FormData();
    formData.append('_csrf', this.csrf);
    formData.append('authorizedID', this.authorizedID);
    formData.append('classId', classId);
    formData.append('code', code);
    formData.append('mCode', code);
    formData.append('opt', opt);
    formData.append('studDaUpload', file);

    const response = await this.rateLimitedFetch(`/vtop/${url}`, {
      method: 'POST',
      body: formData,
    });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    const html = await response.text();
    const newCsrf = extractCsrfFromHtml(html);
    if (newCsrf) this.updateTokens(newCsrf);
    return html;
  }

  async submitDAUploadOtp(otp: string): Promise<string> {
    const url = 'examinations/doDAssignmentOtpUpload';
    const formData = new FormData();
    formData.append('_csrf', this.csrf);
    formData.append('authorizedID', this.authorizedID);
    formData.append('otpEmail', otp.trim());

    const response = await this.rateLimitedFetch(`/vtop/${url}`, {
      method: 'POST',
      body: formData,
    });
    if (!response.ok) throw new Error(`Status ${response.status}`);
    const html = await response.text();
    const newCsrf = extractCsrfFromHtml(html);
    if (newCsrf) this.updateTokens(newCsrf);
    return html;
  }

  async getGradesView(forceRefresh = false): Promise<string> {
    return this.fetchWithCache(
      'grades_view_initial',
      () => this.fetchFragment('examinations/examGradeView/StudentGradeView'),
      forceRefresh,
    );
  }

  async getStudentGrades(
    semesterSubId: string,
    forceRefresh = false,
    isPastSemester = false,
  ): Promise<string> {
    const cacheKey = `grades_data_${semesterSubId}`;

    return this.fetchWithCache(
      cacheKey,
      async () => {
        const url = 'examinations/examGradeView/doStudentGradeView';
        const body = new URLSearchParams();
        body.append('_csrf', this.csrf);
        body.append('authorizedID', this.authorizedID);
        body.append('semesterSubId', semesterSubId);
        body.append('x', new Date().toUTCString());

        const response = await this.rateLimitedFetch(`/vtop/${url}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: body,
        });

        if (!response.ok) throw new Error(`Status ${response.status}`);
        return await response.text();
      },
      forceRefresh,
      isPastSemester ? Infinity : undefined,
    );
  }

  async getStudentGradeHistory(): Promise<string> {
    // New key so the previously cached (CGPA-less) parse stops being served.
    const cacheKey = 'grade_history_data_v2';

    return this.fetchWithCache(cacheKey, async () => {
      const url = 'examinations/examGradeView/StudentGradeHistory';
      const body = new URLSearchParams();
      body.append('_csrf', this.csrf);
      body.append('authorizedID', this.authorizedID);
      body.append('verifyMenu', 'true');
      body.append('x', new Date().toUTCString());

      const response = await this.rateLimitedFetch(`/vtop/${url}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: body,
      });

      if (!response.ok) throw new Error(`Status ${response.status}`);
      return await response.text();
    });
  }

  async getGradeDetails(
    semesterSubId: string,
    courseId: string,
  ): Promise<string> {
    const cacheKey = `grade_details_${semesterSubId}_${courseId}`;
    return this.fetchWithCache(cacheKey, async () => {
      const url = 'examinations/examGradeView/getGradeViewDetails';
      const body = new URLSearchParams();
      body.append('_csrf', this.csrf);
      body.append('authorizedID', this.authorizedID);
      body.append('semesterSubId', semesterSubId);
      body.append('courseId', courseId);
      body.append('x', new Date().toUTCString());

      const response = await this.rateLimitedFetch(`/vtop/${url}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: body,
      });

      if (!response.ok) throw new Error(`Status ${response.status}`);
      return await response.text();
    });
  }

  async getCoursePage(forceRefresh = false): Promise<any> {
    const cacheKey = 'course_page_consolidated';

    return this.fetchWithCache(
      cacheKey,
      async () => {
        const body = new URLSearchParams();
        body.append('_csrf', this.csrf);
        body.append('authorizedID', this.authorizedID);
        body.append('verifyMenu', 'true');
        body.append('nocache', '@(new Date().getTime())');

        const response = await this.rateLimitedFetch(
          '/vtop/academics/common/CoursePageConsolidated',
          {
            method: 'POST',
            headers: {
              'Content-Type':
                'application/x-www-form-urlencoded; charset=UTF-8',
              'X-Requested-With': 'XMLHttpRequest',
            },
            body: body,
          },
        );

        if (!response.ok) throw new Error(`Status ${response.status}`);
        return await response.text();
      },
      forceRefresh,
    );
  }

  async getCourseDetails(
    semester: string,
    courseId: string,
    courseType: string,
    forceRefresh = false,
  ): Promise<any> {
    const cacheKey = `course_details_${semester}_${courseId}_${courseType}`;

    return this.fetchWithCache(
      cacheKey,
      async () => {
        const url = 'academics/CoursePageConsolidated/getCourseDetail';
        const body = new URLSearchParams();
        body.append('_csrf', this.csrf);
        body.append('authorizedID', this.authorizedID);
        body.append('semester', semester);
        body.append('CourseId', courseId);
        body.append('CoursType', courseType);
        body.append('x', new Date().toUTCString());

        const response = await this.rateLimitedFetch(`/vtop/${url}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: body,
        });

        if (!response.ok) throw new Error(`Status ${response.status}`);
        return await response.text();
      },
      forceRefresh,
    );
  }

  downloadCourseMaterial(fileId: string) {
    this.postDownloadForm('/vtop/downloadCourseMaterialFacultyPdf', {
      fileId,
    });
  }

  private injectScript(code: string) {
    const script = document.createElement('script');
    script.textContent = code;
    (document.head || document.documentElement).appendChild(script);
    script.remove();
  }

  // Update this method in src/utils/network.ts
  async fetchFragment(
    endpoint: string,
    data?: Record<string, string>, // Add this optional parameter
  ): Promise<string> {
    const url = endpoint.startsWith('http') ? endpoint : `/vtop/${endpoint}`;

    const body = new URLSearchParams();
    body.append('_csrf', this.csrf);
    body.append('authorizedID', this.authorizedID);
    body.append('x', new Date().toUTCString()); // Browser cache-buster

    // Append custom parameters if they exist
    if (data) {
      Object.entries(data).forEach(([key, value]) => body.append(key, value));
    }

    const res = await this.rateLimitedFetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: body,
    });

    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP Error ${res.status}`);
    return text;
  }

  async getDigitalAssignmentLanding(): Promise<string> {
    const sidebarLinks = Array.from(document.querySelectorAll('a'));
    const daLink = sidebarLinks.find(
      (l) =>
        l.textContent?.includes('Digital Assignment Upload') ||
        l.getAttribute('onclick')?.includes('StudentDA'),
    );

    if (daLink) {
      daLink.click();
      await this.waitForLegacyLoad();
    } else {
      if (!document.getElementById('semesterSubId')) {
        const html = await this.fetchFragment('examinations/StudentDA');
        const container = document.getElementById('main-section');
        if (container) {
          container.replaceChildren();
          const doc = new DOMParser().parseFromString(html, 'text/html');
          Array.from(doc.body.childNodes).forEach((node) =>
            container.appendChild(node.cloneNode(true)),
          );
        }
      }
    }
    return document.documentElement.outerHTML;
  }

  async getDigitalAssignmentCourses(semesterSubId: string): Promise<string> {
    const select = document.getElementById(
      'semesterSubId',
    ) as HTMLSelectElement;
    if (!select) {
      await this.getDigitalAssignmentLanding();
    }

    this.injectScript(`
        (function() {
            var select = document.getElementById('semesterSubId');
            if (select) {
                select.value = '${semesterSubId}';

                select.dispatchEvent(new Event('change', { bubbles: true }));


                if (typeof dAOnChange === 'function') {
                    dAOnChange();
                } else if (window.jQuery) {

                    window.jQuery('#semesterSubId').trigger('change');
                }
            }
        })();
    `);

    await this.waitForLegacyLoad();
    return document.documentElement.outerHTML;
  }

  async getDigitalAssignmentDetails(classId: string): Promise<string> {
    this.injectScript(`
        (function() {

            var buttons = document.querySelectorAll('button');
            for (var i = 0; i < buttons.length; i++) {
                var onClick = buttons[i].getAttribute('onclick');
                if (onClick && onClick.indexOf('${classId}') !== -1) {
                    buttons[i].click();
                    break;
                }
            }
        })();
    `);

    await this.waitForLegacyLoad();
    return document.documentElement.outerHTML;
  }

  async getDAUploadPage(
    classId: string,
    assignmentCode: string,
  ): Promise<string> {
    this.injectScript(`
        (function() {
            var buttons = document.querySelectorAll('button');
            for (var i = 0; i < buttons.length; i++) {
                var onClick = buttons[i].getAttribute('onclick');

                if (onClick && onClick.indexOf('processDigitalAssignmentUpload') !== -1 && onClick.indexOf('${assignmentCode}') !== -1) {
                    buttons[i].click();
                    break;
                }
            }
        })();
    `);

    await this.waitForLegacyLoad();
    return document.documentElement.outerHTML;
  }

  async uploadDA(action: string, formData: FormData): Promise<boolean> {
    const origin =
      typeof window !== 'undefined' && isVtopHost(window.location.hostname)
        ? window.location.origin
        : getVtopBaseUrl(currentCampus());
    const path = action.startsWith('http')
      ? action
      : action.startsWith('/')
        ? `${origin}${action}`
        : `${origin}/vtop/${action}`;

    const response = await this.rateLimitedFetch(path, {
      method: 'POST',
      headers: { 'X-Requested-With': 'XMLHttpRequest' },
      body: formData,
    });
    return response.ok;
  }

  async downloadQP(classId: string, code: string, defaultFilename?: string) {
    await this.downloadWithBlob(
      'examinations/doDownloadQuestion/',
      {
        code: code,
        classIdNumber: classId,
      },
      defaultFilename || `${classId}_${code}_QuestionPaper.pdf`,
    );
  }

  async downloadStudentDA(
    classId: string,
    code: string,
    defaultFilename?: string,
  ) {
    await this.downloadWithBlob(
      'examinations/downloadSTudentDA/',
      {
        code1: code,
        classId1: classId,
      },
      defaultFilename || `${classId}_${code}_Submission.pdf`,
    );
  }

  private async downloadWithBlob(
    endpoint: string,
    params: Record<string, string>,
    defaultFilename = 'download.pdf',
  ) {
    const origin =
      typeof window !== 'undefined' && isVtopHost(window.location.hostname)
        ? window.location.origin
        : getVtopBaseUrl(currentCampus());
    const url = `${origin}/vtop/${endpoint}`;
    const body = new URLSearchParams();

    // The session module owns the "last active form wins" extraction rule.
    const live = readSessionFactsFromDocument();
    body.append('_csrf', live.csrf || this.csrf);
    body.append('authorizedID', live.regNo || this.authorizedID);

    Object.entries(params).forEach(([key, value]) => body.append(key, value));

    try {
      const response = await this.rateLimitedFetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: body,
      });

      if (!response.ok) {
        throw new VtopNetworkError('http_error', 'Download failed');
      }

      // A 200 does not mean a file. VTOP answers an expired session (or a bad
      // code) with its HTML error/login page, which would otherwise be saved
      // as a corrupt PDF.
      const contentType = (response.headers.get('Content-Type') || '')
        .trim()
        .toLowerCase();
      if (contentType.includes('text/html') || contentType.includes('json')) {
        const errorText = await response.text();
        const pageTitle = errorText
          .match(/<title[^>]*>([^<]*)<\/title>/i)?.[1]
          ?.trim();
        throw new VtopNetworkError(
          isSessionExpiredHtml(errorText)
            ? 'session_expired'
            : 'invalid_response',
          pageTitle
            ? pageTitle.slice(0, 120)
            : 'VTOP returned an error page instead of a file.',
        );
      }

      const blob = await response.blob();
      if (blob.size === 0) {
        throw new VtopNetworkError(
          'empty_response',
          'VTOP returned an empty file.',
        );
      }
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = blobUrl;

      const disposition = response.headers.get('Content-Disposition');
      let filename = defaultFilename;
      if (disposition && disposition.includes('filename=')) {
        const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(
          disposition,
        );
        if (matches?.[1]) filename = matches[1].replace(/['"]/g, '');
      }
      a.download = filename;

      document.body.appendChild(a);
      a.click();

      setTimeout(() => {
        window.URL.revokeObjectURL(blobUrl);
        document.body.removeChild(a);
      }, 1000);
    } catch (e) {
      if (e instanceof VtopNetworkError) throw e;
      throw new VtopNetworkError(
        'download_failed',
        e instanceof Error && e.message
          ? e.message
          : 'Failed to download file.',
      );
    }
  }

  // ── Late Hour Request ──────────────────────────────────────────────────

  /** Step 1 & 2: Initialize Late Hour session and get Request Form with School options */
  async getLateHourInit(): Promise<string> {
    try {
      // Warm up menu context
      await this.fetchVtopApi('hostels/late/hour/student/request/1', {
        verifyMenu: 'true',
      });
    } catch (_) {}
    return this.fetchVtopApi('hostels/late/hour/student/request/2', {
      apply: '',
      form: 'undefined',
      control: 'apply',
    });
  }

  /** Step 3: Get faculties for school (costCentreId) */
  async getLateHourFaculties(costCentreId: string): Promise<string> {
    return this.fetchVtopApi('hostels/late/hour/student/request/3', {
      costCentreId,
      form: 'undefined',
      control: 'costCentreId',
    });
  }

  /** Step 4: Academic blocks for roomTypeId (Lab, Class Room, etc.) */
  async getLateHourAcademicBlocks(params: {
    costCentreId: string;
    appliedTo: string;
    roomTypeId: string;
  }): Promise<string> {
    return this.fetchVtopApi('hostels/late/hour/student/request/4', {
      costCentreId: params.costCentreId,
      appliedTo: params.appliedTo,
      roomTypeId: params.roomTypeId,
      lateHourEventId: '',
      details: '',
      lateHourFromDate: '',
      fromTime: '',
      lateHourToDate: '',
      toTime: '',
      form: 'LateHourRequestForm',
      control: 'roomTypeId',
    });
  }

  /** Step 5: Venues for buildingId */
  async getLateHourVenues(params: {
    costCentreId: string;
    appliedTo: string;
    roomTypeId: string;
    buildingId: string;
  }): Promise<string> {
    return this.fetchVtopApi('hostels/late/hour/student/request/5', {
      costCentreId: params.costCentreId,
      appliedTo: params.appliedTo,
      roomTypeId: params.roomTypeId,
      buildingId: params.buildingId,
      venue: '',
      lateHourEventId: '',
      details: '',
      lateHourFromDate: '',
      fromTime: '',
      lateHourToDate: '',
      toTime: '',
      form: 'LateHourRequestForm',
      control: 'buildingId',
    });
  }

  /** Step 6: Get time slots and date block */
  async getLateHourDateBlock(params: {
    costCentreId: string;
    appliedTo: string;
    roomTypeId: string;
    buildingId?: string;
    venue?: string;
    lateHourEventId: string;
    details?: string;
    lateHourFromDate?: string;
    fromTime?: string;
    lateHourToDate?: string;
    toTime?: string;
  }): Promise<string> {
    const payload: Record<string, string> = {
      costCentreId: params.costCentreId,
      appliedTo: params.appliedTo,
      roomTypeId: params.roomTypeId,
      lateHourEventId: params.lateHourEventId,
      details: params.details || '',
      lateHourFromDate: params.lateHourFromDate || '',
      fromTime: params.fromTime || '',
      lateHourToDate: params.lateHourToDate || '',
      toTime: params.toTime || '',
      form: 'LateHourRequestForm',
      control: 'lateHourEventId',
    };

    if (params.buildingId) payload.buildingId = params.buildingId;
    if (params.venue) payload.venue = params.venue;

    return this.fetchVtopApi('hostels/late/hour/student/request/6', payload);
  }

  /** Step 7: Get To Time options based on selected From Time */
  async getLateHourToTimeOptions(params: {
    costCentreId: string;
    appliedTo: string;
    roomTypeId: string;
    buildingId?: string;
    venue?: string;
    lateHourEventId: string;
    details?: string;
    lateHourFromDate: string;
    fromTime: string;
    lateHourToDate?: string;
  }): Promise<string> {
    const payload: Record<string, string> = {
      costCentreId: params.costCentreId,
      appliedTo: params.appliedTo,
      roomTypeId: params.roomTypeId,
      lateHourEventId: params.lateHourEventId,
      details: params.details || '',
      lateHourFromDate: params.lateHourFromDate,
      fromTime: params.fromTime,
      lateHourToDate: params.lateHourToDate || '',
      toTime: '',
      form: 'LateHourRequestForm',
      control: 'fromTime',
    };

    if (params.buildingId) payload.buildingId = params.buildingId;
    if (params.venue) payload.venue = params.venue;

    return this.fetchVtopApi('hostels/late/hour/student/request/7', payload);
  }

  /** Step 8: Submit Late Hour Request */
  async submitLateHourRequest(params: {
    costCentreId: string;
    appliedTo: string;
    roomTypeId: string;
    buildingId?: string;
    venue?: string;
    lateHourEventId: string;
    details: string;
    lateHourFromDate: string;
    fromTime: string;
    lateHourToDate: string;
    toTime: string;
  }): Promise<string> {
    const payload: Record<string, string> = {
      costCentreId: params.costCentreId,
      appliedTo: params.appliedTo,
      roomTypeId: params.roomTypeId,
      lateHourEventId: params.lateHourEventId,
      details: params.details,
      lateHourFromDate: params.lateHourFromDate,
      fromTime: params.fromTime,
      lateHourToDate: params.lateHourToDate,
      toTime: params.toTime,
      submitButton1: '',
      form: 'LateHourRequestForm',
      control: 'submitButton1',
    };

    if (params.buildingId) payload.buildingId = params.buildingId;
    if (params.venue) payload.venue = params.venue;

    return this.fetchVtopApi('hostels/late/hour/student/request/8', payload);
  }

  /** Step 9: Get Late Hour status list (cached) */
  async getLateHourStatus(forceRefresh = false): Promise<string> {
    return this.fetchWithCache(
      'late_hour_status',
      () =>
        this.fetchVtopApi('hostels/late/hour/student/request/9', {
          status: '',
          form: 'undefined',
          control: 'status',
        }),
      forceRefresh,
    );
  }

  /** Step 10: Cancel Late Hour Request */
  async cancelLateHourRequest(lateHourId: string): Promise<string> {
    return this.fetchVtopApi('hostels/late/hour/student/request/10', {
      cancelButton: '',
      lateHourId,
      form: 'undefined',
      control: 'cancelButton',
    });
  }

  /** Step 11: Permissions history (cached) */
  async getLateHourHistory(forceRefresh = false): Promise<string> {
    return this.fetchWithCache(
      'late_hour_history',
      () =>
        this.fetchVtopApi('hostels/late/hour/student/request/11', {
          history: '',
          form: 'undefined',
          control: 'history',
        }),
      forceRefresh,
    );
  }

  // ── Biometric Log (VIT-AP & VIT Bhopal) ──────────────────────────────

  /** Flat endpoint; fetchVtopApi supplies _csrf / authorizedID / x. */
  async getBiometricHistory(date: string): Promise<string> {
    const campus = currentCampus();
    if (campus === 'bhopal') {
      return this.fetchVtopApi('getStudViewBioList', { fromDate: date });
    }
    if (campus !== 'vitap') return '';
    return this.fetchVtopApi('getStudBioHistory', { fromDate: date });
  }

  // ── Course Page cascade (VIT-AP & VIT Bhopal) ────────────────────────

  /** Flat cascade endpoints; fetchVtopApi supplies _csrf / authorizedID / x. */
  async getApCoursePageShell(forceRefresh = false): Promise<string> {
    if (!usesCoursePageCascade()) return '';
    return this.fetchWithCache(
      'ap_course_page_shell',
      () =>
        this.fetchVtopApi('academics/common/StudentCoursePage', {
          verifyMenu: 'true',
          nocache: String(Date.now()),
        }),
      forceRefresh,
    );
  }

  async getApCourseOptions(
    semSubId: string,
    forceRefresh = false,
  ): Promise<string> {
    if (!usesCoursePageCascade()) return '';
    return this.fetchWithCache(
      `ap_course_options_${semSubId}`,
      () =>
        this.fetchVtopApi('getCourseForCoursePage', {
          paramReturnId: 'getCourseForCoursePage',
          semSubId,
        }),
      forceRefresh,
    );
  }

  async getApSlots(
    classId: string,
    semSubId: string,
    forceRefresh = false,
  ): Promise<string> {
    if (!usesCoursePageCascade()) return '';
    return this.fetchWithCache(
      `ap_course_slots_${semSubId}_${classId}`,
      () =>
        this.fetchVtopApi('getSlotIdForCoursePage', {
          classId,
          praType: 'source',
          paramReturnId: 'getSlotIdForCoursePage',
          semSubId,
        }),
      forceRefresh,
    );
  }

  async getApFaculty(
    classId: string,
    slotId: string,
    semSubId: string,
    forceRefresh = false,
  ): Promise<string> {
    if (!usesCoursePageCascade()) return '';
    return this.fetchWithCache(
      `ap_course_faculty_${semSubId}_${classId}_${slotId}`,
      () =>
        this.fetchVtopApi('getFacultyForCoursePage', {
          classId,
          slotId,
          praType: 'source',
          paramReturnId: 'getFacultyForCoursePage',
          semSubId,
        }),
      forceRefresh,
    );
  }

  async getApCourseDetail(
    classId: string,
    slotId: string,
    faculty: string,
    semSubId: string,
    forceRefresh = false,
  ): Promise<string> {
    if (!usesCoursePageCascade()) return '';
    // StudentCoursePage's onchange posts to this endpoint; the older
    // processViewStudentCourseDetail name 404s on AP and yields empty details.
    const safeFaculty = faculty.trim().replace(/\s+/g, '_');
    return this.fetchWithCache(
      `ap_course_detail_${semSubId}_${classId}_${slotId}_${safeFaculty}`,
      () =>
        this.fetchVtopApi('getCourseDetailsForCoursePage', {
          classId,
          slotId,
          faculty,
          praType: 'source',
          paramReturnId: 'getCourseDetailsForCoursePage',
          semSubId,
        }),
      forceRefresh,
    );
  }

  // ── Hostel Leave Request ──────────────────────────────────────────────

  /** Initializes Hostel Leave session and returns the leave request form HTML. */
  async getLeaveInit(): Promise<string> {
    await this.fetchVtopApi('hostels/student/leave/1', {
      verifyMenu: 'true',
      nocache: String(Date.now()),
    }).catch(() => {});
    return this.fetchVtopApi('hostels/student/leave/2', {
      apply: '',
      form: 'undefined',
      control: 'apply',
    });
  }

  /** Submits a hostel leave application to VTOP. */
  async submitLeaveRequest(params: {
    endpoint?: string;
    control?: string;
    leaveCode: string;
    visitingPlace: string;
    leaveFromDate: string;
    fromTime: string;
    leaveToDate: string;
    toTime: string;
    reason: string;
    hiddenFields?: Record<string, string>;
    contactFieldName?: string;
    contactNumber?: string;
  }): Promise<string> {
    const payload: Record<string, string> = {
      ...(params.hiddenFields || {}),
      leaveCode: params.leaveCode,
      visitingPlace: params.visitingPlace,
      leaveFromDate: params.leaveFromDate,
      fromTime: params.fromTime,
      leaveToDate: params.leaveToDate,
      toTime: params.toTime,
      reason: params.reason,
      form: 'LeaveRequestForm',
      control: params.control || 'submitControl2',
    };
    if (params.contactFieldName && params.contactNumber) {
      payload[params.contactFieldName] = params.contactNumber;
    }
    const endpoint = (params.endpoint || 'hostels/student/leave/3').replace(
      /^\/?vtop\//,
      '',
    );
    return this.fetchVtopApi(endpoint, payload);
  }

  /** Pending/active hostel leave rows. Cached and parsed before cache write. */
  async getLeaveStatus(forceRefresh = false): Promise<Versioned<LeaveEntry[]>> {
    return this.fetchWithCache(
      'leave_status',
      () =>
        this.fetchVtopApi('hostels/student/leave/4', {
          status: '',
          form: 'undefined',
          control: 'status',
        }),
      forceRefresh,
    );
  }

  /** Cancels a pending hostel leave request by leaveId. */
  async cancelLeaveRequest(
    leaveId: string,
    endpoint = 'hostels/student/leave/5',
    controlName = 'cancelButton',
  ): Promise<string> {
    const cleanEndpoint = endpoint.replace(/^\/?vtop\//, '');
    return this.fetchVtopApi(cleanEndpoint, {
      [controlName]: '',
      leaveId,
      form: 'undefined',
      control: controlName,
    });
  }

  /** Hostel leave history rows. Cached and parsed before cache write. */
  async getLeaveHistory(
    forceRefresh = false,
  ): Promise<Versioned<LeaveEntry[]>> {
    return this.fetchWithCache(
      'leave_history',
      () =>
        this.fetchVtopApi('hostels/student/leave/6', {
          history: '',
          form: 'undefined',
          control: 'history',
        }),
      forceRefresh,
    );
  }

  // ── Finance Payment Receipts ──────────────────────────────────────────

  /** Student payment receipts. Cached and parsed before cache write. */
  async getStudentReceipts(
    forceRefresh = false,
  ): Promise<Versioned<PaymentReceiptsData>> {
    return this.fetchWithCache(
      'student_receipts',
      () =>
        this.fetchVtopApi('finance/getStudentReceipts', {
          verifyMenu: 'true',
          nocache: String(Date.now()),
        }),
      forceRefresh,
    );
  }

  /** Fetches the receipt image HTML for a given invoice number and application number (cached). */
  async getFinanceReceiptHtml(
    invoiceNumber: string,
    applno: string,
    regno?: string,
    forceRefresh = false,
    duplicateReceiptNo?: string,
  ): Promise<string> {
    const live = readSessionFactsFromDocument();
    const registerNumber = regno || live.regNo || this.authorizedID;
    if (duplicateReceiptNo) {
      return this.fetchWithCache(
        `finance_receipt_dup_${duplicateReceiptNo}_${applno}`,
        () =>
          this.fetchVtopApi('finance/dupReceiptNewP2P', {
            receitNo: duplicateReceiptNo,
            applno,
            registerNumber,
          }),
        forceRefresh,
      );
    }
    return this.fetchWithCache(
      `finance_receipt_${invoiceNumber}_${applno}`,
      () =>
        this.fetchVtopApi('finance/getFinanceReceipt', {
          invoiceNumber,
          applno,
          registerNumber,
        }),
      forceRefresh,
    );
  }

  // ── Faculty Info / Search ─────────────────────────────────────────────

  /** Searches faculty by name or employee ID fragment (min 3 chars). */
  async searchFaculty(query: string): Promise<string> {
    return this.fetchVtopApi('hrms/EmployeeSearchForStudent', {
      empId: query.trim(),
    });
  }

  /** Loads the full profile card HTML for a specific employee ID. */
  async getFacultyProfile(empId: string): Promise<string> {
    return this.fetchVtopApi('hrms/EmployeeSearch1ForStudent', {
      empId: empId.trim(),
    });
  }

  /** Loads Dean and HoD details HTML from `/vtop/hrms/viewHodDeanDetails`. */
  async getHodDeanDetails(): Promise<string> {
    return this.fetchVtopApi('hrms/viewHodDeanDetails', {
      verifyMenu: 'true',
    });
  }

  // ── SWF Events & Registration ─────────────────────────────────────────

  /**
   * Upcoming/registered SWF events and board member certificates.
   * Cached and parsed before cache write.
   */
  async getSwfEvents(forceRefresh = false): Promise<Versioned<SwfEventsData>> {
    return this.fetchWithCache(
      'swf_events',
      () =>
        this.fetchVtopApi('event/swf/loadEventRegistration', {
          verifyMenu: 'true',
          nocache: String(Date.now()),
        }),
      forceRefresh,
    );
  }

  /** Registers the student for a given SWF event (uses VTOP's exact endpoint spelling). */
  async registerSwfEvent(eventId: string): Promise<string> {
    return this.fetchVtopApi('event/swf/registered/doEventRegistraiton', {
      eventId,
    });
  }

  /** Opens/downloads participant or achiever SWF certificate via VTOP POST form. */
  downloadSwfCertificate(
    kind: 'participant' | 'achiever',
    eventId: string,
  ): void {
    const action =
      kind === 'achiever'
        ? '/vtop/events/swf/doDownloadWinnerCertificate'
        : '/vtop/events/swf/doDownloadCertificate';
    this.postDownloadForm(action, { eventId });
  }

  /** Opens/downloads SWF club/chapter board member certificate via VTOP POST form. */
  downloadSwfBoardCertificate(params: {
    associationId: string;
    generatedYear: string;
    roleId: string;
  }): void {
    this.postDownloadForm(
      '/vtop/events/swf/doDownloadCertificateForBoardMembers',
      {
        associationId: params.associationId,
        generatedYear: params.generatedYear,
        roleId: params.roleId,
      },
    );
  }
}
