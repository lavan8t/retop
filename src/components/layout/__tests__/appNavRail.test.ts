import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { NAV_DESTINATIONS, getNavBarDestinations } from '../../../utils/routes';
import { useDataStore } from '../../../store/dataStore';
import { AppNavRail } from '../AppNavRail';

const root = resolve(import.meta.dir, '../../../..');
const read = (rel: string) => readFileSync(resolve(root, rel), 'utf-8');

const menuCategories = [
  {
    id: 'academics',
    title: 'Academics',
    links: [{ title: 'Timetable', url: '/timetable', category: 'Academics' }],
  },
  { id: 'empty', title: 'Empty', links: [] },
];
const railProps = {
  currentView: 'dashboard',
  onNavigate: () => {},
  onSearch: () => {},
  onVtop: () => {},
  menuCategories,
  onLinkClick: () => {},
};

describe('primary navigation destinations', () => {
  test('maps the primary views to distinct M3E Material Symbols names', () => {
    expect(NAV_DESTINATIONS).toHaveLength(11);
    expect(NAV_DESTINATIONS.map((d) => d.view)).toEqual([
      'dashboard',
      'timetable',
      'attendance',
      'digitalAssignments',
      'coursePage',
      'marks',
      'grades',
      'calendar',
      'curriculum',
      'biometric',
      'profile',
    ]);

    expect(NAV_DESTINATIONS.find((d) => d.view === 'attendance')?.icon).toBe(
      'front_hand',
    );
    expect(NAV_DESTINATIONS.find((d) => d.view === 'biometric')?.icon).toBe(
      'face',
    );

    const icons = NAV_DESTINATIONS.map((d) => d.icon);
    expect(new Set(icons).size).toBe(icons.length);
    for (const destination of NAV_DESTINATIONS) {
      expect(destination.label.length).toBeGreaterThan(0);
      expect(destination.icon).toMatch(/^[a-z][a-z0-9_]*$/);
    }

    expect(getNavBarDestinations('vellore').map((d) => d.view)).toEqual([
      'dashboard',
      'timetable',
      'attendance',
      'digitalAssignments',
      'profile',
    ]);
  });
});

describe('M3E nav source contract', () => {
  test('rail supports expanded/compact toggle without a More button and pairs with a bottom nav bar', () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    const css = read('src/input.css');
    expect(source).toContain('M3eNavRail');
    expect(source).toContain('M3eNavBar');
    expect(source).toContain('M3eNavItem');
    expect(source).toContain('M3eMenu');
    expect(source).toContain('M3eMenuItem');
    expect(source).toContain('M3eFab');
    expect(source).toContain('M3eIconButton');
    expect(source).toContain('aria-label="Primary navigation"');
    expect(source).toContain('slot="icon"');
    expect(source).toContain("mode={expanded ? 'expanded' : 'compact'}");
    expect(source).toContain('nav-rail-category');
    expect(source).not.toContain('nav-rail-menu-trigger');
    expect(source).not.toContain('Tap to open VTOP');
    expect(source).toContain('bg-(--md-sys-color-surface-container)');
    expect(css).toContain(
      'background-color: var(--md-sys-color-surface-container);',
    );
    expect(source).toContain('variant="rounded"');
    expect(source).toContain('nav-rail-icon');
  });

  test('real VTOP categories open directly from the rail into one M3E flyout', () => {
    const markup = renderToStaticMarkup(
      React.createElement(AppNavRail, railProps),
    );
    const railMarkup = markup.slice(
      markup.indexOf('<m3e-nav-rail'),
      markup.indexOf('</m3e-nav-rail>'),
    );
    expect(railMarkup).toContain('aria-haspopup="menu"');
    expect(railMarkup).toContain('aria-controls="rail-category-menu"');
    expect(markup).toContain(
      '<m3e-menu id="rail-category-menu" position-x="after" position-y="below"',
    );
    expect(railMarkup).toContain('>Academics</span>');
    expect(railMarkup).not.toContain('>More</span>');
    // Empty categories get no trigger at all.
    expect(railMarkup).not.toContain('>Empty</span>');
  });

  test('expand toggle calls onToggleExpanded and compact mode hides category buttons', async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    let toggled = 0;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        React.createElement(AppNavRail, {
          ...railProps,
          expanded: true,
          onToggleExpanded: () => {
            toggled++;
          },
        }),
      );
    });
    const collapseBtn = host.querySelector(
      'm3e-icon-button[aria-label="Collapse navigation"]',
    )!;
    expect(collapseBtn).not.toBeNull();
    expect(
      host.querySelector('m3e-nav-rail#app-nav-rail')?.getAttribute('mode'),
    ).toBe('expanded');
    expect(host.querySelector('.nav-rail-category')).not.toBeNull();
    await act(async () => {
      collapseBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(toggled).toBe(1);

    await act(async () => {
      root.render(
        React.createElement(AppNavRail, {
          ...railProps,
          expanded: false,
          onToggleExpanded: () => {
            toggled++;
          },
        }),
      );
    });
    expect(
      host.querySelector('m3e-icon-button[aria-label="Expand navigation"]'),
    ).not.toBeNull();
    expect(
      host.querySelector('m3e-nav-rail#app-nav-rail')?.getAttribute('mode'),
    ).toBe('compact');
    expect(host.querySelector('.nav-rail-category')).toBeNull();

    await act(async () => root.unmount());
    host.remove();
  });

  test('a flyout item hands its real QuickLink to the navigation path', async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    let clicked: unknown = null;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        React.createElement(AppNavRail, {
          ...railProps,
          onLinkClick: (link) => {
            clicked = link;
          },
        }),
      );
    });
    await act(async () => {
      host
        .querySelector('.nav-rail-category')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const railMenu = host.querySelector('#rail-category-menu')!;
    expect(railMenu.querySelector('m3e-menu-item')?.textContent).toBe(
      'Timetable',
    );
    await act(async () => {
      railMenu
        .querySelector('m3e-menu-item')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(clicked).toBe(menuCategories[0].links[0]);
    await act(async () => root.unmount());
    host.remove();
  });

  test('bottom bar below md exposes Search FAB, brand switch and real menu tree', async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    let clicked: unknown = null;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        React.createElement(AppNavRail, {
          ...railProps,
          onLinkClick: (link) => {
            clicked = link;
          },
        }),
      );
    });

    const bar = host.querySelector('m3e-nav-bar#app-nav-bar')!;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('class')).toContain('md:hidden');
    expect(bar.getAttribute('mode')).toBe('compact');
    expect(bar.querySelector('m3e-fab[aria-label="Search"]')).not.toBeNull();
    expect(
      bar.querySelector('button[aria-label="Open native VTOP"]'),
    ).not.toBeNull();

    const trigger = bar.querySelector('.nav-bar-menu-trigger')!;
    await act(async () => {
      trigger.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const bottomMenu = host.querySelector('#bottom-category-menu')!;
    expect(bottomMenu.getAttribute('position-y')).toBe('above');
    expect(bottomMenu.querySelector('m3e-menu-item')?.textContent).toBe(
      'Academics',
    );

    await act(async () => {
      bottomMenu
        .querySelector('m3e-menu-item')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const items = Array.from(bottomMenu.querySelectorAll('m3e-menu-item'));
    expect(items).toHaveLength(2);
    expect(items[1].textContent).toBe('Timetable');

    await act(async () => {
      items[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(clicked).toBe(menuCategories[0].links[0]);

    await act(async () => root.unmount());
    host.remove();
  });

  test('short viewports compact the rail so all destinations fit without scrolling', () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    const css = read('src/input.css');
    // Inline tokens would beat any media query, so spacing is set in CSS.
    for (const token of [
      '--m3e-nav-rail-compact-width',
      '--m3e-nav-rail-top-space',
      '--m3e-nav-rail-button-item-space',
      '--m3e-nav-rail-expanded-item-height',
    ]) {
      expect(source).not.toContain(`'${token}'`);
      expect(css).toContain(token);
    }
    expect(source).toContain('style={navColorTokens}');
    expect(source).toContain("'--m3e-nav-bar-container-color'");

    expect(css).toContain('@media (max-height: 700px)');
    const height = Number(
      css
        .match(/--m3e-nav-rail-expanded-item-height: (\d+)px/g)
        ?.at(-1)
        ?.match(/\d+/)?.[0],
    );
    const itemSpace = Number(
      css
        .match(/--m3e-nav-rail-button-item-space: (\d+)px/g)
        ?.at(-1)
        ?.match(/\d+/)?.[0],
    );
    const topSpace = Number(
      css
        .match(/--m3e-nav-rail-top-space: (\d+)px/g)
        ?.at(-1)
        ?.match(/\d+/)?.[0],
    );
    // 11 items, ~140px of rail chrome, and 638px of viewport at 150% zoom.
    expect(140 + 11 * height + 11 * itemSpace + topSpace).toBeLessThan(638);
  });

  test('selected icons drive M3E filled state, not host FILL CSS', () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    const css = read('src/input.css');
    expect(source).toContain('filled={currentView === destination.view}');
    expect(css).not.toContain("font-variation-settings: 'FILL' 1");
  });

  test('every nav-rail icon resolves to the rounded Material Symbols variant', () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    const icons = [...source.matchAll(/<M3eIcon\b[^>]*>/g)].map((m) => m[0]);
    expect(icons.length).toBeGreaterThanOrEqual(4);
    for (const icon of icons) {
      expect(icon).toContain('variant="rounded"');
      expect(icon).not.toContain('variant="sharp"');
      expect(icon).not.toContain('variant="outlined"');
    }
  });

  test('brand control dissolves re. into Times New Roman VTOP and opens native VTOP on tap', async () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    expect(source).toContain('re');
    expect(source).toContain('VTOP');
    expect(source).toContain("font-['IDCardTimes',Times,serif]!");
    expect(source).not.toContain('font-vtop');
    expect(source).not.toContain('<svg');
    expect(source).toContain('onMouseEnter');
    expect(source.indexOf('Open native VTOP')).toBeLessThan(
      source.indexOf('size="small"'),
    );
    expect(source).toContain('var(--md-sys-color-secondary-container)');
    expect(source).toContain('var(--md-sys-color-on-secondary-container)');

    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    let vtopTaps = 0;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        React.createElement(AppNavRail, {
          ...railProps,
          onVtop: () => {
            vtopTaps++;
          },
        }),
      );
    });
    await act(async () => {
      host
        .querySelector('button[aria-label="Open native VTOP"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(vtopTaps).toBe(1);
    await act(async () => root.unmount());
    host.remove();
  });

  test('single semester selector lives at the bottom of the rail and never in TopBar', async () => {
    const topBarSource = read('src/components/layout/TopBar.tsx');
    expect(topBarSource).not.toContain('SemesterDropdown');

    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const saved = useDataStore.getState();
    useDataStore.setState({
      ttSemesters: [{ id: 'SEM1', label: 'Fall 2026-27' }] as any,
      attSelectedSem: 'SEM1',
    } as any);
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      await act(async () => {
        root.render(
          React.createElement(AppNavRail, {
            ...railProps,
            currentView: 'attendance',
          }),
        );
      });
      expect(host.querySelectorAll('m3e-select')).toHaveLength(1);
      expect(host.querySelector('.nav-rail-semester')).not.toBeNull();
    } finally {
      await act(async () => root.unmount());
      host.remove();
      useDataStore.setState(saved);
    }
  });

  test('the left rail has no VIT wordmark above the brand control and no Tap to open VTOP hint', () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    expect(source).not.toContain('vitLogo.svg');
    expect(source).not.toContain('WebkitMaskImage');
    expect(source).not.toContain('Tap to open VTOP');
    expect(source).toContain('Open native VTOP');
  });

  test('rendered DOM slots label spans and fills only the selected icon', () => {
    const markup = renderToStaticMarkup(
      React.createElement(AppNavRail, {
        ...railProps,
        currentView: 'attendance',
      }),
    );
    const railMarkup = markup.slice(
      markup.indexOf('<m3e-nav-rail'),
      markup.indexOf('</m3e-nav-rail>'),
    );
    const railIcons = [...railMarkup.matchAll(/<m3e-icon(?=[\s>])[^>]*>/g)].map(
      (m) => m[0],
    );
    expect(railIcons.filter((icon) => icon.includes('filled=""'))).toHaveLength(
      1,
    );
    for (const icon of railIcons) {
      expect(icon).toContain('variant="rounded"');
    }
    const railItems = [
      ...railMarkup.matchAll(/<m3e-nav-item\b[\s\S]*?<\/m3e-nav-item>/g),
    ].map((m) => m[0]);
    expect(railItems.length).toBeGreaterThanOrEqual(10);
    for (const item of railItems) {
      expect(item).toContain('slot="icon"');
    }
    expect(railMarkup).toContain('nav-rail-category');
    expect(markup).toContain('<m3e-nav-bar id="app-nav-bar"');
    expect(markup).toContain('<span class="nav-rail-label">Attendance</span>');
    expect(markup).toContain('aria-label="Primary navigation"');
  });

  test('nav tags are registered in the main world and aliased', () => {
    const inject = read('src/m3e-inject.ts');
    for (const mod of ['nav-rail', 'nav-bar', 'menu', 'fab']) {
      expect(inject).toContain(`import '@m3e/web/${mod}'`);
    }

    const tags = read('src/components/attendance/m3eTags.ts');
    for (const tag of [
      'm3e-nav-rail',
      'm3e-nav-item',
      'm3e-nav-bar',
      'm3e-menu',
      'm3e-menu-item',
      'm3e-fab',
      'm3e-icon',
    ]) {
      expect(tags).toContain(`'${tag}'`);
    }
  });
});
