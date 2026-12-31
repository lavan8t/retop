import React, {
  useState,
  useRef,
  useMemo,
  useEffect,
  useCallback,
} from 'react';
import { MtrlIcon, MtrlIconButton } from '../mtrl';
import { QuickLink, MenuCategory } from '../../types/vtop';
import { useDataStore } from '../../store/dataStore';
import { getCategoryIcon } from '../../utils/icons';
import { toTitleCase } from '../../utils/formatting';
import {
  getDestinationView,
  hasRetopPage,
  isViewAvailableOnCampus,
} from '../../utils/routes';
import { currentCampus } from '../../utils/campus';
import { scoreFuzzyCandidate } from '../../utils/fuzzySearch';
import { selectableRowProps } from '../ui/SelectableRow';

/** Dispatched by the global hotkey handler so the search owns its own focus. */
export const OMNIBOX_FOCUS_EVENT = 'retop-omnibox-focus';

interface TopBarSearchProps {
  currentView: string;
  isOmniboxOpen: boolean;
  setIsOmniboxOpen: (val: boolean) => void;
  menuCategories: MenuCategory[];
  pinnedLinks: QuickLink[];
  onNavigate: (
    link: QuickLink,
    forceLegacy?: boolean,
    skipConfirm?: boolean,
  ) => void;
  onTogglePin: (link: QuickLink) => void;
  initialQuery?: string;
  pageTitle?: string;
  onBack?: () => void;
  status?: string;
  onSync?: () => void;
  isSyncing?: boolean;
  lastSyncTime?: number;
}

const renderCategoryTitle = (catTitle: string) => {
  const titleStr = toTitleCase(catTitle);
  if (titleStr.toLowerCase().includes('retop')) {
    const parts = titleStr.split(/retop/i);
    return (
      <span>
        {parts[0]}
        <span
          className="font-logo retop-logo inline-block lowercase text-inherit"
          style={{
            fontFamily: 'var(--font-expanded)',
            fontVariationSettings:
              "'wdth' 125, 'wght' 900, 'ROND' 100, 'slnt' -10",
          }}
        >
          retop
        </span>
        {parts[1] || ''}
      </span>
    );
  }
  return titleStr;
};

/**
 * Shift always hands the link to native VTOP; without it, app.tsx keeps the
 * current UI (or reopens retop when VTOP is visible). Never invert on isModernUI:
 * a link with no retop page must always go to legacy.
 */
const forceLegacyFor = (shiftKey: boolean, link: QuickLink): boolean =>
  shiftKey || !hasRetopPage(link);

export const RETOP_NATIVE_LINKS: QuickLink[] = [
  {
    title: 'Time Table',
    url: 'academics/common/StudentTimeTable',
    category: 'Made for retop',
  },
  {
    title: 'Class Attendance',
    url: 'academics/common/StudentAttendance',
    category: 'Made for retop',
  },
  {
    title: 'Assignments',
    url: 'examinations/StudentDA',
    category: 'Made for retop',
  },
  {
    title: 'Course Page Consolidated',
    url: 'academics/common/StudentCoursePage',
    category: 'Made for retop',
  },
  {
    title: 'Marks View',
    url: 'examinations/StudentMarkView',
    category: 'Made for retop',
  },
  {
    title: 'Grades View',
    url: 'examinations/StudentGradeView',
    category: 'Made for retop',
  },
  {
    title: 'Academic Calendar',
    url: 'academics/common/CalendarPreview',
    category: 'Made for retop',
  },
  {
    title: 'Student Profile',
    url: 'studentsRecord/StudentProfileAllView',
    category: 'Made for retop',
  },
  {
    title: 'Curriculum',
    url: 'academics/common/CurriculumSyllabus',
    category: 'Made for retop',
  },
  {
    title: 'Exam Schedule',
    url: 'examinations/StudExamSchedule',
    category: 'Made for retop',
  },
  {
    title: 'Late Hour Request',
    url: 'hostels/late/hour/student/request/1',
    category: 'Made for retop',
  },
  {
    title: 'Biometric Log',
    url: 'academics/biometriclogdisplay',
    category: 'Made for retop',
  },
  {
    title: 'Leave Request',
    url: 'hostels/student/leave/1',
    category: 'Made for retop',
  },
  {
    title: 'Payment Receipts',
    url: 'finance/getStudentReceipts',
    category: 'Made for retop',
  },
  {
    title: 'Faculty Info',
    url: 'hrms/employeeSearchForStudent',
    category: 'Made for retop',
  },
  {
    title: 'Event Registration',
    url: 'event/swf/loadEventRegistration',
    category: 'Made for retop',
  },
  {
    title: 'Settings',
    url: '#settings',
    category: 'Made for retop',
  },
];

export const ITEM_ALIASES: Record<string, string[]> = {
  'time table': [
    'timetable',
    'time table',
    'schedule',
    'class schedule',
    'slots',
    'weekly timetable',
  ],
  'class attendance': [
    'attendance',
    'class attendance',
    'attendance view',
    'my attendance',
  ],
  assignments: [
    'digital assignments',
    'digital assignment',
    'da',
    'da upload',
    'assignment',
    'assignments',
    'digital assignment upload',
  ],
  'marks view': [
    'marks',
    'marks view',
    'cat marks',
    'assessment marks',
    'test marks',
    'exam marks',
  ],
  'grades view': [
    'grades',
    'grades view',
    'grade history',
    'cgpa',
    'gpa',
    'history',
    'gpa calculator',
    'grade calculator',
  ],
  'academic calendar': [
    'academic calendar',
    'calendar',
    'academics calendar',
    'calendar preview',
  ],
  'leave request': [
    'leave',
    'leave request',
    'hostel leave',
    'outing',
    'leave status',
    'leave history',
  ],
  'payment receipts': [
    'receipt',
    'receipts',
    'payment receipts',
    'fee receipt',
    'finance',
    'invoice',
  ],
  'faculty info': [
    'faculty',
    'faculty info',
    'faculty search',
    'professor',
    'cabin',
    'hrms',
  ],
  'event registration': [
    'events',
    'event registration',
    'swf events',
    'club events',
    'certificate',
  ],
  'student profile': [
    'profile',
    'student profile',
    'digital id',
    'id card',
    'my profile',
  ],
  curriculum: [
    'curriculum',
    'syllabus',
    'curriculum syllabus',
    'course syllabus',
  ],
  'exam schedule': [
    'exam schedule',
    'exams',
    'fat',
    'cat',
    'exam',
    'fat schedule',
    'cat schedule',
    'exam timetable',
  ],
  'course page consolidated': [
    'course page',
    'course page consolidated',
    'consolidated course page',
    'course',
    'courses',
    'course material',
    'materials',
    'class material',
    'subject material',
    'course page (consolidated)',
    'notes',
    'syllabus',
  ],
  'late hour request': [
    'late hour',
    'late hour request',
    'late permission',
    'night permission',
    'hostel late',
  ],
  'biometric log': [
    'biometric',
    'biometric log',
    'biometric attendance',
    'face',
    'entry',
    'exit',
  ],
  settings: ['settings', 'preferences', 'theme', 'appearance'],
};

export const TopBarSearch: React.FC<TopBarSearchProps> = ({
  currentView,
  isOmniboxOpen,
  setIsOmniboxOpen,
  menuCategories,
  pinnedLinks,
  onNavigate,
  onTogglePin,
  initialQuery = '',
  pageTitle = 'Search',
  onBack,
  status,
  onSync,
  isSyncing = false,
  lastSyncTime = 0,
}) => {
  const isOffline =
    typeof window !== 'undefined' &&
    (!!(window as any).__RETOP_OFFLINE__ ||
      window.location.pathname.includes('offline') ||
      window.location.hostname.includes('web.app') ||
      window.location.protocol === 'file:');
  const isHome =
    currentView === 'dashboard' || currentView === 'home' || !currentView;
  const [isLogoHovered, setIsLogoHovered] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [categoryIndex, setCategoryIndex] = useState(0);
  const [openCats, setOpenCats] = useState<Set<string>>(new Set());
  const inputRef = useRef<HTMLInputElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [showLogoMenu, setShowLogoMenu] = useState(false);
  const logoMenuTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeMenu, setActiveMenu] = useState<{
    cat: MenuCategory;
    rect: DOMRect;
  } | null>(null);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
      if (logoMenuTimeout.current) clearTimeout(logoMenuTimeout.current);
    };
  }, []);

  const isChildHoveredRef = useRef(false);

  const handleMenuEnter = () => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current);
      closeTimeoutRef.current = null;
    }
  };

  const handleChildEnter = () => {
    handleMenuEnter();
    isChildHoveredRef.current = true;
  };

  const handleChildLeave = () => {
    isChildHoveredRef.current = false;
    closeTimeoutRef.current = setTimeout(() => {
      if (!isChildHoveredRef.current) {
        setActiveMenu(null);
      }
    }, 300);
  };

  const handleMenuLeave = () => {
    closeTimeoutRef.current = setTimeout(() => {
      if (!isChildHoveredRef.current) {
        setActiveMenu(null);
      }
    }, 450);
  };

  const isExpanded = isOmniboxOpen;
  const isExpandedRef = useRef(isExpanded);
  isExpandedRef.current = isExpanded;
  const focusRetryRef = useRef<{ cancel: () => void } | null>(null);

  /**
   * Focus whichever search input is actually mounted and visible, retrying
   * across frames because opening renders the mobile overlay asynchronously.
   */
  const focusSearchInput = useCallback(() => {
    focusRetryRef.current?.cancel();
    let frame = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    const retry = {
      cancel: () => {
        stopped = true;
        if (frame) cancelAnimationFrame(frame);
        if (timer) clearTimeout(timer);
      },
    };
    focusRetryRef.current = retry;

    const attempt = (n: number) => {
      if (stopped) return;
      if (isExpandedRef.current) {
        const isDesktop =
          typeof window !== 'undefined' &&
          typeof window.matchMedia === 'function' &&
          window.matchMedia('(min-width: 768px)').matches;
        const primary = isDesktop ? inputRef : mobileInputRef;
        const fallback = isDesktop ? mobileInputRef : inputRef;
        const candidates = [primary.current, fallback.current].filter(
          (el): el is HTMLInputElement => !!el && el.isConnected,
        );
        const visible = candidates.find(
          (el) => el.getClientRects?.().length > 0 || el.offsetParent !== null,
        );
        const target = visible ?? candidates[0];
        if (target) {
          target.focus({ preventScroll: true });
          const rootNode = target.getRootNode() as Document | ShadowRoot;
          // Inside a closed ShadowRoot, document.activeElement is #retop-host.
          if (rootNode.activeElement === target) {
            focusRetryRef.current = null;
            return;
          }
        }
      }
      if (n >= 6) {
        focusRetryRef.current = null;
        return;
      }
      if (n % 2 === 0 && typeof requestAnimationFrame === 'function') {
        frame = requestAnimationFrame(() => attempt(n + 1));
      } else {
        timer = setTimeout(() => attempt(n + 1), 20);
      }
    };
    attempt(0);
  }, []);

  useEffect(() => {
    const handleFocus = () => focusSearchInput();
    window.addEventListener(OMNIBOX_FOCUS_EVENT, handleFocus);
    return () => {
      window.removeEventListener(OMNIBOX_FOCUS_EVENT, handleFocus);
      focusRetryRef.current?.cancel();
      focusRetryRef.current = null;
    };
  }, [focusSearchInput]);

  useEffect(() => {
    if (isExpanded) {
      focusSearchInput();
    } else {
      focusRetryRef.current?.cancel();
      focusRetryRef.current = null;
      setQuery('');
      setActiveMenu(null);
      setSelectedIndex(0);
      setCategoryIndex(0);
      setOpenCats(new Set());
    }
  }, [isExpanded, focusSearchInput]);

  // STRICT HIERARCHY RULE ENFORCEMENT:
  // 1 = Search Bar (isExpanded)
  // 2 = Categories Menu (isExpanded && !query)
  // 3 = Right List of Pages Submenu (activeMenu)
  // Rule 1: If 1 is closed, 2 & 3 can NEVER be open.
  // Rule 2: If 2 is closed (!isExpanded || query), 3 can NEVER be open (3 is NEVER a zombie).
  useEffect(() => {
    if (!isExpanded || query.trim() !== '') {
      if (activeMenu !== null) {
        setActiveMenu(null);
      }
    }
  }, [isExpanded, query, activeMenu]);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setIsOmniboxOpen(true);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (query) {
      setActiveMenu(null);
    }
  }, [query]);

  useEffect(() => {
    const handleOmniboxType = (e: any) => {
      setQuery((q) => (q + (e.detail || '')).replace(/[^a-zA-Z\s]/g, ''));
      setSelectedIndex(0);
      if (inputRef.current) inputRef.current.focus();
    };
    window.addEventListener('vtop-omnibox-type', handleOmniboxType);
    return () =>
      window.removeEventListener('vtop-omnibox-type', handleOmniboxType);
  }, []);

  const allCategories = useMemo(() => {
    const madeForRetopCat: MenuCategory = {
      id: 'made-for-retop',
      title: 'Made for retop',
      links: RETOP_NATIVE_LINKS,
    };

    if (isOffline) {
      return [madeForRetopCat];
    }

    const otherCats = menuCategories
      .filter((c) => c.title !== 'Made for retop')
      .filter((c) => c.links && c.links.length > 0);

    return [madeForRetopCat, ...otherCats];
  }, [menuCategories, isOffline]);

  const indexedLinks = useMemo(() => {
    const campus = currentCampus();
    const seen = new Set<string>();
    const result: {
      link: QuickLink;
      titleLower: string;
      aliases: string[];
      secondary: string[];
      isRetop: boolean;
    }[] = [];

    for (const cat of allCategories) {
      for (const link of cat.links) {
        if (!isViewAvailableOnCampus(getDestinationView(link), campus)) {
          continue;
        }
        const titleLower = link.title.toLowerCase().trim();
        const key = `${titleLower}:${link.url.toLowerCase().trim()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({
          link,
          titleLower,
          aliases: ITEM_ALIASES[titleLower] || [],
          secondary: [link.category || '', link.url],
          isRetop: hasRetopPage(link),
        });
      }
    }
    return result;
  }, [allCategories]);

  const flattenedLinks = useMemo(() => {
    const lowerQ = query.toLowerCase().trim();

    if (!lowerQ) {
      const retopLinks: QuickLink[] = [];
      const otherLinks: QuickLink[] = [];
      for (const entry of indexedLinks) {
        if (entry.isRetop) retopLinks.push(entry.link);
        else otherLinks.push(entry.link);
      }
      return [...retopLinks, ...otherLinks];
    }

    const scored: { link: QuickLink; score: number }[] = [];
    for (const entry of indexedLinks) {
      let score = scoreFuzzyCandidate(
        query,
        entry.link.title,
        entry.aliases,
        entry.secondary,
      );
      if (score > 0) {
        if (entry.isRetop) score += 10;
        scored.push({ link: entry.link, score });
      }
    }

    return scored
      .sort(
        (a, b) =>
          b.score - a.score || a.link.title.length - b.link.title.length,
      )
      .map((s) => s.link)
      .slice(0, 15);
  }, [query, indexedLinks]);

  const searchRetopLinks = useMemo(() => {
    const seen = new Set<string>();
    return flattenedLinks.filter((link) => {
      if (!hasRetopPage(link)) return false;
      const view = getDestinationView(link);
      if (seen.has(view)) return false;
      seen.add(view);
      return true;
    });
  }, [flattenedLinks]);
  const searchVtopGroups = useMemo(() => {
    const retopViews = new Set(searchRetopLinks.map(getDestinationView));
    const groups = new Map<string, QuickLink[]>();
    flattenedLinks
      .filter((link) => !hasRetopPage(link))
      .filter((link) => !retopViews.has(getDestinationView(link)))
      .forEach((link) => {
        const key = link.category || 'Other';
        const existing = groups.get(key) || [];
        if (!existing.some((item) => item.title === link.title)) {
          groups.set(key, [...existing, link]);
        }
      });
    return Array.from(groups.entries());
  }, [flattenedLinks, searchRetopLinks]);

  // Single ordered list so arrow keys / Enter match what is rendered.
  const searchResults = useMemo(
    () => [
      ...searchRetopLinks,
      ...searchVtopGroups.flatMap(([, links]) => links),
    ],
    [searchRetopLinks, searchVtopGroups],
  );

  useEffect(() => {
    if (!isExpanded) return;
    dropdownRef.current
      ?.querySelector<HTMLElement>(`[data-search-index="${selectedIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, isExpanded, searchResults]);

  useEffect(() => {
    if (!isExpanded) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (searchResults.length === 0) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          setIsOmniboxOpen(false);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex((prev) => (prev + 1) % searchResults.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex(
          (prev) => (prev - 1 + searchResults.length) % searchResults.length,
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        const selLink = searchResults[selectedIndex] ?? searchResults[0];
        if (!selLink) return;
        const isVtopOnly = !hasRetopPage(selLink);
        onNavigate(selLink, e.shiftKey || isVtopOnly, e.shiftKey || isVtopOnly);
        setIsOmniboxOpen(false);
        setQuery('');
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setIsOmniboxOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    query,
    flattenedLinks,
    searchResults,
    selectedIndex,
    categoryIndex,
    allCategories,
    isExpanded,
    onNavigate,
    setIsOmniboxOpen,
    activeMenu,
  ]);

  // Auto-scroll active item into view
  useEffect(() => {
    if (!isExpanded) return;
    if (query.trim()) {
      const el = document.getElementById(`search-result-item-${selectedIndex}`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else if (activeMenu) {
      const el = document.getElementById(`home-popup-item-${selectedIndex}`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    } else {
      const el = document.getElementById(`topbar-cat-item-${categoryIndex}`);
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [isExpanded, query, activeMenu, selectedIndex, categoryIndex]);

  const isSearchActive = isExpanded;

  const wrapperRef = useRef<HTMLDivElement>(null);
  const [isMobileSearchClosing, setIsMobileSearchClosing] = useState(false);

  const closeMobileSearch = () => {
    setIsMobileSearchClosing(true);
    setTimeout(() => {
      setIsOmniboxOpen(false);
      setIsMobileSearchClosing(false);
      setQuery('');
    }, 150);
  };

  // Click-outside is owned by the backdrop scrim inside app.tsx; attaching a
  // document mousedown listener breaks inside a closed ShadowRoot because
  // composedPath() hides wrapperRef and immediately closes the panel on click.

  return (
    <div
      ref={wrapperRef}
      inert={!isOmniboxOpen}
      onMouseDown={(e) => {
        if (!isOmniboxOpen) return;
        const target = e.target as HTMLElement | null;
        if (target && target.tagName !== 'INPUT') {
          // Keep the search input focused while clicking rows, headers, or whitespace.
          e.preventDefault();
          focusSearchInput();
        }
      }}
      className="relative flex h-full flex-col z-50"
    >
      {/* Desktop header matching AppNavRail top row with close action */}
      <div className="hidden md:flex items-center justify-between px-3 pt-2.5 pb-1 shrink-0 min-h-10">
        <span className="flex items-end leading-none pl-1 select-none">
          <span className="font-expanded font-black italic lowercase text-xl text-(--mtrl-sys-color-on-surface)">
            re
          </span>
          <span className="mb-0.5 -ml-0.5 h-2 w-2 rounded-full bg-(--mtrl-sys-color-primary)" />
        </span>
        <MtrlIconButton
          icon="close"
          size="s"
          variant="standard"
          ariaLabel="Close search"
          title="Close search"
          onClick={() => setIsOmniboxOpen(false)}
        />
      </div>

      {/* Material 3 outlined search text field */}
      <div className="px-3 pt-2 pb-1">
        <div className="retop-search-box relative flex items-center w-full rounded-2xl border border-(--mtrl-sys-color-outline) bg-(--mtrl-sys-color-surface-container-low) focus-within:border-(--mtrl-sys-color-primary) focus-within:ring-1 focus-within:ring-(--mtrl-sys-color-primary) px-3 h-11 transition-colors">
          <input
            ref={inputRef}
            type="text"
            value={query}
            placeholder="Search"
            className="w-full min-w-0 bg-transparent text-sm text-(--mtrl-sys-color-on-surface) placeholder:text-(--mtrl-sys-color-on-surface-variant) outline-none"
            onChange={(e) => {
              const sanitized = e.target.value.replace(/[^a-zA-Z0-9\s]/g, '');
              if (sanitized.toLowerCase() === 'demo') {
                useDataStore.getState().enableDemoMode();
                setQuery('');
                setIsOmniboxOpen(false);
                return;
              }
              setQuery(sanitized);
              setSelectedIndex(0);
              if (!isExpanded) setIsOmniboxOpen(true);
            }}
            onFocus={() => setIsOmniboxOpen(true)}
            onBlur={() => {
              if (!isExpandedRef.current) return;
              // Never steal focus from modal/alert dialogs opened while search is open.
              requestAnimationFrame(() => {
                if (!isExpandedRef.current) return;
                const rootNode = inputRef.current?.getRootNode?.();
                const container =
                  rootNode instanceof ShadowRoot ? rootNode : document;
                if (
                  container.querySelector?.(
                    '[role="dialog"], [role="alertdialog"], .mtrl-dialog--open',
                  )
                ) {
                  return;
                }
                focusSearchInput();
              });
            }}
          />
          {query.trim() && (
            <MtrlIconButton
              icon="close"
              size="xs"
              variant="standard"
              ariaLabel="Clear search"
              onClick={() => {
                setQuery('');
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
            />
          )}
        </div>
      </div>

      {/* Mobile Full-Screen Overlay (< md): 150ms slide up/down animation */}
      {isSearchActive && (
        <div
          className={`fixed inset-0 z-999999 bg-(--bg-main) flex flex-col p-0 md:hidden overflow-hidden w-screen h-screen ${
            isMobileSearchClosing ? 'animate-sheet-down' : 'animate-sheet-up'
          }`}
        >
          {/* Mobile Overlay Header: matches compact main topbar dimensions (h-14 px-2.5) */}
          <div className="h-14 px-2.5 sm:px-4 flex items-center gap-2 border-b border-(--border-dim) shrink-0 bg-(--bg-main)">
            <button
              onClick={closeMobileSearch}
              className="relative flex items-center justify-center shrink-0 cursor-pointer hover:opacity-75 transition-opacity focus:outline-none pr-1"
              aria-label="Close search"
            >
              <div className="flex items-end pb-1 pr-1 pl-1">
                <span className="font-expanded font-medium text-2xl italic lowercase leading-none text-(--text-main) hover:text-(--accent-hover) transition-colors">
                  re
                </span>
                <div className="relative ml-[-1px] mb-0.5 flex items-center justify-center transition-all duration-300 origin-bottom-left w-2.5 h-2.5 bg-(--accent-base) rounded-full">
                  <MtrlIcon
                    name="search"
                    className="text-[10px] text-(--mtrl-sys-color-on-primary) transition-opacity absolute opacity-100"
                  />
                </div>
              </div>
            </button>
            <div className="flex-1 relative flex items-center bg-(--mtrl-sys-color-surface-container-high) rounded-full px-5 py-3 border-2 border-(--mtrl-sys-color-outline-variant)/50 focus-within:border-(--accent-base)">
              <input
                ref={mobileInputRef}
                type="text"
                placeholder={toTitleCase(pageTitle)}
                value={query}
                onChange={(e) => {
                  const sanitized = e.target.value.replace(/[^a-zA-Z\s]/g, '');
                  if (sanitized.toLowerCase() === 'demo') {
                    useDataStore.getState().enableDemoMode();
                    setQuery('');
                    setIsOmniboxOpen(false);
                    return;
                  }
                  setQuery(sanitized);
                  setSelectedIndex(0);
                }}
                className="w-full bg-transparent text-base font-medium text-(--text-main) focus:outline-none placeholder:text-(--text-muted)"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="p-1 rounded-full hover:bg-(--bg-highlight) text-(--text-muted) hover:text-(--text-main) shrink-0 cursor-pointer"
                >
                  <MtrlIcon name="close" className="text-[20px]" />
                </button>
              )}
            </div>
          </div>

          {/* Mobile Overlay Content */}
          <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-4 py-3 search-scrollbar">
            {!query.trim() ? (
              <>
                {/* Starred Items / Quick Links */}
                {pinnedLinks.length > 0 && (
                  <div className="grid grid-cols-2 gap-1 mb-1">
                    {pinnedLinks.map((link, idx) => (
                      <div
                        key={idx}
                        {...selectableRowProps({
                          onActivate: (e) => {
                            onNavigate(
                              link,
                              forceLegacyFor(e?.shiftKey ?? false, link),
                            );
                            setIsOmniboxOpen(false);
                            setQuery('');
                          },
                          label: `Open ${toTitleCase(link.title)}`,
                          className:
                            'flex items-center justify-between px-4 py-3 rounded-full bg-(--bg-surface) border border-(--border-dim)/40 active:scale-[0.98] transition-all text-left',
                        })}
                        role="button"
                        onClick={(e) => {
                          onNavigate(link, forceLegacyFor(e.shiftKey, link));
                          setIsOmniboxOpen(false);
                          setQuery('');
                        }}
                      >
                        <span className="text-xs font-medium text-(--text-main) truncate pr-1">
                          {toTitleCase(link.title)}
                        </span>
                        <button
                          type="button"
                          aria-label={`Unpin ${toTitleCase(link.title)}`}
                          aria-pressed={true}
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(link);
                          }}
                          className="min-w-12 min-h-12 flex items-center justify-center text-(--accent-base) hover:text-(--text-muted) shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-(--accent-base) rounded-full"
                        >
                          <MtrlIcon
                            name="star"
                            filled
                            className="text-[16px]"
                          />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Categories & Links (No section titles, no category bg cards, gap-1, fully rounded items with increased py) */}
                <div className="flex flex-col gap-1">
                  {allCategories.map((cat, catIdx) => {
                    const CatIcon = getCategoryIcon(cat.title);
                    return (
                      <div key={catIdx} className="flex flex-col gap-1 py-1">
                        <div className="flex items-center gap-1.5 px-2 py-0.5 opacity-70">
                          <CatIcon className="w-3.5 h-3.5 text-(--accent-base)" />
                          <span className="font-expanded font-medium text-[11px] text-(--text-muted)">
                            {renderCategoryTitle(cat.title)}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                          {cat.links.map((link, lIdx) => {
                            const linkDest = getDestinationView(link);
                            const isPinned = pinnedLinks.some(
                              (p) =>
                                p.url === link.url ||
                                (linkDest !== 'content' &&
                                  getDestinationView(p) === linkDest),
                            );
                            return (
                              <div
                                key={lIdx}
                                className="flex items-center justify-between px-4 py-3 rounded-full bg-(--bg-surface) hover:bg-(--bg-highlight) active:bg-(--bg-highlight) border border-(--border-dim)/30 transition-colors group/mitem"
                              >
                                <button
                                  onClick={(e) => {
                                    onNavigate(
                                      link,
                                      forceLegacyFor(e.shiftKey, link),
                                    );
                                    setIsOmniboxOpen(false);
                                    setQuery('');
                                  }}
                                  className="flex items-center gap-2 flex-1 min-w-0 text-left text-xs font-medium text-(--text-main) cursor-pointer border-0 bg-transparent"
                                >
                                  <span className="truncate flex-1 pr-1">
                                    {toTitleCase(link.title)}
                                  </span>
                                  {hasRetopPage(link) && (
                                    <span
                                      className="re-badge inline-block text-[9px] font-medium px-1 py-0.5 rounded leading-none shrink-0 bg-transparent text-(--accent-base)"
                                      style={{
                                        fontFamily: 'var(--font-expanded)',
                                        fontVariationSettings:
                                          "'wdth' 151, 'wght' 700, 'ROND' 100, 'slnt' -10",
                                      }}
                                    >
                                      re.
                                    </span>
                                  )}
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onTogglePin(link);
                                  }}
                                  className="min-w-12 min-h-12 flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-(--accent-base) text-(--text-muted) hover:text-(--accent-base) shrink-0 cursor-pointer"
                                  title={
                                    isPinned ? 'Unpin from Dock' : 'Pin to Dock'
                                  }
                                  aria-label={
                                    isPinned ? 'Unpin from Dock' : 'Pin to Dock'
                                  }
                                  aria-pressed={isPinned}
                                >
                                  <MtrlIcon
                                    name="star"
                                    filled={isPinned}
                                    className={`text-[16px] transition-all ${
                                      isPinned
                                        ? 'text-(--mtrl-sys-color-primary)'
                                        : 'opacity-50 hover:opacity-100'
                                    }`}
                                  />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : (
              /* Mobile Search Results */
              <div className="flex flex-col gap-1">
                {flattenedLinks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center p-8 text-(--text-dim) space-y-2">
                    <MtrlIcon
                      name="error"
                      className="text-[40px] opacity-50 text-(--mtrl-sys-color-primary)"
                    />
                    <span className="font-expanded text-sm font-medium text-(--text-muted)">
                      No Matches
                    </span>
                  </div>
                ) : (
                  flattenedLinks.map((link, i) => {
                    const linkDest = getDestinationView(link);
                    const isPinned = pinnedLinks.some(
                      (p) =>
                        p.url === link.url ||
                        (linkDest !== 'content' &&
                          getDestinationView(p) === linkDest),
                    );
                    return (
                      <div
                        key={i}
                        {...selectableRowProps({
                          onActivate: (e) => {
                            onNavigate(
                              link,
                              forceLegacyFor(e?.shiftKey ?? false, link),
                            );
                            setIsOmniboxOpen(false);
                            setQuery('');
                          },
                          label: `Open ${toTitleCase(link.title)}`,
                          className:
                            'flex items-center justify-between px-4 py-3.5 rounded-full bg-(--bg-surface) border border-(--border-dim)/40 active:scale-[0.99] transition-all',
                        })}
                        role="button"
                        onClick={(e) => {
                          onNavigate(link, forceLegacyFor(e.shiftKey, link));
                          setIsOmniboxOpen(false);
                          setQuery('');
                        }}
                      >
                        <div className="flex items-center gap-2 flex-1 min-w-0 pr-2">
                          <span className="text-xs font-medium text-(--text-main) truncate">
                            {toTitleCase(link.title)}
                          </span>
                          {hasRetopPage(link) && (
                            <span
                              className="re-badge inline-block text-[9px] font-medium px-1 py-0.5 rounded leading-none shrink-0 bg-transparent text-(--accent-base)"
                              style={{
                                fontFamily: 'var(--font-expanded)',
                                fontVariationSettings:
                                  "'wdth' 151, 'wght' 700, 'ROND' 100, 'slnt' -10",
                              }}
                            >
                              re.
                            </span>
                          )}
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onTogglePin(link);
                          }}
                          className="min-w-12 min-h-12 flex items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-(--accent-base) text-(--text-muted) hover:text-(--accent-base) shrink-0 cursor-pointer"
                          title={isPinned ? 'Unpin from Dock' : 'Pin to Dock'}
                          aria-label={
                            isPinned ? 'Unpin from Dock' : 'Pin to Dock'
                          }
                          aria-pressed={isPinned}
                        >
                          <MtrlIcon
                            name="star"
                            filled={isPinned}
                            className={`text-[16px] transition-all ${
                              isPinned
                                ? 'text-(--mtrl-sys-color-primary)'
                                : 'opacity-50 hover:opacity-100'
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Desktop Search Dropdown (md:flex) */}
      {isSearchActive && (
        <div
          ref={dropdownRef}
          key="search-dropdown"
          className="hidden md:flex relative mt-1 min-h-0 w-full flex-1 flex-col overflow-hidden bg-transparent px-1.5 pb-2"
        >
          <div
            className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto search-scrollbar px-1.5 py-1.5"
            style={{
              maskImage:
                'linear-gradient(to bottom, transparent 0%, black 14px, black calc(100% - 14px), transparent 100%)',
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0%, black 14px, black calc(100% - 14px), transparent 100%)',
            }}
          >
            {flattenedLinks.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-6 text-(--text-dim)">
                <MtrlIcon
                  name="error"
                  className="text-[32px] mb-2 opacity-50"
                />
                <span className="font-expanded text-sm font-medium text-(--text-muted)">
                  No Matches
                </span>
              </div>
            ) : (
              <>
                {searchRetopLinks.length > 0 && (
                  <div className="flex flex-col gap-0.5">
                    {searchRetopLinks.map((link) => {
                      const CatIcon = getCategoryIcon(link.title, link.url);
                      const idx = searchResults.indexOf(link);
                      const active = idx === selectedIndex;
                      return (
                        <button
                          key={`retop-${link.url}`}
                          data-search-index={idx}
                          type="button"
                          onClick={(e) => {
                            onNavigate(link, forceLegacyFor(e.shiftKey, link));
                            setIsOmniboxOpen(false);
                            setQuery('');
                          }}
                          className={`flex items-center gap-2.5 rounded-2xl px-3 py-2.5 text-left transition-colors cursor-pointer border-0 ${
                            active
                              ? 'bg-(--mtrl-sys-color-primary) text-(--mtrl-sys-color-on-primary)'
                              : 'bg-transparent text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest)'
                          }`}
                        >
                          <CatIcon
                            className={`w-4 h-4 shrink-0 ${active ? 'text-(--mtrl-sys-color-on-primary)' : 'text-(--mtrl-sys-color-primary)'}`}
                          />
                          <span className="truncate text-xs font-medium">
                            {toTitleCase(link.title)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {searchVtopGroups.map(([category, links]) => {
                  const open = query.trim() !== '' || openCats.has(category);
                  const CatIcon = getCategoryIcon(category);
                  return (
                    <div
                      key={category}
                      className="flex flex-col gap-0.5 mt-[2px]"
                    >
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() =>
                          setOpenCats((prev) => {
                            const next = new Set(prev);
                            if (next.has(category)) next.delete(category);
                            else next.add(category);
                            return next;
                          })
                        }
                        className="flex w-full items-center justify-between px-3 py-2.5 rounded-xl text-left transition-colors hover:bg-(--mtrl-sys-color-surface-container-highest) hover:text-(--mtrl-sys-color-primary) cursor-pointer border-0 bg-transparent"
                      >
                        <span className="text-xs font-medium text-(--mtrl-sys-color-on-surface)">
                          {renderCategoryTitle(category)}
                        </span>
                        <MtrlIcon
                          name="chevron_right"
                          className={`text-[16px] text-(--mtrl-sys-color-on-surface-variant) transition-transform ${open ? 'rotate-90' : ''}`}
                        />
                      </button>
                      {open &&
                        links.map((link) => {
                          const idx = searchResults.indexOf(link);
                          const active = idx === selectedIndex;
                          const ItemIcon = getCategoryIcon(
                            link.title,
                            link.url,
                          );
                          return (
                            <button
                              key={`vtop-${link.url}`}
                              data-search-index={idx}
                              type="button"
                              onClick={() => {
                                onNavigate(link, true, true);
                                setIsOmniboxOpen(false);
                                setQuery('');
                              }}
                              className={`flex items-center gap-2.5 rounded-2xl px-3 py-2.5 pl-5 text-left transition-colors cursor-pointer border-0 ${
                                active
                                  ? 'bg-(--mtrl-sys-color-primary) text-(--mtrl-sys-color-on-primary)'
                                  : 'bg-transparent text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest)'
                              }`}
                            >
                              <ItemIcon
                                className={`w-4 h-4 shrink-0 ${active ? 'text-(--mtrl-sys-color-on-primary)' : 'text-(--mtrl-sys-color-on-surface-variant)'}`}
                              />
                              <span className="truncate text-xs font-medium">
                                {toTitleCase(link.title)}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  );
                })}
              </>
            )}
          </div>
          <div className="w-full shrink-0 px-2.5 py-2 text-center text-[13px] leading-snug font-medium text-(--mtrl-sys-color-on-surface-variant) bg-transparent border-t border-(--mtrl-sys-color-outline-variant)/25">
            {isOffline ? (
              <span>
                <span className="font-mono font-medium text-(--mtrl-sys-color-primary)">
                  Enter
                </span>{' '}
                open · <span className="font-mono font-medium">Esc</span> close
              </span>
            ) : (
              <div className="flex flex-col gap-0.5">
                <span>
                  <span className="font-mono font-medium text-(--mtrl-sys-color-primary)">
                    Enter
                  </span>{' '}
                  for{' '}
                  {hasRetopPage(searchResults[selectedIndex] ?? {}) ? (
                    'retop'
                  ) : (
                    <span className="font-vtop font-medium">VTOP</span>
                  )}
                </span>
                <span className="text-[11px] opacity-80">
                  <span className="font-mono font-medium">Shift+Enter</span> for{' '}
                  <span className="font-vtop font-medium">VTOP</span>
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
