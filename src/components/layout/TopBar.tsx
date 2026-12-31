import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { QuickLink, ViewType } from '../../types/vtop';
import { MtrlIcon, MtrlIconButton } from '../mtrl';
import { getPageTitle, PAGE_SEARCH_CONFIG } from './appShell';
import { useAppStore } from '../../store/appStore';
import { useDataStore } from '../../store/dataStore';
import { ClassGroupDropdown, SemesterDropdown } from '../ui/Dropdown';
import { isTypingEvent } from '../../utils/keyboard';
import { formatSyncAge } from '../../utils/formatting';
import { currentCampus } from '../../utils/campus';

interface TopBarProps {
  currentView: string;
  contentTitle: string;
  handleLinkClick: (link: QuickLink) => void;
  setCurrentView: (view: any) => void;
  pinnedLinks: QuickLink[];
  onProfileClick?: () => void;
  showProfileMenu?: boolean;
  onSync?: () => void;
  onSearch?: () => void;
  network?: any;
  onTimetableSemChange?: (semId: string) => void;
}

/** Narrow selector hook: subscribes only to the active view's semester state. */
const useViewSemesterControl = (
  view: string,
  network: any,
  onTimetableSemChange?: (semId: string) => void,
): {
  semesters: any;
  selectedId: string;
  onChange: (id: string) => void;
} | null => {
  const appSel = useAppStore(
    useShallow((s) => {
      if (view === 'marks') {
        return {
          semesters: s.marksSemesters,
          selectedId: s.marksSelectedSem,
          onChange: s.setMarksSelectedSem,
        };
      }
      if (view === 'grades') {
        return {
          semesters: s.gradesSemesters,
          selectedId: s.gradesSelectedSem,
          onChange: s.setGradesSelectedSem,
        };
      }
      return {
        semesters: null,
        selectedId: '',
        onChange: s.setCpSelectedCourseId,
      };
    }),
  );

  const dataSel = useDataStore(
    useShallow((s) => {
      switch (view) {
        case 'timetable':
          return {
            semesters: s.ttSemesters,
            selectedId: s.ttSelectedSem,
            onChange: s.setTtSelectedSem,
          };
        case 'calendar':
          return {
            semesters: s.calSemesters,
            selectedId: s.calSelectedSem,
            onChange: s.setCalSelectedSem,
          };
        case 'coursePage':
          return {
            semesters: s.cpSemesters,
            selectedId: s.cpSelectedSem,
            onChange: s.setCpSelectedSem,
          };
        case 'digitalAssignments':
          return {
            semesters: s.daSemesters,
            selectedId: s.daSelectedSem,
            onChange: s.setDaSelectedSem,
          };
        case 'examSchedule':
          return {
            semesters: s.examSemesters,
            selectedId: s.examSelectedSem,
            onChange: s.setExamSelectedSem,
          };
        case 'attendance':
          return {
            semesters: s.ttSemesters,
            selectedId: s.attSelectedSem,
            onChange: s.setAttSelectedSem,
          };
        default:
          return { semesters: null, selectedId: '', onChange: null };
      }
    }),
  );

  switch (view) {
    case 'timetable':
      return {
        semesters: dataSel.semesters,
        selectedId: dataSel.selectedId,
        onChange: (id) =>
          onTimetableSemChange
            ? onTimetableSemChange(id)
            : dataSel.onChange?.(id),
      };
    case 'calendar':
    case 'attendance':
      return {
        semesters: dataSel.semesters,
        selectedId: dataSel.selectedId,
        onChange: (id) => dataSel.onChange?.(id),
      };
    case 'marks':
    case 'grades':
      return appSel;
    case 'coursePage':
      return {
        semesters: dataSel.semesters,
        selectedId: dataSel.selectedId,
        onChange: (id) => {
          dataSel.onChange?.(id);
          appSel.onChange('');
        },
      };
    case 'digitalAssignments':
      return {
        semesters: dataSel.semesters,
        selectedId: dataSel.selectedId,
        onChange: (id) => {
          dataSel.onChange?.(id);
          if (network) useDataStore.getState().fetchDACourses(network, id);
        },
      };
    case 'examSchedule':
      return {
        semesters: dataSel.semesters,
        selectedId: dataSel.selectedId,
        onChange: (id) => {
          dataSel.onChange?.(id);
          if (network) useDataStore.getState().fetchExamSchedule(network, id);
        },
      };
    default:
      return null;
  }
};

/**
 * Compact context bar using vanilla `material` icon button, tooltip, and
 * semester selector positioned directly left of the profile button.
 */
export const TopBar: React.FC<TopBarProps> = ({
  currentView,
  contentTitle,
  handleLinkClick,
  setCurrentView,
  pinnedLinks,
  onProfileClick,
  showProfileMenu,
  onSync,
  onSearch,
  network,
  onTimetableSemChange,
}) => {
  const { isBusy, isSyncing, syncTime, profileImg, userName, userRegNo } =
    useDataStore(
      useShallow((s) => ({
        isBusy: s.status === 'Syncing...' || s.isSyncing,
        isSyncing: s.isSyncing,
        syncTime: s.pageSyncTimes[currentView],
        profileImg: s.user?.profileImgBase64,
        userName: s.user?.name || '',
        userRegNo: s.user?.regNo || '',
      })),
    );
  const { calClassGroups, calSelectedGroup, setCalSelectedGroup } =
    useDataStore(
      useShallow((s) =>
        currentView === 'calendar'
          ? {
              calClassGroups: s.calClassGroups,
              calSelectedGroup: s.calSelectedGroup,
              setCalSelectedGroup: s.setCalSelectedGroup,
            }
          : {
              calClassGroups: null,
              calSelectedGroup: '',
              setCalSelectedGroup: s.setCalSelectedGroup,
            },
      ),
    );
  const semesterControl = useViewSemesterControl(
    currentView,
    network,
    onTimetableSemChange,
  );
  const [syncLabel, setSyncLabel] = React.useState(() =>
    formatSyncAge(syncTime),
  );

  React.useEffect(() => {
    setSyncLabel(formatSyncAge(syncTime));
  }, [currentView, syncTime]);

  const profileInitials =
    (userName || userRegNo)
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || '?';

  // Hotkey 0 is Home, 1-9 are pinned pages; never intercept typing.
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingEvent(e)) return;
      if (e.key === '0') {
        e.preventDefault();
        setCurrentView('dashboard');
        return;
      }
      const num = parseInt(e.key);
      if (!isNaN(num) && num > 0 && num <= Math.min(pinnedLinks.length, 9)) {
        e.preventDefault();
        handleLinkClick(pinnedLinks[num - 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentView, pinnedLinks, handleLinkClick, setCurrentView]);

  const pageSearchCfg = PAGE_SEARCH_CONFIG[currentView];
  const searchView = currentView as ViewType;
  const searchState = useAppStore(
    useShallow((s) => ({
      value:
        currentView === 'coursePage'
          ? s.cpSearchTerm
          : currentView === 'marks'
            ? s.marksSearchQuery
            : s.pageSearchQueries[searchView] || '',
      setCp: s.setCpSearchTerm,
      setMarks: s.setMarksSearchQuery,
      setPage: s.setPageSearchQuery,
      submitPage: s.submitPageSearch,
    })),
  );
  const searchValue = searchState.value;
  const setSearchValue = (val: string) => {
    if (currentView === 'coursePage') searchState.setCp(val);
    else if (currentView === 'marks') searchState.setMarks(val);
    else searchState.setPage(searchView, val);
  };
  const submitSearch = () => searchState.submitPage(searchView);

  const hasSemesters =
    semesterControl &&
    Array.isArray(semesterControl.semesters) &&
    semesterControl.semesters.length > 0;
  const showCalendarGroup =
    currentView === 'calendar' &&
    Array.isArray(calClassGroups) &&
    calClassGroups.length > 0;

  return (
    <header
      aria-busy={isBusy}
      className="shrink-0 h-14 bg-(--mtrl-sys-color-surface) border-b border-(--mtrl-sys-color-outline-variant) px-3 sm:px-4 flex items-center justify-between gap-2 sm:gap-3 pointer-events-auto"
    >
      <h1 className="text-sm sm:text-base font-expanded font-bold text-(--mtrl-sys-color-on-surface) truncate min-w-0">
        {getPageTitle(currentView, contentTitle) || 'retop'}
      </h1>

      <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
        {pageSearchCfg && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (pageSearchCfg.submitOnly) submitSearch();
            }}
            className="hidden sm:flex items-center gap-2 h-9 w-[190px] md:w-[240px] lg:w-[280px] px-3 rounded-full bg-(--mtrl-sys-color-surface-container-high) focus-within:ring-2 focus-within:ring-(--mtrl-sys-color-primary)/40 transition-shadow"
          >
            <MtrlIcon
              name="search"
              className="text-[18px] text-(--mtrl-sys-color-on-surface-variant) shrink-0"
            />
            <input
              type="text"
              aria-label={pageSearchCfg.placeholder}
              value={searchValue}
              onChange={(e) => setSearchValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && searchValue) {
                  e.preventDefault();
                  setSearchValue('');
                }
              }}
              placeholder={pageSearchCfg.placeholder}
              className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-(--mtrl-sys-color-on-surface) placeholder:text-(--mtrl-sys-color-on-surface-variant) outline-none"
            />
            {searchValue && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchValue('')}
                className="flex items-center justify-center rounded-full border-0 bg-transparent text-(--mtrl-sys-color-on-surface-variant) hover:text-(--mtrl-sys-color-on-surface) cursor-pointer p-0.5 shrink-0"
              >
                <MtrlIcon name="close" className="text-[16px]" />
              </button>
            )}
          </form>
        )}
        {onSearch && (
          <div className="md:hidden inline-flex items-center">
            <MtrlIconButton
              id="topbar-search"
              icon="search"
              variant="standard"
              size="s"
              ariaLabel="Search"
              onClick={onSearch}
            />
          </div>
        )}
        <MtrlIconButton
          id="topbar-reload"
          icon="refresh"
          variant="standard"
          size="s"
          ariaLabel="Reload current page"
          disabled={isSyncing}
          tooltip={syncLabel}
          onClick={() => onSync?.()}
          onMouseEnter={() =>
            setSyncLabel(
              formatSyncAge(useDataStore.getState().pageSyncTimes[currentView]),
            )
          }
        />

        {showCalendarGroup && calClassGroups && (
          <div className="topbar-semester w-[150px] sm:w-[190px] lg:w-[220px] shrink-0">
            <ClassGroupDropdown
              groups={calClassGroups}
              selectedId={calSelectedGroup}
              onChange={setCalSelectedGroup}
            />
          </div>
        )}

        {hasSemesters && semesterControl && (
          <div className="topbar-semester w-[132px] sm:w-[160px] shrink-0">
            <SemesterDropdown
              semesters={semesterControl.semesters}
              selectedId={semesterControl.selectedId}
              onChange={semesterControl.onChange}
            />
          </div>
        )}

        <button
          id="topbar-profile-btn"
          type="button"
          aria-label="Toggle profile menu"
          aria-expanded={showProfileMenu}
          onClick={onProfileClick}
          className="mtrl-icon-button mtrl-icon-button--standard min-h-10 min-w-10 flex items-center justify-center rounded-full text-(--mtrl-sys-color-on-surface-variant) hover:bg-(--mtrl-sys-color-surface-container-highest) focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) outline-none cursor-pointer"
        >
          {profileImg ? (
            <span className="w-8 h-8 rounded-full overflow-hidden bg-white flex justify-center items-start shrink-0">
              <img
                src={profileImg}
                alt=""
                className={
                  currentCampus() !== 'vitap'
                    ? 'h-full w-[80%] object-cover object-top'
                    : 'w-full h-full object-cover object-top'
                }
              />
            </span>
          ) : (
            <span className="w-8 h-8 rounded-full bg-(--mtrl-sys-color-primary-container) flex items-center justify-center text-xs font-semibold text-(--mtrl-sys-color-on-primary-container)">
              {profileInitials}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
