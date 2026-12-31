import {
  CourseSummary,
  DetailedAttendanceCourse,
  FacultyProfile,
  LateHourStatusEntry,
  LeaveEntry,
  Semester,
  StudentProfile,
  TimetableCourse,
} from '../types/vtop';
import {
  extractFacultyEmpId,
  facultyKey,
  formatFacultyDisplayName,
  normalizeFacultyName,
  parseFacultyProfile,
  parseFacultySearchResults,
  parseHodDeanDetails,
} from '../parsers/faculty';
import { parseTimetable } from '../parsers/timetable';
import { parseStudentAttendance } from '../parsers/attendance';
import { parseLateHourRows } from '../parsers/late-hour';
import { parseLeaveRows } from '../parsers/leave';
import { parseStudentProfile } from '../parsers/profile';
import { getCachedData, scopedCacheKey, setCachedData } from './cache';
import { currentCacheAccount } from './attendanceSemester';
import type { VTOPNetwork } from './network';

export type FacultySourceLabel =
  | 'Dean & HoD'
  | 'Profile'
  | 'Timetable'
  | 'Attendance'
  | 'Late Hour'
  | 'Leave'
  | 'Recent'
  | 'Search';

export interface KnownFacultyEntry {
  key: string;
  empId?: string;
  rawName: string;
  name: string;
  courses: string[];
  sources: FacultySourceLabel[];
  mobile?: string;
  profile?: FacultyProfile;
}

export interface FacultySection {
  id: string;
  title: string;
  variant:
    'leadership' | 'proctor' | 'semester' | 'lateHour' | 'leave' | 'recent';
  items: KnownFacultyEntry[];
}

export interface RecentFacultyEntry {
  empId: string;
  name: string;
  savedAtMs: number;
}

export interface FacultyDirectoryStore {
  profiles: Record<string, FacultyProfile>;
  nameIds: Record<string, string>;
  misses: Record<string, number>;
  leadership: FacultyProfile[];
  leadershipTs: number;
  recent: RecentFacultyEntry[];
}

export interface LocalFacultySources {
  proctor: KnownFacultyEntry | null;
  semesterBatches: Array<{ id: string; title: string; rawNames: string[] }>;
  missingSemesters: Semester[];
  coursesByKey: Record<string, string[]>;
  timetableKeys: Set<string>;
  attendanceKeys: Set<string>;
  lateHourByKey: Record<string, string>;
  leaveByKey: Record<string, string>;
  allRawNames: string[];
}

const PROFILES_KEY = 'faculty_profiles_map';
const NAME_IDS_KEY = 'faculty_name_map';
const MISSES_KEY = 'faculty_misses_map';
const LEADERSHIP_KEY = 'faculty_leadership';
const RECENT_KEY = 'faculty_recent';
const MAX_RECENT = 12;
const RECENT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LEADERSHIP_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 24 * 60 * 60 * 1000;
const LOOKUP_INTERVAL_MS = 500;
const PAST_SEM_INTERVAL_MS = 800;

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Single-flight & per-session attempt tracking so reopening Faculty Info or
// store updates never burst-hit or re-query VTOP for already-tried entries.
const attemptedByScope = new Map<string, Set<string>>();
const pastSemAttemptedByScope = new Map<string, Set<string>>();
const leadershipAttemptedByScope = new Set<string>();
const hostelMetaAttemptedByScope = new Set<string>();
let resolveChain: Promise<unknown> = Promise.resolve();
let pastSemChain: Promise<unknown> = Promise.resolve();

const getScopedSet = (
  map: Map<string, Set<string>>,
  scope: string,
): Set<string> => {
  let set = map.get(scope);
  if (!set) {
    set = new Set<string>();
    map.set(scope, set);
  }
  return set;
};

const getAttemptedSet = (scope: string): Set<string> =>
  getScopedSet(attemptedByScope, scope);

const lookupDedupeKey = (raw: string): string =>
  extractFacultyEmpId(raw) || facultyKey(raw) || raw.trim().toLowerCase();

const isSkippedFacultyName = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.toLowerCase().includes('(apt)')) return true;
  if (/^(tba|n\/?a|-+)$/i.test(trimmed)) return true;
  return false;
};

const isSkippedApproverName = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (isSkippedFacultyName(trimmed)) return true;
  if (
    /^(pending|waiting|approved|rejected|cancelled|canceled|warden|chief warden|proctor|self|auto|system|none)$/i.test(
      trimmed,
    )
  ) {
    return true;
  }
  return normalizeFacultyName(trimmed).length < 3;
};

const toLateHourList = (raw: unknown): LateHourStatusEntry[] => {
  if (Array.isArray(raw)) return raw as LateHourStatusEntry[];
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return parseLateHourRows(raw) || [];
    } catch {
      return [];
    }
  }
  return [];
};

const toLeaveList = (raw: unknown): LeaveEntry[] => {
  if (Array.isArray(raw)) return raw as LeaveEntry[];
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return parseLeaveRows(raw) || [];
    } catch {
      return [];
    }
  }
  return [];
};

const toTimetableList = (raw: unknown): TimetableCourse[] => {
  if (Array.isArray(raw)) return raw as TimetableCourse[];
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return parseTimetable(raw) || [];
    } catch {
      return [];
    }
  }
  return [];
};

const toAttendanceList = (
  raw: unknown,
): Array<Pick<DetailedAttendanceCourse | CourseSummary, 'faculty'>> => {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      return parseStudentAttendance(raw) || [];
    } catch {
      return [];
    }
  }
  return [];
};

const isOnlineVtop = (network: VTOPNetwork): boolean =>
  !(typeof window !== 'undefined' && (window as any).__RETOP_OFFLINE__) &&
  Boolean(network?.csrf);

const hasInlinePhoto = (src?: string): boolean =>
  Boolean(src && src.startsWith('data:image/') && src.length > 100);

export async function loadFacultyDirectoryStore(): Promise<FacultyDirectoryStore> {
  const [profiles, nameIds, misses, leadershipWrap, recentRaw] =
    await Promise.all([
      getCachedData<Record<string, FacultyProfile>>(PROFILES_KEY),
      getCachedData<Record<string, string>>(NAME_IDS_KEY),
      getCachedData<Record<string, number>>(MISSES_KEY),
      getCachedData<{ ts: number; profiles: FacultyProfile[] }>(LEADERSHIP_KEY),
      getCachedData<RecentFacultyEntry[]>(RECENT_KEY),
    ]);

  const cutoff = Date.now() - RECENT_TTL_MS;
  const recent = (Array.isArray(recentRaw) ? recentRaw : [])
    .filter((entry) => entry?.empId && entry.savedAtMs >= cutoff)
    .slice(0, MAX_RECENT);

  return {
    profiles: profiles && typeof profiles === 'object' ? profiles : {},
    nameIds: nameIds && typeof nameIds === 'object' ? nameIds : {},
    misses: misses && typeof misses === 'object' ? misses : {},
    leadership: Array.isArray(leadershipWrap?.profiles)
      ? leadershipWrap.profiles
      : [],
    leadershipTs:
      typeof leadershipWrap?.ts === 'number' ? leadershipWrap.ts : 0,
    recent,
  };
}

export async function saveFacultyProfile(
  store: FacultyDirectoryStore,
  profile: FacultyProfile,
): Promise<FacultyDirectoryStore> {
  const empId = profile.empId.trim();
  if (!empId) return store;
  const profiles = { ...store.profiles, [empId]: profile };
  const key = facultyKey(profile.name);
  const nameIds = key ? { ...store.nameIds, [key]: empId } : store.nameIds;
  await Promise.all([
    setCachedData(PROFILES_KEY, profiles),
    key ? setCachedData(NAME_IDS_KEY, nameIds) : Promise.resolve(),
  ]);
  return { ...store, profiles, nameIds };
}

export async function recordRecentFaculty(
  store: FacultyDirectoryStore,
  profile: FacultyProfile,
): Promise<FacultyDirectoryStore> {
  const empId = profile.empId.trim();
  if (!empId) return store;
  const now = Date.now();
  const cutoff = now - RECENT_TTL_MS;
  const entry: RecentFacultyEntry = {
    empId,
    name: profile.name.trim(),
    savedAtMs: now,
  };
  const recent = [
    entry,
    ...store.recent.filter((r) => r.empId !== empId && r.savedAtMs >= cutoff),
  ].slice(0, MAX_RECENT);
  await setCachedData(RECENT_KEY, recent);
  return { ...store, recent };
}

export async function clearRecentFaculty(
  store: FacultyDirectoryStore,
): Promise<FacultyDirectoryStore> {
  await setCachedData(RECENT_KEY, []);
  return { ...store, recent: [] };
}

export function lookupCachedProfile(
  raw: string,
  store: FacultyDirectoryStore,
): FacultyProfile | undefined {
  const empId = extractFacultyEmpId(raw) || store.nameIds[facultyKey(raw)];
  return empId ? store.profiles[empId] : undefined;
}

/**
 * Cache-first HRMS lookup for a student's proctor photo. Never hits VTOP's
 * 404-prone `/vtop/users/image/staffPhoto?id=...` endpoint; uses
 * `hrms/EmployeeSearch1ForStudent` once and persists in `faculty_profiles_map`.
 */
export async function hydrateProctorPhotoCached<
  T extends { proctor?: StudentProfile['proctor'] | null },
>(network: VTOPNetwork, studentProfile: T): Promise<T> {
  const proctor = studentProfile?.proctor;
  if (!proctor || !proctor.name) return studentProfile;
  if (hasInlinePhoto(proctor.photoUrl)) return studentProfile;

  const empId = (proctor.id || '').trim();
  let store = await loadFacultyDirectoryStore();
  const cached =
    (empId && store.profiles[empId]) ||
    lookupCachedProfile(proctor.name, store);
  if (cached?.photoDataUrl && hasInlinePhoto(cached.photoDataUrl)) {
    return {
      ...studentProfile,
      proctor: { ...proctor, photoUrl: cached.photoDataUrl },
    };
  }

  if (!isOnlineVtop(network) || !/^\d+$/.test(empId)) {
    return studentProfile;
  }

  const scope = currentCacheAccount();
  const attempted = getAttemptedSet(scope);
  const missKey = empId;
  const lastMiss = store.misses[missKey];
  if (
    attempted.has(empId) ||
    (lastMiss && Date.now() - lastMiss < MISS_TTL_MS)
  ) {
    return studentProfile;
  }

  attempted.add(empId);
  try {
    const html = await network.getFacultyProfile(empId);
    const parsed = parseFacultyProfile(html, empId);
    if (parsed) {
      store = await saveFacultyProfile(store, parsed);
      if (hasInlinePhoto(parsed.photoDataUrl)) {
        return {
          ...studentProfile,
          proctor: { ...proctor, photoUrl: parsed.photoDataUrl! },
        };
      }
    }
    const misses = { ...store.misses, [missKey]: Date.now() };
    await setCachedData(MISSES_KEY, misses);
  } catch {
    const misses = { ...store.misses, [missKey]: Date.now() };
    await setCachedData(MISSES_KEY, misses);
  }
  return studentProfile;
}

export async function collectLocalFacultySources(params: {
  ttSemesters: Semester[];
  ttSelectedSem: string;
  ttCourses: TimetableCourse[];
  attendance: CourseSummary[];
}): Promise<LocalFacultySources> {
  const owner = currentCacheAccount();
  const cachedSems =
    (await getCachedData<Semester[]>(
      scopedCacheKey('tt_semester_list', owner),
    )) || [];
  const rawProfile =
    (await getCachedData<StudentProfile | string>(
      scopedCacheKey('student_profile_parsed', owner),
    )) ||
    (await getCachedData<StudentProfile | string>(
      scopedCacheKey('student_profile_data', owner),
    ));

  let parsedProfile: StudentProfile | null = null;
  if (rawProfile && typeof rawProfile === 'string') {
    try {
      parsedProfile = parseStudentProfile(rawProfile);
    } catch {
      parsedProfile = null;
    }
  } else if (rawProfile && typeof rawProfile === 'object') {
    parsedProfile = rawProfile;
  }

  const allRawSet = new Set<string>();
  let proctor: KnownFacultyEntry | null = null;
  if (parsedProfile?.proctor?.name) {
    const p = parsedProfile.proctor;
    const rawEmpId = (p.id || '').trim();
    const empId = rawEmpId || `proctor_${facultyKey(p.name)}`;
    const inlinePhoto = hasInlinePhoto(p.photoUrl) ? p.photoUrl : undefined;
    const profile: FacultyProfile = {
      empId,
      name: p.name.trim(),
      designation: (p.designation || 'Proctor').trim(),
      department: (p.dept || '').trim(),
      school: (p.school || '').trim(),
      email: (p.email || '').trim(),
      cabin: (p.cabin || '').trim(),
      ...(inlinePhoto ? { photoDataUrl: inlinePhoto } : {}),
    };
    proctor = {
      key: facultyKey(profile.name) || empId,
      empId,
      rawName: rawEmpId ? `${rawEmpId} - ${profile.name}` : profile.name,
      name: formatFacultyDisplayName(profile.name) || profile.name,
      courses: [],
      sources: ['Profile'],
      ...(p.mobile?.trim() ? { mobile: p.mobile.trim() } : {}),
      profile,
    };
    if (!inlinePhoto) {
      // Queue Proctor for the same cached, rate-spaced HRMS resolver.
      allRawSet.add(proctor.rawName);
    }
  }

  // Merge live and cached semester lists, newest/current first.
  const semMap = new Map<string, Semester>();
  for (const s of [...params.ttSemesters, ...cachedSems]) {
    if (s?.id && !semMap.has(s.id)) semMap.set(s.id, s);
  }
  const semesters = Array.from(semMap.values()).sort((a, b) => {
    const aCur = a.id === params.ttSelectedSem || a.isLatest ? 1 : 0;
    const bCur = b.id === params.ttSelectedSem || b.isLatest ? 1 : 0;
    if (aCur !== bCur) return bCur - aCur;
    return b.id.localeCompare(a.id);
  });

  const timetableKeys = new Set<string>();
  const attendanceKeys = new Set<string>();
  const lateHourByKey: Record<string, string> = {};
  const leaveByKey: Record<string, string> = {};
  const coursesSets = new Map<string, Set<string>>();
  const semesterBatches: Array<{
    id: string;
    title: string;
    rawNames: string[];
  }> = [];
  const missingSemesters: Semester[] = [];

  const addCourse = (rawFac: string, courseTitle?: string) => {
    const k = facultyKey(rawFac);
    if (!k) return;
    if (courseTitle?.trim()) {
      let set = coursesSets.get(k);
      if (!set) {
        set = new Set<string>();
        coursesSets.set(k, set);
      }
      set.add(courseTitle.trim());
    }
  };

  for (const sem of semesters) {
    const [rawTt, rawAtt] = await Promise.all([
      getCachedData<unknown>(scopedCacheKey(`tt_${sem.id}`, owner)),
      getCachedData<unknown>(
        scopedCacheKey(`attendance_detailed_${sem.id}`, owner),
      ),
    ]);
    const ttList =
      sem.id === params.ttSelectedSem && params.ttCourses.length > 0
        ? params.ttCourses
        : toTimetableList(rawTt);
    const attList =
      sem.id === params.ttSelectedSem && params.attendance.length > 0
        ? params.attendance
        : toAttendanceList(rawAtt);

    if (ttList.length === 0) {
      missingSemesters.push(sem);
    }

    const semRaws: string[] = [];
    const semSeen = new Set<string>();
    for (const c of ttList) {
      const raw = (c.faculty || '').trim();
      if (isSkippedFacultyName(raw)) continue;
      timetableKeys.add(facultyKey(raw));
      addCourse(raw, c.title);
      allRawSet.add(raw);
      if (!semSeen.has(raw)) {
        semSeen.add(raw);
        semRaws.push(raw);
      }
    }
    for (const a of attList) {
      const raw = (a.faculty || '').trim();
      if (isSkippedFacultyName(raw)) continue;
      attendanceKeys.add(facultyKey(raw));
      allRawSet.add(raw);
      if (!semSeen.has(raw)) {
        semSeen.add(raw);
        semRaws.push(raw);
      }
    }
    if (semRaws.length > 0) {
      semesterBatches.push({
        id: sem.id,
        title: sem.label || sem.id,
        rawNames: semRaws,
      });
    }
  }

  // If no semester list was cached yet, still surface live store courses.
  if (semesterBatches.length === 0) {
    const fallbackRaws: string[] = [];
    const seen = new Set<string>();
    for (const c of params.ttCourses) {
      const raw = (c.faculty || '').trim();
      if (isSkippedFacultyName(raw)) continue;
      timetableKeys.add(facultyKey(raw));
      addCourse(raw, c.title);
      allRawSet.add(raw);
      if (!seen.has(raw)) {
        seen.add(raw);
        fallbackRaws.push(raw);
      }
    }
    for (const a of params.attendance) {
      const raw = (a.faculty || '').trim();
      if (isSkippedFacultyName(raw)) continue;
      attendanceKeys.add(facultyKey(raw));
      allRawSet.add(raw);
      if (!seen.has(raw)) {
        seen.add(raw);
        fallbackRaws.push(raw);
      }
    }
    if (fallbackRaws.length > 0) {
      semesterBatches.push({
        id: params.ttSelectedSem || 'current',
        title: 'Current Semester',
        rawNames: fallbackRaws,
      });
    }
  }

  // Read cached Late Hour & Leave Request entries to tag faculty & approvers.
  const [rawLhStatus, rawLhHistory, rawLeaveStatus, rawLeaveHistory] =
    await Promise.all([
      getCachedData<unknown>(scopedCacheKey('late_hour_status', owner)),
      getCachedData<unknown>(scopedCacheKey('late_hour_history', owner)),
      getCachedData<unknown>(scopedCacheKey('leave_status', owner)),
      getCachedData<unknown>(scopedCacheKey('leave_history', owner)),
    ]);

  for (const entry of [
    ...toLateHourList(rawLhStatus),
    ...toLateHourList(rawLhHistory),
  ]) {
    const raw = (entry.appliedTo || '').trim();
    if (isSkippedFacultyName(raw)) continue;
    const k = facultyKey(raw);
    if (!k) continue;
    if (!lateHourByKey[k]) lateHourByKey[k] = raw;
    allRawSet.add(raw);
  }

  for (const entry of [
    ...toLeaveList(rawLeaveStatus),
    ...toLeaveList(rawLeaveHistory),
  ]) {
    const raw = (entry.approvedBy || '').trim();
    if (isSkippedApproverName(raw)) continue;
    const k = facultyKey(raw);
    if (!k) continue;
    if (!leaveByKey[k]) leaveByKey[k] = raw;
    allRawSet.add(raw);
  }

  const coursesByKey: Record<string, string[]> = {};
  coursesSets.forEach((set, k) => {
    coursesByKey[k] = Array.from(set).sort();
  });

  return {
    proctor,
    semesterBatches,
    missingSemesters,
    coursesByKey,
    timetableKeys,
    attendanceKeys,
    lateHourByKey,
    leaveByKey,
    allRawNames: Array.from(allRawSet),
  };
}

/**
 * Fetches missing older-semester timetables gently (800ms spacing, single-flight,
 * cached with Infinity TTL by network.getTimetable for past semesters) and
 * notifies the caller after each non-empty semester so UI updates live.
 */
export function fetchMissingSemesterTimetables(params: {
  network: VTOPNetwork;
  missingSemesters: Semester[];
  ttSelectedSem: string;
  isCancelled: () => boolean;
  onSemesterLoaded: () => void;
}): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    const { network, missingSemesters, ttSelectedSem, isCancelled } = params;
    if (!isOnlineVtop(network) || isCancelled()) return false;
    const scope = currentCacheAccount();
    const attempted = getScopedSet(pastSemAttemptedByScope, scope);
    let loadedAny = false;
    let didRequest = false;

    for (const sem of missingSemesters) {
      if (isCancelled()) break;
      if (!sem?.id || attempted.has(sem.id)) continue;
      attempted.add(sem.id);
      if (didRequest) await delay(PAST_SEM_INTERVAL_MS);
      if (isCancelled()) break;
      didRequest = true;

      try {
        const isPast = sem.id !== ttSelectedSem && !sem.isLatest;
        const result = await network.getTimetable(sem.id, false, isPast);
        const list = toTimetableList(result);
        if (list.length > 0) {
          loadedAny = true;
          if (!isCancelled()) params.onSemesterLoaded();
        }
      } catch {
        // Skip failed semester for this session without hammering VTOP.
      }
    }
    return loadedAny;
  };

  const next = pastSemChain.then(run, run);
  pastSemChain = next.catch(() => false);
  return next;
}

/**
 * Ensures Late Hour and Leave histories are cached once per session so
 * faculty source pills and approvers populate without stressing VTOP.
 */
export async function ensureHostelFacultySourcesCached(
  network: VTOPNetwork,
): Promise<boolean> {
  if (!isOnlineVtop(network)) return false;
  const scope = currentCacheAccount();
  if (hostelMetaAttemptedByScope.has(scope)) return false;
  hostelMetaAttemptedByScope.add(scope);

  const owner = scope;
  const [lhStatus, lhHistory, leaveStatus, leaveHistory] = await Promise.all([
    getCachedData<unknown>(scopedCacheKey('late_hour_status', owner)),
    getCachedData<unknown>(scopedCacheKey('late_hour_history', owner)),
    getCachedData<unknown>(scopedCacheKey('leave_status', owner)),
    getCachedData<unknown>(scopedCacheKey('leave_history', owner)),
  ]);

  let fetchedAny = false;
  const tasks: Array<() => Promise<unknown>> = [];
  if (!lhStatus) tasks.push(() => network.getLateHourStatus(false));
  if (!lhHistory) tasks.push(() => network.getLateHourHistory(false));
  if (!leaveStatus) tasks.push(() => network.getLeaveStatus(false));
  if (!leaveHistory) tasks.push(() => network.getLeaveHistory(false));

  for (let i = 0; i < tasks.length; i++) {
    if (i > 0) await delay(LOOKUP_INTERVAL_MS);
    try {
      await tasks[i]();
      fetchedAny = true;
    } catch {
      // Non-fatal: student may be day scholar or endpoint unavailable.
    }
  }
  return fetchedAny;
}

export function buildFacultySections(
  sources: LocalFacultySources,
  store: FacultyDirectoryStore,
): FacultySection[] {
  const sections: FacultySection[] = [];
  const seenKeys = new Set<string>();

  const attachHostelSources = (
    nameKey: string,
    base: FacultySourceLabel[],
  ): FacultySourceLabel[] => {
    const out = [...base];
    if (nameKey && sources.lateHourByKey[nameKey] && !out.includes('Late Hour'))
      out.push('Late Hour');
    if (nameKey && sources.leaveByKey[nameKey] && !out.includes('Leave'))
      out.push('Leave');
    return out;
  };

  // 1. Dean & HoD
  const seenLead = new Set<string>();
  const leadershipItems: KnownFacultyEntry[] = [];
  for (const profile of store.leadership) {
    const dedupeKey = profile.empId || facultyKey(profile.name);
    if (!profile.name?.trim() || seenLead.has(dedupeKey)) continue;
    seenLead.add(dedupeKey);
    const k = facultyKey(profile.name);
    if (k) seenKeys.add(k);
    leadershipItems.push({
      key: dedupeKey,
      empId: profile.empId,
      rawName: profile.name,
      name: formatFacultyDisplayName(profile.name) || profile.name,
      courses: [],
      sources: attachHostelSources(k, ['Dean & HoD']),
      profile,
    });
  }
  if (leadershipItems.length > 0) {
    sections.push({
      id: 'dean_hod',
      title: 'Dean & HoD',
      variant: 'leadership',
      items: leadershipItems,
    });
  }

  // 2. Proctor (merge cached HRMS photo/details when resolved)
  if (sources.proctor) {
    const cachedProctor =
      (sources.proctor.empId && store.profiles[sources.proctor.empId]) ||
      lookupCachedProfile(sources.proctor.rawName, store);
    const mergedProfile: FacultyProfile | undefined = cachedProctor
      ? {
          ...cachedProctor,
          ...sources.proctor.profile,
          photoDataUrl:
            sources.proctor.profile?.photoDataUrl || cachedProctor.photoDataUrl,
          cabin: sources.proctor.profile?.cabin || cachedProctor.cabin,
          email: sources.proctor.profile?.email || cachedProctor.email,
          department:
            sources.proctor.profile?.department || cachedProctor.department,
          school: sources.proctor.profile?.school || cachedProctor.school,
          designation:
            sources.proctor.profile?.designation || cachedProctor.designation,
        }
      : sources.proctor.profile;
    const pk = facultyKey(sources.proctor.name);
    if (pk) seenKeys.add(pk);
    sections.push({
      id: 'proctor',
      title: 'Proctor',
      variant: 'proctor',
      items: [
        {
          ...sources.proctor,
          sources: attachHostelSources(pk, sources.proctor.sources),
          profile: mergedProfile,
        },
      ],
    });
  }

  // 3. Semester history (current first)
  for (const batch of sources.semesterBatches) {
    const grouped = new Map<string, string[]>();
    for (const raw of batch.rawNames) {
      const k = facultyKey(raw);
      if (!k) continue;
      const list = grouped.get(k) || [];
      list.push(raw);
      grouped.set(k, list);
    }

    const items: KnownFacultyEntry[] = [];
    for (const [k, raws] of grouped.entries()) {
      const profile = raws
        .map((r) => lookupCachedProfile(r, store))
        .find(Boolean);
      const displaySource =
        profile?.name || formatFacultyDisplayName(raws[0]) || raws[0];
      if (!displaySource || isSkippedFacultyName(displaySource)) continue;
      seenKeys.add(k);
      const baseSources: FacultySourceLabel[] = [];
      if (sources.timetableKeys.has(k)) baseSources.push('Timetable');
      else if (sources.attendanceKeys.has(k)) baseSources.push('Attendance');
      items.push({
        key: profile?.empId || k,
        empId: profile?.empId || extractFacultyEmpId(raws[0]) || undefined,
        rawName: raws[0],
        name: formatFacultyDisplayName(displaySource) || displaySource,
        courses: sources.coursesByKey[k] || [],
        sources: attachHostelSources(k, baseSources),
        profile,
      });
    }
    items.sort((a, b) => a.name.localeCompare(b.name));
    if (items.length > 0) {
      sections.push({
        id: batch.id,
        title: batch.title,
        variant: 'semester',
        items,
      });
    }
  }

  // 4. Late Hour-only faculty
  const lateHourItems: KnownFacultyEntry[] = [];
  for (const [k, raw] of Object.entries(sources.lateHourByKey)) {
    if (seenKeys.has(k)) continue;
    const profile = lookupCachedProfile(raw, store);
    const displaySource = profile?.name || formatFacultyDisplayName(raw) || raw;
    if (!displaySource || isSkippedFacultyName(displaySource)) continue;
    seenKeys.add(k);
    lateHourItems.push({
      key: profile?.empId || k,
      empId: profile?.empId || extractFacultyEmpId(raw) || undefined,
      rawName: raw,
      name: formatFacultyDisplayName(displaySource) || displaySource,
      courses: sources.coursesByKey[k] || [],
      sources: attachHostelSources(k, ['Late Hour']),
      profile,
    });
  }
  lateHourItems.sort((a, b) => a.name.localeCompare(b.name));
  if (lateHourItems.length > 0) {
    sections.push({
      id: 'late_hour',
      title: 'Late Hour',
      variant: 'lateHour',
      items: lateHourItems,
    });
  }

  // 5. Leave approvers not already shown above
  const leaveItems: KnownFacultyEntry[] = [];
  for (const [k, raw] of Object.entries(sources.leaveByKey)) {
    if (seenKeys.has(k)) continue;
    const profile = lookupCachedProfile(raw, store);
    const displaySource = profile?.name || formatFacultyDisplayName(raw) || raw;
    if (!displaySource || isSkippedApproverName(displaySource)) continue;
    seenKeys.add(k);
    leaveItems.push({
      key: profile?.empId || k,
      empId: profile?.empId || extractFacultyEmpId(raw) || undefined,
      rawName: raw,
      name: formatFacultyDisplayName(displaySource) || displaySource,
      courses: sources.coursesByKey[k] || [],
      sources: ['Leave'],
      profile,
    });
  }
  leaveItems.sort((a, b) => a.name.localeCompare(b.name));
  if (leaveItems.length > 0) {
    sections.push({
      id: 'leave_approvers',
      title: 'Leave Approvers',
      variant: 'leave',
      items: leaveItems,
    });
  }

  // 6. Recently viewed from search
  const recentItems: KnownFacultyEntry[] = [];
  for (const entry of store.recent) {
    const profile = store.profiles[entry.empId];
    if (!profile) continue;
    const displayName =
      formatFacultyDisplayName(profile.name || entry.name) || entry.name;
    const k = facultyKey(displayName);
    recentItems.push({
      key: entry.empId,
      empId: entry.empId,
      rawName: profile.name || entry.name,
      name: displayName,
      courses: k ? sources.coursesByKey[k] || [] : [],
      sources: attachHostelSources(k, ['Recent']),
      profile,
    });
  }
  if (recentItems.length > 0) {
    sections.push({
      id: 'recent',
      title: 'Recent',
      variant: 'recent',
      items: recentItems,
    });
  }

  return sections;
}

/** Fetches and caches Dean & HoD entries (7d when populated, 24h on empty/error). */
export async function ensureFacultyLeadership(
  network: VTOPNetwork,
  store: FacultyDirectoryStore,
): Promise<FacultyDirectoryStore> {
  if (!isOnlineVtop(network)) return store;
  const scope = currentCacheAccount();
  const age = Date.now() - store.leadershipTs;
  if (store.leadership.length > 0 && age < LEADERSHIP_TTL_MS) return store;
  if (store.leadership.length === 0 && age < MISS_TTL_MS) return store;
  if (leadershipAttemptedByScope.has(scope)) return store;
  leadershipAttemptedByScope.add(scope);

  try {
    const html = await network.getHodDeanDetails();
    const parsed = parseHodDeanDetails(html);
    const enriched: FacultyProfile[] = [];
    for (const entry of parsed) {
      if (!entry.photoDataUrl && /^\d+$/.test(entry.empId)) {
        const cached = store.profiles[entry.empId];
        if (cached) {
          enriched.push({
            ...entry,
            photoDataUrl: cached.photoDataUrl || entry.photoDataUrl,
            email: entry.email || cached.email,
            cabin: entry.cabin || cached.cabin,
            department: entry.department || cached.department,
            school: entry.school || cached.school,
          });
          continue;
        }
        try {
          await delay(LOOKUP_INTERVAL_MS);
          const profHtml = await network.getFacultyProfile(entry.empId);
          const full = parseFacultyProfile(profHtml, entry.empId);
          if (full) {
            store = await saveFacultyProfile(store, full);
            enriched.push({
              ...entry,
              photoDataUrl: full.photoDataUrl || entry.photoDataUrl,
              email: entry.email || full.email,
              cabin: entry.cabin || full.cabin,
              department: entry.department || full.department,
              school: entry.school || full.school,
            });
            continue;
          }
        } catch {
          // Keep leadership entry without photo if enrichment fails.
        }
      }
      enriched.push(entry);
    }
    const ts = Date.now();
    await setCachedData(LEADERSHIP_KEY, { ts, profiles: enriched });
    return { ...store, leadership: enriched, leadershipTs: ts };
  } catch {
    const ts = Date.now();
    await setCachedData(LEADERSHIP_KEY, { ts, profiles: store.leadership });
    return { ...store, leadershipTs: ts };
  }
}

/**
 * Gently resolves uncached HRMS profiles & photos for known faculty names
 * sequentially behind a single-flight mutex (500ms spacing, deduped by ID/key,
 * 24h miss cache, 30d profile cache) so VTOP is never stressed.
 */
export function resolveKnownFacultyProfiles(params: {
  network: VTOPNetwork;
  rawNames: string[];
  store: FacultyDirectoryStore;
  isCancelled: () => boolean;
  onStoreUpdate: (next: FacultyDirectoryStore) => void;
}): Promise<FacultyDirectoryStore> {
  const run = async (): Promise<FacultyDirectoryStore> => {
    const { network, rawNames, isCancelled, onStoreUpdate } = params;
    if (!isOnlineVtop(network) || isCancelled()) return params.store;

    // Reload freshest store inside the lock so queued callers reuse newly cached items.
    let store = await loadFacultyDirectoryStore();
    const scope = currentCacheAccount();
    const attempted = getAttemptedSet(scope);
    const now = Date.now();
    const batchSeen = new Set<string>();
    let didRequest = false;

    for (const raw of rawNames) {
      if (isCancelled()) break;
      const trimmed = raw.trim();
      if (!trimmed) continue;
      const dKey = lookupDedupeKey(trimmed);
      if (batchSeen.has(dKey) || attempted.has(dKey)) continue;
      batchSeen.add(dKey);

      const existing = lookupCachedProfile(trimmed, store);
      if (existing && hasInlinePhoto(existing.photoDataUrl)) {
        attempted.add(dKey);
        continue;
      }

      const lastMiss = store.misses[dKey];
      if (lastMiss && now - lastMiss < MISS_TTL_MS) {
        attempted.add(dKey);
        continue;
      }

      if (didRequest) await delay(LOOKUP_INTERVAL_MS);
      if (isCancelled()) break;
      didRequest = true;
      attempted.add(dKey);

      try {
        let empId =
          extractFacultyEmpId(trimmed) || store.nameIds[facultyKey(trimmed)];
        if (!empId) {
          const cleanName = normalizeFacultyName(trimmed);
          if (cleanName.length >= 3) {
            const school =
              trimmed
                .split(/\s*-\s*/)
                .pop()
                ?.trim() || '';
            const searchHtml = await network.searchFaculty(cleanName);
            const hits = parseFacultySearchResults(searchHtml);
            if (hits.length > 0) {
              const match =
                hits.find(
                  (h) =>
                    school && h.school.toLowerCase() === school.toLowerCase(),
                ) || hits[0];
              empId = match.empId;
              const nameIds = {
                ...store.nameIds,
                [facultyKey(trimmed)]: empId,
              };
              store = { ...store, nameIds };
              await setCachedData(NAME_IDS_KEY, nameIds);
            }
          }
        }

        if (isCancelled()) break;

        if (!empId) {
          const misses = { ...store.misses, [dKey]: Date.now() };
          store = { ...store, misses };
          await setCachedData(MISSES_KEY, misses);
          onStoreUpdate(store);
          continue;
        }

        const cachedById = store.profiles[empId];
        if (cachedById && hasInlinePhoto(cachedById.photoDataUrl)) {
          onStoreUpdate(store);
          continue;
        }

        const profHtml = await network.getFacultyProfile(empId);
        const fetched = parseFacultyProfile(profHtml, empId);
        if (fetched) {
          store = await saveFacultyProfile(store, fetched);
          if (!hasInlinePhoto(fetched.photoDataUrl)) {
            const misses = { ...store.misses, [dKey]: Date.now() };
            store = { ...store, misses };
            await setCachedData(MISSES_KEY, misses);
          }
        } else {
          const misses = { ...store.misses, [dKey]: Date.now() };
          store = { ...store, misses };
          await setCachedData(MISSES_KEY, misses);
        }
        onStoreUpdate(store);
      } catch {
        // Record a short miss on network failure so we do not hammer VTOP in a loop.
        const misses = { ...store.misses, [dKey]: Date.now() };
        store = { ...store, misses };
        await setCachedData(MISSES_KEY, misses);
      }
    }
    return store;
  };

  const next = resolveChain.then(run, run);
  resolveChain = next.catch(() => undefined);
  return next;
}
