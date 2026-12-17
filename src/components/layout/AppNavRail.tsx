import React from 'react';
import {
  M3eNavRail,
  M3eNavBar,
  M3eNavItem,
  M3eFab,
  M3eIcon,
  M3eMenu,
  M3eMenuItem,
} from '../attendance/m3eTags';
import { MenuCategory, QuickLink, ViewType } from '../../types/vtop';
import {
  NAV_DESTINATIONS,
  getNavBarDestinations,
  isViewAvailableOnCampus,
} from '../../utils/routes';
import { currentCampus } from '../../utils/campus';
import { useAppStore } from '../../store/appStore';
import { useDataStore } from '../../store/dataStore';
import { SemesterDropdown } from '../ui/Dropdown';

/**
 * Shared primary navigation: slim icon-plus-label M3E nav rail on wide screens
 * (`88px` compact rail matching RETOP Desktop), compact bottom M3E nav bar
 * below `md`, both sharing the brand switch, search FAB, icon destinations,
 * and a single More trigger for the VTOP category menu tree.
 */
export interface AppNavRailProps {
  currentView: string;
  onNavigate: (view: ViewType) => void;
  onSearch: () => void;
  onVtop: () => void;
  menuCategories: MenuCategory[];
  onLinkClick: (link: QuickLink) => void;
  network?: any;
  onTimetableSemChange?: (semId: string) => void;
}

/** The one semester selector follows the current view's existing store. */
const getSemesterControl = (
  view: string,
  app: ReturnType<typeof useAppStore.getState>,
  data: ReturnType<typeof useDataStore.getState>,
  network: any,
  onTimetableSemChange?: (semId: string) => void,
): {
  semesters: any;
  selectedId: string;
  onChange: (id: string) => void;
} | null => {
  switch (view) {
    case 'timetable':
      return {
        semesters: data.ttSemesters,
        selectedId: data.ttSelectedSem,
        onChange: (id) =>
          onTimetableSemChange
            ? onTimetableSemChange(id)
            : data.setTtSelectedSem(id),
      };
    case 'calendar':
      return {
        semesters: data.calSemesters,
        selectedId: data.calSelectedSem,
        onChange: data.setCalSelectedSem,
      };
    case 'marks':
      return {
        semesters: app.marksSemesters,
        selectedId: app.marksSelectedSem,
        onChange: app.setMarksSelectedSem,
      };
    case 'grades':
      return {
        semesters: app.gradesSemesters,
        selectedId: app.gradesSelectedSem,
        onChange: app.setGradesSelectedSem,
      };
    case 'coursePage':
      return {
        semesters: data.cpSemesters,
        selectedId: data.cpSelectedSem,
        onChange: (id) => {
          data.setCpSelectedSem(id);
          app.setCpSelectedCourseId('');
        },
      };
    case 'digitalAssignments':
      return {
        semesters: data.daSemesters,
        selectedId: data.daSelectedSem,
        onChange: (id) => {
          data.setDaSelectedSem(id);
          if (network) data.fetchDACourses(network, id);
        },
      };
    case 'examSchedule':
      return {
        semesters: data.examSemesters,
        selectedId: data.examSelectedSem,
        onChange: (id) => {
          data.setExamSelectedSem(id);
          if (network) data.fetchExamSchedule(network, id);
        },
      };
    case 'attendance':
      return {
        semesters: data.ttSemesters,
        selectedId: data.attSelectedSem,
        onChange: data.setAttSelectedSem,
      };
    default:
      return null;
  }
};

/** M3E tokens bound to Material 3 color roles (see the nav-rail color roles).
 *  Spacing tokens live in input.css so short viewports can compact the rail. */
const navColorTokens = {
  '--m3e-nav-bar-container-color': 'var(--md-sys-color-surface-container)',
  '--m3e-nav-item-active-container-color':
    'var(--md-sys-color-secondary-container)',
  '--m3e-nav-item-active-icon-color':
    'var(--md-sys-color-on-secondary-container)',
  '--m3e-nav-item-active-label-text-color':
    'var(--md-sys-color-on-secondary-container)',
  '--m3e-nav-item-inactive-icon-color':
    'var(--md-sys-color-on-surface-variant)',
  '--m3e-nav-item-inactive-label-text-color':
    'var(--md-sys-color-on-surface-variant)',
} as React.CSSProperties;

const COMPACT_LABELS: Partial<Record<ViewType, string>> = {
  digitalAssignments: 'DAs',
  coursePage: 'Courses',
};

const DestinationItem = ({
  destination,
  currentView,
  onNavigate,
}: {
  destination: (typeof NAV_DESTINATIONS)[number];
  currentView: string;
  onNavigate: (view: ViewType) => void;
}) => (
  <M3eNavItem
    selected={currentView === destination.view}
    onClick={() => onNavigate(destination.view)}
    aria-label={destination.label}
    title={destination.label}
  >
    <M3eIcon
      slot="icon"
      name={destination.icon}
      variant="rounded"
      className="nav-rail-icon"
      filled={currentView === destination.view}
    />
    <span className="nav-rail-label">
      {COMPACT_LABELS[destination.view] ?? destination.label}
    </span>
  </M3eNavItem>
);

/** Brand switch: shows `re.`, dissolves to `VTOP` on hover/focus, opens native VTOP on tap. */
const BrandSwitch = ({
  onVtop,
  compact = false,
}: {
  onVtop: () => void;
  compact?: boolean;
}) => {
  const [brandHover, setBrandHover] = React.useState(false);
  return (
    <button
      type="button"
      aria-label="Open native VTOP"
      title="Open native VTOP"
      onMouseEnter={() => setBrandHover(true)}
      onMouseLeave={() => setBrandHover(false)}
      onFocus={() => setBrandHover(true)}
      onBlur={() => setBrandHover(false)}
      onClick={onVtop}
      className={`relative min-h-10 flex items-center outline-none focus-visible:ring-2 focus-visible:ring-(--accent-base) cursor-pointer select-none ${
        compact ? 'w-12 justify-center' : 'min-w-0 flex-1 justify-start'
      }`}
    >
      <span className="relative block h-8 w-full">
        {/* re. signature */}
        <span
          className={`nav-rail-brand-glyph absolute inset-0 flex items-end ${
            compact ? 'justify-center' : 'justify-start'
          } leading-none transition-all duration-300 ease-out ${
            brandHover ? 'scale-90 opacity-0' : 'scale-100 opacity-100'
          }`}
        >
          <span
            className={`font-expanded font-black italic lowercase text-(--text-main) ${
              compact ? 'text-base' : 'text-xl'
            }`}
          >
            re
          </span>
          <span className="mb-0.5 -ml-0.5 h-2 w-2 rounded-full bg-(--accent-base)" />
        </span>

        {/* VTOP in Times New Roman, same spot as re. */}
        <span
          className={`nav-rail-brand-glyph font-['IDCardTimes',Times,serif]! absolute inset-0 flex items-center ${
            compact ? 'justify-center text-sm' : 'justify-start text-xl'
          } font-bold tracking-wide text-(--text-main) transition-all duration-300 ease-out ${
            brandHover ? 'scale-100 opacity-100' : 'scale-90 opacity-0'
          }`}
        >
          VTOP
        </span>
      </span>
    </button>
  );
};

const useCategoryDrilldown = (
  categories: MenuCategory[],
  onLinkClick: (link: QuickLink) => void,
) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const [activeCategoryId, setActiveCategoryId] = React.useState<string | null>(
    null,
  );
  const menuRef = React.useRef<any>(null);
  const activeCategory = categories.find(
    (category) => category.id === activeCategoryId,
  );

  const toggleMenu = (trigger: HTMLElement) => {
    const menu = menuRef.current;
    if (menu?.isOpen) {
      menu.hide(true);
      setIsOpen(false);
      setActiveCategoryId(null);
      return;
    }
    setActiveCategoryId(null);
    setIsOpen(true);
    void menu?.show?.(trigger);
  };

  const handleToggle = () => {
    const open = Boolean(menuRef.current?.isOpen);
    setIsOpen(open);
    if (!open) setActiveCategoryId(null);
  };

  const handleLink = (link: QuickLink) => {
    onLinkClick(link);
    menuRef.current?.hide?.(true);
    setIsOpen(false);
    setActiveCategoryId(null);
  };

  return {
    menuRef,
    isOpen,
    activeCategoryId,
    setActiveCategoryId,
    activeCategory,
    toggleMenu,
    handleToggle,
    handleLink,
  };
};

const renderCategoryMenuItems = (
  categories: MenuCategory[],
  activeCategory: MenuCategory | undefined,
  setActiveCategoryId: (id: string | null) => void,
  onSelectLink: (link: QuickLink) => void,
) =>
  activeCategory ? (
    <>
      <M3eMenuItem
        onClick={(event: React.MouseEvent<HTMLElement>) => {
          event.preventDefault();
          setActiveCategoryId(null);
        }}
      >
        <M3eIcon slot="icon" name="arrow_back" variant="rounded" />
        {activeCategory.title}
      </M3eMenuItem>
      {activeCategory.links.map((link) => (
        <M3eMenuItem key={link.url} onClick={() => onSelectLink(link)}>
          {link.title}
        </M3eMenuItem>
      ))}
    </>
  ) : (
    categories.map((category) => (
      <M3eMenuItem
        key={category.id}
        onClick={(event: React.MouseEvent<HTMLElement>) => {
          event.preventDefault();
          setActiveCategoryId(category.id);
        }}
      >
        {category.title}
      </M3eMenuItem>
    ))
  );

export const AppNavRail: React.FC<AppNavRailProps> = ({
  currentView,
  onNavigate,
  onSearch,
  onVtop,
  menuCategories,
  onLinkClick,
  network,
  onTimetableSemChange,
}) => {
  const campus = currentCampus();
  const destinations = NAV_DESTINATIONS.filter((d) =>
    isViewAvailableOnCampus(d.view, campus),
  );
  const barDestinations = getNavBarDestinations(campus);
  // Empty categories have no trigger and never produce an empty flyout.
  const categories = menuCategories.filter(
    (category) => category.links.length > 0,
  );
  const railDrilldown = useCategoryDrilldown(categories, onLinkClick);
  const mobileDrilldown = useCategoryDrilldown(categories, onLinkClick);
  const app = useAppStore();
  const data = useDataStore();
  const semesterControl = getSemesterControl(
    currentView,
    app,
    data,
    network,
    onTimetableSemChange,
  );

  return (
    <>
      {/* Wide: slim compact rail (icon + concise label) matching RETOP Desktop. */}
      <M3eNavRail
        id="app-nav-rail"
        className="hidden md:block fixed inset-y-0 left-0 z-[60] scrollbar-none"
        mode="compact"
        aria-label="Primary navigation"
        style={navColorTokens}
      >
        {/* Brand row: re. dissolves into VTOP in place on hover/focus; tap opens VTOP. */}
        <div className="nav-rail-brand-row w-full min-h-10 px-1 pt-1.5 flex flex-col items-center justify-center gap-0.5">
          <span className="nav-rail-brand-hint text-[9px] leading-tight font-medium text-(--text-muted) text-center select-none">
            Tap to open VTOP
          </span>
          <BrandSwitch onVtop={onVtop} compact />
        </div>

        <div className="h-1.5 shrink-0" aria-hidden="true" />

        <M3eFab
          size="small"
          onClick={onSearch}
          aria-label="Search"
          title="Search (Ctrl+K)"
          className="self-center"
        >
          <M3eIcon name="search" variant="rounded" />
        </M3eFab>

        <div className="h-2 shrink-0" aria-hidden="true" />

        {destinations.map((destination) => (
          <DestinationItem
            key={destination.view}
            destination={destination}
            currentView={currentView}
            onNavigate={onNavigate}
          />
        ))}

        {categories.length > 0 && (
          <M3eNavItem
            className="nav-rail-menu-trigger"
            selected={railDrilldown.isOpen}
            aria-haspopup="menu"
            aria-controls="rail-category-menu"
            aria-expanded={railDrilldown.isOpen}
            aria-label="More VTOP pages"
            title="More VTOP pages"
            onClick={(event: React.MouseEvent<HTMLElement>) =>
              railDrilldown.toggleMenu(event.currentTarget)
            }
          >
            <M3eIcon
              slot="icon"
              name="apps"
              variant="rounded"
              className="nav-rail-icon"
              filled={railDrilldown.isOpen}
            />
            <span className="nav-rail-label">More</span>
          </M3eNavItem>
        )}

        {semesterControl &&
          Array.isArray(semesterControl.semesters) &&
          semesterControl.semesters.length > 0 && (
            <div className="nav-rail-semester mt-auto w-full px-1.5 pt-2 pb-2">
              <SemesterDropdown
                semesters={semesterControl.semesters}
                selectedId={semesterControl.selectedId}
                onChange={semesterControl.onChange}
              />
            </div>
          )}
      </M3eNavRail>

      {/* Narrow: compact bottom navigation bar below `md`. */}
      <M3eNavBar
        id="app-nav-bar"
        className="md:hidden fixed bottom-0 inset-x-0 z-[60]"
        mode="compact"
        aria-label="Primary navigation"
        style={navColorTokens}
      >
        <div className="nav-bar-brand-slot flex items-center justify-center pl-2 pr-1 shrink-0">
          <BrandSwitch onVtop={onVtop} compact />
        </div>

        <M3eFab
          size="small"
          onClick={onSearch}
          aria-label="Search"
          title="Search"
          className="self-center mx-1 shrink-0"
        >
          <M3eIcon name="search" variant="rounded" />
        </M3eFab>

        {barDestinations.map((destination) => (
          <DestinationItem
            key={destination.view}
            destination={destination}
            currentView={currentView}
            onNavigate={onNavigate}
          />
        ))}

        {categories.length > 0 && (
          <button
            type="button"
            className="nav-bar-menu-trigger min-w-12 min-h-12 px-2 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-(--text-muted) hover:text-(--text-main) outline-none focus-visible:ring-2 focus-visible:ring-(--accent-base) cursor-pointer shrink-0"
            aria-haspopup="menu"
            aria-controls="bottom-category-menu"
            aria-expanded={mobileDrilldown.isOpen}
            aria-label="VTOP menu"
            title="VTOP menu"
            onClick={(event) => mobileDrilldown.toggleMenu(event.currentTarget)}
          >
            <M3eIcon name="apps" variant="rounded" />
            <span>Menu</span>
          </button>
        )}
      </M3eNavBar>

      {categories.length > 0 && (
        <>
          <M3eMenu
            ref={railDrilldown.menuRef}
            id="rail-category-menu"
            position-x="after"
            position-y="below"
            onToggle={railDrilldown.handleToggle}
          >
            {renderCategoryMenuItems(
              categories,
              railDrilldown.activeCategory,
              railDrilldown.setActiveCategoryId,
              railDrilldown.handleLink,
            )}
          </M3eMenu>

          <M3eMenu
            ref={mobileDrilldown.menuRef}
            id="bottom-category-menu"
            position-x="before"
            position-y="above"
            onToggle={mobileDrilldown.handleToggle}
          >
            {renderCategoryMenuItems(
              categories,
              mobileDrilldown.activeCategory,
              mobileDrilldown.setActiveCategoryId,
              mobileDrilldown.handleLink,
            )}
          </M3eMenu>
        </>
      )}
    </>
  );
};
