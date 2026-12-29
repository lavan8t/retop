import React from 'react';
import {
  M3eNavRail,
  M3eNavBar,
  M3eNavItem,
  M3eFab,
  M3eIcon,
  M3eIconButton,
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
 * Shared primary navigation: expandable/collapsible M3E nav rail on wide screens
 * (`220px` expanded ↔ `88px` compact), compact bottom M3E nav bar below `md`,
 * both sharing the brand switch, search FAB and real VTOP category menu tree.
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
  expanded?: boolean;
  onToggleExpanded?: () => void;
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
    <span className="nav-rail-label">{destination.label}</span>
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

export const AppNavRail: React.FC<AppNavRailProps> = ({
  currentView,
  onNavigate,
  onSearch,
  onVtop,
  menuCategories,
  onLinkClick,
  network,
  onTimetableSemChange,
  expanded = true,
  onToggleExpanded,
}) => {
  const [activeCategory, setActiveCategory] = React.useState<string | null>(
    null,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const [mobileCategoryId, setMobileCategoryId] = React.useState<string | null>(
    null,
  );
  const menuRef = React.useRef<any>(null);
  const mobileMenuRef = React.useRef<any>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const campus = currentCampus();
  const destinations = NAV_DESTINATIONS.filter((d) =>
    isViewAvailableOnCampus(d.view, campus),
  );
  const barDestinations = getNavBarDestinations(campus);
  // Empty categories have no trigger and never produce an empty flyout.
  const categories = menuCategories.filter(
    (category) => category.links.length > 0,
  );
  const activeMobileCategory = categories.find(
    (category) => category.id === mobileCategoryId,
  );
  const app = useAppStore();
  const data = useDataStore();
  const semesterControl = getSemesterControl(
    currentView,
    app,
    data,
    network,
    onTimetableSemChange,
  );

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  };
  const scheduleClose = () => {
    cancelClose();
    closeTimer.current = setTimeout(() => {
      menuRef.current?.hide?.();
      setActiveCategory(null);
    }, 250);
  };
  React.useEffect(() => cancelClose, []);

  // One reused flyout owns Escape, click-outside and focus restore. Hover and
  // tap share the same idempotent path so touch devices do not double-toggle.
  const openCategory = (category: MenuCategory, trigger: HTMLElement) => {
    cancelClose();
    const menu = menuRef.current;
    if (activeCategory === category.id && menu?.isOpen) return;
    if (menu?.isOpen) menu.hide();
    setActiveCategory(category.id);
    void menu?.show?.(trigger);
  };
  const handleToggle = () => {
    // Ignore a close event from a switch that reopened the menu already.
    if (!menuRef.current?.isOpen) setActiveCategory(null);
  };
  const handleLink = (link: QuickLink) => {
    cancelClose();
    onLinkClick(link);
    menuRef.current?.hide?.(true);
    setActiveCategory(null);
  };

  const toggleMobileMenu = (trigger: HTMLElement) => {
    const menu = mobileMenuRef.current;
    if (menu?.isOpen) {
      menu.hide(true);
      setMobileMenuOpen(false);
      setMobileCategoryId(null);
      return;
    }
    setMobileCategoryId(null);
    setMobileMenuOpen(true);
    void menu?.show?.(trigger);
  };
  const handleMobileToggle = () => {
    const isOpen = Boolean(mobileMenuRef.current?.isOpen);
    setMobileMenuOpen(isOpen);
    if (!isOpen) setMobileCategoryId(null);
  };
  const handleMobileLink = (link: QuickLink) => {
    onLinkClick(link);
    mobileMenuRef.current?.hide?.(true);
    setMobileMenuOpen(false);
    setMobileCategoryId(null);
  };

  return (
    <>
      {/* Wide: expandable/collapsible rail sharing the search panel surface color. */}
      <M3eNavRail
        id="app-nav-rail"
        className="hidden md:block fixed inset-y-0 left-0 z-[60] bg-(--md-sys-color-surface-container) scrollbar-none"
        mode={expanded ? 'expanded' : 'compact'}
        aria-label="Primary navigation"
        style={navColorTokens}
        onPointerLeave={scheduleClose}
      >
        {/* Expand / collapse toggle sits above the brand control. */}
        <div
          className={`nav-rail-top-row w-full min-h-10 flex items-center ${
            expanded ? 'pl-3 pr-2 justify-end' : 'justify-center'
          }`}
        >
          <M3eIconButton
            toggle
            selected={!expanded}
            aria-label={expanded ? 'Collapse navigation' : 'Expand navigation'}
            aria-expanded={expanded}
            title={expanded ? 'Collapse navigation' : 'Expand navigation'}
            className="shrink-0"
            onClick={onToggleExpanded}
          >
            <M3eIcon name="menu_open" variant="rounded" />
            <M3eIcon slot="selected" name="menu" variant="rounded" />
          </M3eIconButton>
        </div>

        {/* Brand row: re. dissolves into VTOP in place on hover/focus; tap opens VTOP. */}
        <div
          className={`nav-rail-brand-row w-full min-h-10 flex items-center ${
            expanded ? 'pl-3 pr-2 justify-start' : 'justify-center'
          }`}
        >
          <BrandSwitch onVtop={onVtop} compact={!expanded} />
        </div>

        <div className="h-2 shrink-0" aria-hidden="true" />

        {expanded ? (
          <M3eFab
            size="small"
            extended
            onClick={onSearch}
            aria-label="Search"
            title="Search"
          >
            <M3eIcon name="search" variant="rounded" />
            <span slot="label">Search</span>
          </M3eFab>
        ) : (
          <M3eFab
            size="small"
            onClick={onSearch}
            aria-label="Search"
            title="Search"
            className="self-center"
          >
            <M3eIcon name="search" variant="rounded" />
          </M3eFab>
        )}

        <div className="h-3 shrink-0" aria-hidden="true" />

        {destinations.map((destination) => (
          <DestinationItem
            key={destination.view}
            destination={destination}
            currentView={currentView}
            onNavigate={onNavigate}
          />
        ))}

        {expanded &&
          categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className="nav-rail-category min-h-10 w-full px-3 flex items-center justify-start text-xs font-bold text-(--text-muted) outline-none focus-visible:ring-2 focus-visible:ring-(--accent-base) cursor-pointer"
              aria-haspopup="menu"
              aria-controls="rail-category-menu"
              aria-expanded={activeCategory === category.id}
              title={category.title}
              onPointerEnter={(event) =>
                openCategory(category, event.currentTarget)
              }
              onClick={(event) => openCategory(category, event.currentTarget)}
            >
              <span className="truncate">{category.title}</span>
            </button>
          ))}

        {expanded &&
          semesterControl &&
          Array.isArray(semesterControl.semesters) &&
          semesterControl.semesters.length > 0 && (
            <div className="nav-rail-semester mt-auto w-full px-2 pt-3 pb-2 border-t border-(--border-dim)">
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
        className="md:hidden fixed bottom-0 inset-x-0 z-[60] bg-(--md-sys-color-surface-container)"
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
            aria-expanded={mobileMenuOpen}
            aria-label="VTOP menu"
            title="VTOP menu"
            onClick={(event) => toggleMobileMenu(event.currentTarget)}
          >
            <M3eIcon name="apps" variant="rounded" />
            <span>Menu</span>
          </button>
        )}
      </M3eNavBar>

      {categories.length > 0 && (
        <>
          <M3eMenu
            ref={menuRef}
            id="rail-category-menu"
            position-x="after"
            position-y="below"
            onToggle={handleToggle}
            onPointerEnter={cancelClose}
            onPointerLeave={scheduleClose}
          >
            {(
              categories.find((category) => category.id === activeCategory)
                ?.links || []
            ).map((link) => (
              <M3eMenuItem key={link.url} onClick={() => handleLink(link)}>
                {link.title}
              </M3eMenuItem>
            ))}
          </M3eMenu>

          <M3eMenu
            ref={mobileMenuRef}
            id="bottom-category-menu"
            position-x="before"
            position-y="above"
            onToggle={handleMobileToggle}
          >
            {activeMobileCategory ? (
              <>
                <M3eMenuItem
                  onClick={(event: React.MouseEvent<HTMLElement>) => {
                    event.preventDefault();
                    setMobileCategoryId(null);
                  }}
                >
                  <M3eIcon slot="icon" name="arrow_back" variant="rounded" />
                  {activeMobileCategory.title}
                </M3eMenuItem>
                {activeMobileCategory.links.map((link) => (
                  <M3eMenuItem
                    key={link.url}
                    onClick={() => handleMobileLink(link)}
                  >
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
                    setMobileCategoryId(category.id);
                  }}
                >
                  {category.title}
                </M3eMenuItem>
              ))
            )}
          </M3eMenu>
        </>
      )}
    </>
  );
};
