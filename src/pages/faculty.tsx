import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { refreshEventFor } from '../utils/routes';
import { MtrlIcon } from '../components/mtrl';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { FacultyProfile, FacultySearchHit } from '../types/vtop';
import {
  formatFacultyDisplayName,
  parseFacultyProfile,
  parseFacultySearchResults,
} from '../parsers/faculty';
import {
  buildFacultySections,
  clearRecentFaculty,
  collectLocalFacultySources,
  ensureFacultyLeadership,
  ensureHostelFacultySourcesCached,
  FacultyDirectoryStore,
  FacultySourceLabel,
  fetchMissingSemesterTimetables,
  KnownFacultyEntry,
  loadFacultyDirectoryStore,
  LocalFacultySources,
  recordRecentFaculty,
  resolveKnownFacultyProfiles,
  saveFacultyProfile,
} from '../utils/facultyDirectory';
import { ViewType } from '../types/vtop';
import { useDataStore } from '../store/dataStore';
import { useAppStore } from '../store/appStore';
import { currentCampus } from '../utils/campus';

interface FacultyPageProps {
  network: VTOPNetwork;
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

/** Circular faculty avatar with white side bars for non-AP campuses (keeps neck uncropped). */
const FacultyAvatar: React.FC<{
  photo?: string;
  name: string;
  sizeClass: string;
  selected?: boolean;
  hoverScale?: boolean;
  textClass?: string;
}> = ({
  photo,
  name,
  sizeClass,
  selected = false,
  hoverScale = true,
  textClass = 'text-lg',
}) => {
  const scaleCls = hoverScale
    ? 'transition-transform group-hover:scale-105'
    : '';
  if (photo) {
    return (
      <div
        className={`${sizeClass} rounded-full overflow-hidden bg-white shrink-0 flex items-start justify-center ${scaleCls}`}
      >
        <img
          src={photo}
          alt={name}
          className={
            currentCampus() !== 'vitap'
              ? 'h-full w-[80%] object-cover object-top'
              : 'w-full h-full object-cover object-top'
          }
        />
      </div>
    );
  }
  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 ${scaleCls} ${
        selected
          ? 'bg-(--mtrl-sys-color-primary) text-(--mtrl-sys-color-on-primary)'
          : 'bg-(--mtrl-sys-color-surface-container-highest) text-(--mtrl-sys-color-primary)'
      }`}
    >
      <span className={`${textClass} font-bold`}>{initials(name) || 'F'}</span>
    </div>
  );
};

export const FacultyPage: React.FC<FacultyPageProps> = ({ network }) => {
  const ttSemesters = useDataStore((s) => s.ttSemesters);
  const ttSelectedSem = useDataStore((s) => s.ttSelectedSem);
  const ttCourses = useDataStore((s) => s.ttCourses);
  const attendance = useDataStore((s) => s.attendance);

  const query = useAppStore((s) => s.pageSearchQueries.faculty || '');
  const submitSeq = useAppStore((s) => s.pageSearchSubmitSeq.faculty || 0);
  const setPageSearchQuery = useAppStore((s) => s.setPageSearchQuery);
  const [hits, setHits] = useState<FacultySearchHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [error, setError] = useState('');

  const [store, setStore] = useState<FacultyDirectoryStore>({
    profiles: {},
    nameIds: {},
    misses: {},
    leadership: [],
    leadershipTs: 0,
    recent: [],
  });
  const [sources, setSources] = useState<LocalFacultySources>({
    proctor: null,
    semesterBatches: [],
    missingSemesters: [],
    coursesByKey: {},
    timetableKeys: new Set(),
    attendanceKeys: new Set(),
    lateHourByKey: {},
    leaveByKey: {},
    allRawNames: [],
  });
  const [loadingDirectory, setLoadingDirectory] = useState(true);
  const setCurrentView = useAppStore((s) => s.setCurrentView);

  const sourceRouteFor = (label: FacultySourceLabel): ViewType | null => {
    switch (label) {
      case 'Timetable':
        return 'timetable';
      case 'Attendance':
        return 'attendance';
      case 'Late Hour':
        return 'lateHour';
      case 'Leave':
        return 'leaveRequest';
      case 'Profile':
        return 'profile';
      default:
        return null;
    }
  };

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [selectedEntry, setSelectedEntry] = useState<KnownFacultyEntry | null>(
    null,
  );
  const [loadingProfile, setLoadingProfile] = useState(false);
  const storeRef = useRef(store);
  storeRef.current = store;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [loadedStore, localSources] = await Promise.all([
          loadFacultyDirectoryStore(),
          collectLocalFacultySources({
            ttSemesters,
            ttSelectedSem,
            ttCourses,
            attendance,
          }),
        ]);
        if (cancelled) return;
        setStore(loadedStore);
        setSources(localSources);
        setLoadingDirectory(false);

        const refreshAndResolve = async (
          currentStore: FacultyDirectoryStore,
        ) => {
          const freshSources = await collectLocalFacultySources({
            ttSemesters,
            ttSelectedSem,
            ttCourses,
            attendance,
          });
          if (cancelled) return currentStore;
          setSources(freshSources);
          return resolveKnownFacultyProfiles({
            network,
            rawNames: freshSources.allRawNames,
            store: currentStore,
            isCancelled: () => cancelled,
            onStoreUpdate: (next) => {
              if (!cancelled) setStore(next);
            },
          });
        };

        const withLeadership = await ensureFacultyLeadership(
          network,
          loadedStore,
        );
        if (cancelled) return;
        setStore(withLeadership);

        let latestStore = await resolveKnownFacultyProfiles({
          network,
          rawNames: localSources.allRawNames,
          store: withLeadership,
          isCancelled: () => cancelled,
          onStoreUpdate: (next) => {
            if (!cancelled) setStore(next);
          },
        });
        if (cancelled) return;

        // Fetch Late Hour & Leave histories once (cached) to tag faculty & approvers.
        const hostelUpdated = await ensureHostelFacultySourcesCached(network);
        if (cancelled) return;
        if (hostelUpdated) {
          latestStore = await refreshAndResolve(latestStore);
          if (cancelled) return;
        }

        // Gently fetch missing older-semester timetables (800ms spacing, cached forever).
        if (localSources.missingSemesters.length > 0) {
          await fetchMissingSemesterTimetables({
            network,
            missingSemesters: localSources.missingSemesters,
            ttSelectedSem,
            isCancelled: () => cancelled,
            onSemesterLoaded: () => {
              void refreshAndResolve(storeRef.current).then((next) => {
                if (!cancelled) setStore(next);
              });
            },
          });
        }
      } catch (e) {
        console.error('Faculty directory load failed', e);
        if (!cancelled) setLoadingDirectory(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [network, ttSemesters, ttSelectedSem, ttCourses, attendance]);

  const sections = useMemo(
    () => buildFacultySections(sources, store),
    [sources, store],
  );

  // Keep selected profile refreshed when background photo loading completes.
  const activeEntry = useMemo(() => {
    if (!selectedEntry) return null;
    if (selectedEntry.empId && store.profiles[selectedEntry.empId]) {
      return {
        ...selectedEntry,
        profile: store.profiles[selectedEntry.empId],
      };
    }
    return selectedEntry;
  }, [selectedEntry, store.profiles]);

  const openProfileById = useCallback(
    async (
      empId: string,
      fallbackEntry?: Partial<KnownFacultyEntry>,
      saveToRecent = false,
    ) => {
      const key = empId || fallbackEntry?.key || '';
      setSelectedKey(key);
      const cached = storeRef.current.profiles[empId];
      if (cached) {
        setSelectedEntry({
          key,
          empId,
          rawName: cached.name || fallbackEntry?.rawName || empId,
          name:
            formatFacultyDisplayName(
              cached.name || fallbackEntry?.name || '',
            ) || cached.name,
          courses: fallbackEntry?.courses || [],
          sources: fallbackEntry?.sources || [],
          mobile: fallbackEntry?.mobile,
          profile: cached,
        });
        if (saveToRecent) {
          const next = await recordRecentFaculty(storeRef.current, cached);
          setStore(next);
        }
        return;
      }

      setLoadingProfile(true);
      try {
        const html = await network.getFacultyProfile(empId);
        const parsed = parseFacultyProfile(html, empId);
        if (parsed) {
          let next = await saveFacultyProfile(storeRef.current, parsed);
          if (saveToRecent) next = await recordRecentFaculty(next, parsed);
          setStore(next);
          setSelectedEntry({
            key,
            empId,
            rawName: parsed.name,
            name: formatFacultyDisplayName(parsed.name) || parsed.name,
            courses: fallbackEntry?.courses || [],
            sources: fallbackEntry?.sources || [],
            mobile: fallbackEntry?.mobile,
            profile: parsed,
          });
        }
      } catch (e: any) {
        setError(e?.message || 'Unable to load faculty profile.');
      } finally {
        setLoadingProfile(false);
      }
    },
    [network],
  );

  const openKnownEntry = useCallback(
    (entry: KnownFacultyEntry) => {
      setError('');
      setSelectedKey(entry.key);
      setSelectedEntry(entry);
      if (!entry.profile && entry.empId && /^\d+$/.test(entry.empId)) {
        void openProfileById(entry.empId, entry, false);
      }
    },
    [openProfileById],
  );

  const runSearch = useCallback(
    async (rawQuery: string) => {
      const q = rawQuery.trim();
      if (!q) {
        setHasSearched(false);
        setHits([]);
        setError('');
        return;
      }
      if (q.length < 3) {
        setError('Enter at least 3 characters of faculty name or ID.');
        return;
      }
      setError('');
      setSearching(true);
      setHasSearched(true);
      try {
        const html = await network.searchFaculty(q);
        const parsed = parseFacultySearchResults(html);
        setHits(parsed);
        if (parsed.length === 1) {
          void openProfileById(
            parsed[0].empId,
            { name: parsed[0].name, sources: ['Search'] },
            true,
          );
        }
      } catch (e: any) {
        setError(e?.message || 'Unable to search faculty directory.');
      } finally {
        setSearching(false);
      }
    },
    [network, openProfileById],
  );

  useEffect(() => {
    const onRefresh = () => {
      if (query.trim().length >= 3) void runSearch(query);
    };
    const event = refreshEventFor('faculty');
    window.addEventListener(event, onRefresh);
    return () => window.removeEventListener(event, onRefresh);
  }, [query, runSearch]);

  useEffect(() => {
    if (!query.trim()) {
      setHasSearched(false);
      setHits([]);
      setError('');
    }
  }, [query]);

  useEffect(() => {
    if (submitSeq > 0) {
      void runSearch(query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitSeq]);

  const handleClearSearch = () => {
    setPageSearchQuery('faculty', '');
    setHits([]);
    setHasSearched(false);
    setError('');
  };

  const handleClearRecent = async () => {
    const next = await clearRecentFaculty(storeRef.current);
    setStore(next);
  };

  const activeProfile: FacultyProfile | undefined = activeEntry?.profile;
  const activeName =
    activeProfile?.name || activeEntry?.name || activeEntry?.rawName || '';

  return (
    <div className="h-full w-full overflow-y-auto custom-scrollbar">
      <div className="w-full max-w-6xl mx-auto px-5 md:px-8 pb-12 pt-4 flex flex-col gap-6">
        {error && (
          <div className="max-w-2xl mx-auto w-full px-4 py-3 rounded-2xl bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container) text-xs font-semibold">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left column: Search results OR known faculty directory */}
          <div className="lg:col-span-7 flex flex-col gap-6">
            {hasSearched ? (
              <section className="flex flex-col gap-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                    Search Results
                  </h2>
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="text-xs font-semibold text-(--mtrl-sys-color-primary) border-0 bg-transparent cursor-pointer hover:underline"
                  >
                    Back to directory
                  </button>
                </div>
                {searching && hits.length === 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-4 py-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <div
                        key={i}
                        className="flex flex-col items-center gap-2 animate-pulse"
                      >
                        <div className="w-[72px] h-[72px] rounded-full bg-(--mtrl-sys-color-surface-container-high)" />
                        <div className="w-16 h-3 rounded bg-(--mtrl-sys-color-surface-container-high)" />
                      </div>
                    ))}
                  </div>
                ) : hits.length === 0 ? (
                  <EmptyState
                    icon={() => (
                      <MtrlIcon name="person_search" className="text-[40px]" />
                    )}
                    msg="No matching faculty"
                    subMsg={`No entries matched "${query.trim()}".`}
                  />
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-4">
                    {hits.map((hit) => {
                      const selected = hit.empId === selectedKey;
                      const cached = store.profiles[hit.empId];
                      return (
                        <button
                          key={hit.empId}
                          type="button"
                          onClick={() =>
                            void openProfileById(
                              hit.empId,
                              { name: hit.name, sources: ['Search'] },
                              true,
                            )
                          }
                          className={`group flex flex-col items-center gap-2 px-2 py-3 rounded-2xl border-0 cursor-pointer transition-colors ${
                            selected
                              ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                              : 'bg-transparent hover:bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface)'
                          }`}
                        >
                          <FacultyAvatar
                            photo={cached?.photoDataUrl}
                            name={hit.name}
                            sizeClass="w-[72px] h-[72px]"
                            selected={selected}
                          />
                          <span className="text-xs font-medium text-center text-balance leading-snug line-clamp-2 max-w-full">
                            {formatFacultyDisplayName(hit.name) || hit.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : loadingDirectory ? (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-4 py-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-2 animate-pulse"
                  >
                    <div className="w-[72px] h-[72px] rounded-full bg-(--mtrl-sys-color-surface-container-high)" />
                    <div className="w-16 h-3 rounded bg-(--mtrl-sys-color-surface-container-high)" />
                  </div>
                ))}
              </div>
            ) : sections.length === 0 ? (
              <EmptyState
                icon={() => (
                  <MtrlIcon name="person_search" className="text-[40px]" />
                )}
                msg="Search faculty directory"
                subMsg="Look up cabin locations, email addresses, schools, and departments."
              />
            ) : (
              sections.map((section) => {
                const isLead = section.variant === 'leadership';
                const avatarSize = isLead
                  ? 'w-[84px] h-[84px]'
                  : 'w-[72px] h-[72px]';
                return (
                  <section key={section.id} className="flex flex-col gap-3">
                    <div className="flex items-center justify-between px-1">
                      <h2 className="text-sm font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                        {section.title}
                      </h2>
                      {section.variant === 'recent' && (
                        <button
                          type="button"
                          onClick={() => void handleClearRecent()}
                          className="text-xs font-semibold text-(--mtrl-sys-color-primary) border-0 bg-transparent cursor-pointer hover:underline"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-x-3 gap-y-4">
                      {section.items.map((item) => {
                        const selected =
                          item.key === selectedKey ||
                          (Boolean(item.empId) && item.empId === selectedKey);
                        const photo = item.profile?.photoDataUrl;
                        return (
                          <button
                            key={`${section.id}_${item.key}`}
                            type="button"
                            onClick={() => openKnownEntry(item)}
                            className={`group flex flex-col items-center gap-2 px-2 py-3 rounded-2xl border-0 cursor-pointer transition-colors ${
                              selected
                                ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                                : 'bg-transparent hover:bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface)'
                            }`}
                          >
                            <FacultyAvatar
                              photo={photo}
                              name={item.name}
                              sizeClass={avatarSize}
                              selected={selected}
                            />
                            <span className="text-xs font-medium text-center text-balance leading-snug line-clamp-2 max-w-full">
                              {item.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}
          </div>

          {/* Detail card matching FacultyDetailOverlay */}
          <div className="lg:col-span-5 lg:sticky lg:top-4">
            {loadingProfile ? (
              <div className="rounded-3xl bg-(--mtrl-sys-color-surface-container) p-8 text-center text-sm text-(--mtrl-sys-color-on-surface-variant)">
                Loading faculty profile...
              </div>
            ) : activeEntry ? (
              <div className="rounded-3xl bg-(--mtrl-sys-color-surface-container) p-6 flex flex-col gap-5">
                <div className="flex flex-col items-center text-center gap-3">
                  <FacultyAvatar
                    photo={activeProfile?.photoDataUrl}
                    name={activeName}
                    sizeClass="w-24 h-24"
                    hoverScale={false}
                    textClass="text-2xl"
                  />
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold font-expanded text-(--mtrl-sys-color-on-surface)">
                      {formatFacultyDisplayName(activeName) || activeName}
                    </h2>
                    {activeProfile?.designation && (
                      <p className="text-sm font-medium text-(--mtrl-sys-color-primary) mt-0.5">
                        {activeProfile.designation}
                      </p>
                    )}
                    {activeProfile?.empId &&
                      /^\d+$/.test(activeProfile.empId) && (
                        <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) mt-1">
                          Employee ID {activeProfile.empId}
                        </p>
                      )}
                  </div>

                  {activeEntry.sources.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-1.5">
                      {activeEntry.sources.map((src) => {
                        const target = sourceRouteFor(src);
                        return target ? (
                          <button
                            key={src}
                            type="button"
                            onClick={() => setCurrentView(target)}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold border-0 cursor-pointer bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-primary) hover:bg-(--mtrl-sys-color-primary-container) hover:text-(--mtrl-sys-color-on-primary-container) transition-colors"
                          >
                            {src}
                          </button>
                        ) : (
                          <span
                            key={src}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface-variant)"
                          >
                            {src}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                {activeEntry.courses.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-(--mtrl-sys-color-on-surface-variant) px-1">
                      Courses
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeEntry.courses.map((course) => (
                        <span
                          key={course}
                          className="px-2.5 py-1 rounded-xl text-xs font-medium bg-(--mtrl-sys-color-surface-container-low) text-(--mtrl-sys-color-on-surface)"
                        >
                          {course}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-col gap-[2px]">
                  {[
                    activeProfile?.cabin && {
                      icon: 'meeting_room',
                      label: 'Cabin',
                      value: activeProfile.cabin,
                    },
                    activeProfile?.email && {
                      icon: 'mail',
                      label: 'Email',
                      value: activeProfile.email,
                      href: `mailto:${activeProfile.email}`,
                    },
                    activeEntry.mobile && {
                      icon: 'call',
                      label: 'Mobile',
                      value: activeEntry.mobile,
                      href: `tel:${activeEntry.mobile}`,
                    },
                    activeProfile?.department && {
                      icon: 'work',
                      label: 'Department',
                      value: activeProfile.department,
                    },
                    activeProfile?.school && {
                      icon: 'school',
                      label: 'School',
                      value: activeProfile.school,
                    },
                  ]
                    .filter(Boolean)
                    .map((item: any, idx, arr) => {
                      const shape =
                        arr.length === 1
                          ? 'rounded-2xl'
                          : idx === 0
                            ? 'rounded-t-2xl rounded-b-[4px]'
                            : idx === arr.length - 1
                              ? 'rounded-t-[4px] rounded-b-2xl'
                              : 'rounded-[4px]';
                      return (
                        <div
                          key={item.label}
                          className={`flex items-center gap-3 px-4 py-3 bg-(--mtrl-sys-color-surface-container-low) ${shape}`}
                        >
                          <MtrlIcon
                            name={item.icon}
                            className="text-[20px] text-(--mtrl-sys-color-on-surface-variant) shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface-variant)">
                              {item.label}
                            </p>
                            {item.href ? (
                              <a
                                href={item.href}
                                className="text-sm font-medium text-(--mtrl-sys-color-on-surface) hover:underline break-all"
                              >
                                {item.value}
                              </a>
                            ) : (
                              <p className="text-sm font-medium text-(--mtrl-sys-color-on-surface) break-words">
                                {item.value}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-(--mtrl-sys-color-surface-container) p-8 text-center text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Select a faculty member to view cabin, email, and department.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
