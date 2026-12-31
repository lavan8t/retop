import React from 'react';
import {
  createNavigationRail,
  createNavigationBar,
  createMenu,
  createTooltip,
  type NavigationRailComponent,
  type NavigationBarComponent,
  type MenuComponent,
  type MenuConfig,
  type TooltipComponent,
} from 'material';
import { MenuCategory, QuickLink, ViewType } from '../../types/vtop';
import {
  NAV_DESTINATIONS,
  getNavBarDestinations,
  isViewAvailableOnCampus,
} from '../../utils/routes';
import { currentCampus } from '../../utils/campus';
import {
  MtrlIconButton,
  MtrlFab,
  MtrlIcon,
  ensureMtrlSetup,
  mtrlIconMarkup,
} from '../mtrl';

/**
 * Shared primary navigation built with vanilla `material` factories:
 * expandable/collapsible `createNavigationRail` on wide screens (`220px` ↔ `88px`),
 * compact `createNavigationBar` below `md`, sharing the brand switch, search FAB,
 * and real VTOP category `createMenu` flyouts (`layer: 'top'`).
 */
export interface AppNavRailProps {
  currentView: string;
  onNavigate: (view: ViewType) => void;
  onSearch: () => void;
  menuCategories: MenuCategory[];
  onLinkClick: (link: QuickLink) => void;
  network?: any;
  onTimetableSemChange?: (semId: string) => void;
  expanded?: boolean;
  onToggleExpanded?: () => void;
}

/** Brand wordmark button that returns to the Home view. */
const BrandMark = ({
  onHome,
  compact = false,
}: {
  onHome: () => void;
  compact?: boolean;
}) => (
  <button
    type="button"
    aria-label="retop Home"
    title="retop Home"
    onClick={onHome}
    className={`relative min-h-10 flex items-center outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) cursor-pointer select-none bg-transparent border-0 rounded-xl ${
      compact ? 'w-12 justify-center' : 'min-w-0 flex-1 justify-start'
    }`}
  >
    <span
      className={`nav-rail-brand-glyph flex items-end ${
        compact ? 'justify-center' : 'justify-start'
      } leading-none`}
    >
      <span
        className={`font-expanded font-black italic lowercase text-(--mtrl-sys-color-on-surface) ${
          compact ? 'text-base' : 'text-xl'
        }`}
      >
        re
      </span>
      <span className="mb-0.5 -ml-0.5 h-2 w-2 rounded-full bg-(--mtrl-sys-color-primary)" />
    </span>
  </button>
);

export const AppNavRail: React.FC<AppNavRailProps> = ({
  currentView,
  onNavigate,
  onSearch,
  menuCategories,
  onLinkClick,
  expanded = true,
  onToggleExpanded,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const railHostRef = React.useRef<HTMLDivElement | null>(null);
  const railRef = React.useRef<NavigationRailComponent | null>(null);
  const toggleWrapRef = React.useRef<HTMLDivElement | null>(null);
  const searchWrapRef = React.useRef<HTMLDivElement | null>(null);
  const barHostRef = React.useRef<HTMLDivElement | null>(null);
  const barRef = React.useRef<NavigationBarComponent | null>(null);
  const mobileMenuRef = React.useRef<MenuComponent | null>(null);
  const onNavigateRef = React.useRef(onNavigate);
  const onLinkClickRef = React.useRef(onLinkClick);
  onNavigateRef.current = onNavigate;
  onLinkClickRef.current = onLinkClick;

  const campus = currentCampus();
  const destinations = React.useMemo(
    () =>
      NAV_DESTINATIONS.filter((d) => isViewAvailableOnCampus(d.view, campus)),
    [campus],
  );
  const barDestinations = React.useMemo(
    () => getNavBarDestinations(campus),
    [campus],
  );
  const categories = React.useMemo(
    () => menuCategories.filter((category) => category.links.length > 0),
    [menuCategories],
  );

  // Mount desktop `createNavigationRail`.
  React.useEffect(() => {
    ensureMtrlSetup();
    const host = railHostRef.current;
    if (!host) return;

    const rail = createNavigationRail({
      expanded,
      layout: 'standard',
      collapsedWidth: 88,
      expandedWidth: 220,
      indicatorWidth: 'full-width',
      showToggle: false,
      class: 'retop-mtrl-rail w-full',
      items: destinations.map((d) => ({
        id: d.view,
        label: d.label,
        icon: mtrlIconMarkup(d.icon, true),
        activeIcon: mtrlIconMarkup(d.icon, true),
        active: d.view === currentView,
      })),
      onSelect: (ev) => {
        onNavigateRef.current(ev.id as ViewType);
      },
    });
    rail.element.style.width = '100%';
    rail.element.style.minHeight = '0';
    rail.element.style.height = 'auto';
    rail.element.style.position = 'static';
    host.replaceChildren(rail.element);
    railRef.current = rail;

    return () => {
      rail.destroy();
      railRef.current = null;
      host.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [destinations]);

  React.useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    if (expanded && !rail.isExpanded()) rail.expand();
    else if (!expanded && rail.isExpanded()) rail.collapse();
  }, [expanded]);

  React.useEffect(() => {
    railRef.current?.setActive(
      destinations.some((d) => d.view === currentView) ? currentView : null,
    );
  }, [currentView, destinations]);

  // Attach Material plain tooltips on hover/focus while the rail is collapsed.
  React.useEffect(() => {
    if (expanded) return;
    const host = railHostRef.current;
    if (!host) return;
    const root = host.getRootNode();
    const mountParent =
      root instanceof ShadowRoot
        ? (root.querySelector('#retop-root') as HTMLElement | null) || root
        : document.getElementById('retop-root') || document.body;

    const tips: TooltipComponent[] = [];
    const addTip = (target: HTMLElement | null, text: string) => {
      if (!target || !text) return;
      const tip = createTooltip({
        target,
        text,
        position: 'right',
        variant: 'plain',
        layer: 'top',
      });
      mountParent.appendChild(tip.element);
      tips.push(tip);
    };

    const toggleBtn = toggleWrapRef.current?.querySelector(
      'button',
    ) as HTMLElement | null;
    addTip(toggleBtn, 'Expand navigation');

    const searchBtn = searchWrapRef.current?.querySelector(
      'button',
    ) as HTMLElement | null;
    addTip(searchBtn, 'Search');

    const itemEls = host.querySelectorAll('.mtrl-navigation-rail__item');
    itemEls.forEach((el, idx) => {
      const dest = destinations[idx];
      if (dest) addTip(el as HTMLElement, dest.label);
    });

    return () => {
      for (const tip of tips) {
        tip.element?.remove();
        tip.destroy?.();
      }
    };
  }, [expanded, destinations]);

  // Mount mobile `createNavigationBar`.
  React.useEffect(() => {
    ensureMtrlSetup();
    const host = barHostRef.current;
    if (!host) return;

    const bar = createNavigationBar({
      ariaLabel: 'Primary navigation',
      itemLayout: 'vertical',
      class: 'retop-mtrl-nav-bar flex-1 min-w-0',
      items: barDestinations.map((d) => ({
        id: d.view,
        label: d.label,
        icon: mtrlIconMarkup(d.icon, true),
        activeIcon: mtrlIconMarkup(d.icon, true),
        active: d.view === currentView,
      })),
      onSelect: (ev) => {
        onNavigateRef.current(ev.id as ViewType);
      },
    });
    bar.element.style.position = 'static';
    bar.element.style.width = '100%';
    bar.element.style.minHeight = '72px';
    host.replaceChildren(bar.element);
    barRef.current = bar;

    return () => {
      bar.destroy();
      barRef.current = null;
      host.replaceChildren();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barDestinations]);

  React.useEffect(() => {
    barRef.current?.setActive(
      barDestinations.some((d) => d.view === currentView) ? currentView : null,
    );
  }, [currentView, barDestinations]);

  React.useEffect(() => {
    return () => {
      mobileMenuRef.current?.destroy?.();
    };
  }, []);

  const openMobileMenu = (trigger: HTMLElement, categoryId?: string | null) => {
    mobileMenuRef.current?.destroy?.();
    mobileMenuRef.current = null;

    if (!categoryId && mobileMenuOpen) {
      setMobileMenuOpen(false);
      return;
    }

    const activeCat = categoryId
      ? categories.find((c) => c.id === categoryId)
      : null;

    const items: MenuConfig['items'] = activeCat
      ? [
          {
            id: '__back__',
            text: activeCat.title,
            icon: mtrlIconMarkup('arrow_back'),
          },
          ...activeCat.links.map((link) => ({
            id: link.url,
            text: link.title,
            data: { kind: 'link', link },
          })),
        ]
      : categories.map((cat) => ({
          id: `cat:${cat.id}`,
          text: cat.title,
          trailingIcon: mtrlIconMarkup('chevron_right'),
          data: { kind: 'cat', id: cat.id },
        }));

    const menu = createMenu({
      opener: trigger,
      items,
      position: 'top-end',
      layer: 'top',
      variant: 'vertical',
      closeOnSelect: false,
      on: {
        select: (ev) => {
          if (ev.itemId === '__back__') {
            setTimeout(() => openMobileMenu(trigger, null), 0);
            return;
          }
          const payload = ev.itemData as
            | { kind: 'cat'; id: string }
            | { kind: 'link'; link: QuickLink }
            | undefined;
          if (payload?.kind === 'cat') {
            setTimeout(() => openMobileMenu(trigger, payload.id), 0);
          } else if (payload?.kind === 'link') {
            onLinkClickRef.current(payload.link);
            menu.close();
            setMobileMenuOpen(false);
          }
        },
        close: () => {
          setMobileMenuOpen(false);
        },
      },
    });
    mobileMenuRef.current = menu;
    setMobileMenuOpen(true);
    menu.open();
  };

  return (
    <>
      {/* Wide: expandable/collapsible rail sharing the search panel surface color. */}
      <aside
        id="app-nav-rail"
        aria-label="Primary navigation"
        className={`hidden md:flex flex-col fixed inset-y-0 left-0 z-[60] bg-(--mtrl-sys-color-surface-container) overflow-y-auto overflow-x-hidden hide-scrollbar transition-[width] duration-200 ${
          expanded ? 'w-[220px] px-2' : 'w-[88px] px-0 items-center'
        } py-2 gap-1`}
      >
        {/* Expand / collapse toggle */}
        <div
          ref={toggleWrapRef}
          className={`w-full min-h-10 flex items-center shrink-0 ${
            expanded ? 'px-1 justify-end' : 'justify-center'
          }`}
        >
          <MtrlIconButton
            icon={expanded ? 'menu_open' : 'menu'}
            variant="standard"
            size="s"
            ariaLabel={expanded ? 'Collapse navigation' : 'Expand navigation'}
            title={expanded ? 'Collapse navigation' : 'Expand navigation'}
            onClick={() => onToggleExpanded?.()}
          />
        </div>

        {/* Brand wordmark: returns to Home. */}
        <div
          className={`w-full min-h-10 flex items-center shrink-0 ${
            expanded ? 'px-2 justify-start' : 'justify-center'
          }`}
        >
          <BrandMark
            onHome={() => onNavigate('dashboard')}
            compact={!expanded}
          />
        </div>

        {/* Search FAB */}
        <div
          ref={searchWrapRef}
          className={`w-full flex shrink-0 my-1.5 ${
            expanded ? 'px-1' : 'justify-center'
          }`}
        >
          <MtrlFab
            icon="search"
            label="Search"
            extended={expanded}
            size="small"
            variant="primary-container"
            ariaLabel="Search"
            title="Search"
            className={expanded ? 'retop-rail-search-fab' : ''}
            onClick={onSearch}
          />
        </div>

        {/* Material navigation rail destinations */}
        <div ref={railHostRef} className="w-full shrink-0" />
      </aside>

      {/* Narrow: compact bottom navigation bar below `md`. */}
      <nav
        id="app-nav-bar"
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-[60] bg-(--mtrl-sys-color-surface-container) flex items-center border-t border-(--mtrl-sys-color-outline-variant)/40"
      >
        <div ref={barHostRef} className="flex-1 min-w-0" />

        {categories.length > 0 && (
          <button
            type="button"
            className="nav-bar-menu-trigger min-w-[54px] min-h-[64px] px-1.5 flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-(--mtrl-sys-color-on-surface-variant) hover:text-(--mtrl-sys-color-on-surface) bg-transparent border-0 cursor-pointer shrink-0"
            aria-haspopup="menu"
            aria-expanded={mobileMenuOpen}
            aria-label="VTOP menu"
            title="VTOP menu"
            onClick={(event) => openMobileMenu(event.currentTarget)}
          >
            <MtrlIcon name="apps" className="text-[22px]" />
            <span className="leading-none">Menu</span>
          </button>
        )}
      </nav>
    </>
  );
};
