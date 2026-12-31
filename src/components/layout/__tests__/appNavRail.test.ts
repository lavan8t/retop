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
      'person_raised_hand',
    );
    expect(NAV_DESTINATIONS.find((d) => d.view === 'biometric')?.icon).toBe(
      'fingerprint',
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

describe('material nav source contract', () => {
  test('rail uses vanilla material factories without More or bottom category buttons and pairs with a bottom nav bar', () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    expect(source).toContain('createNavigationRail');
    expect(source).toContain('createNavigationBar');
    expect(source).toContain('createMenu');
    expect(source).toContain('MtrlFab');
    expect(source).toContain('MtrlIconButton');
    expect(source).toContain('aria-label="Primary navigation"');
    expect(source).not.toContain('nav-rail-category');
    expect(source).not.toContain('nav-rail-menu-trigger');
    expect(source).not.toContain('Tap to open VTOP');
    expect(source).toContain('bg-(--mtrl-sys-color-surface-container)');
    expect(source).not.toContain('m3e-');
  });

  test('expand toggle calls onToggleExpanded and desktop rail omits bottom VTOP categories', async () => {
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
    const rail = host.querySelector('aside#app-nav-rail')!;
    expect(rail).not.toBeNull();
    expect(rail.className).toContain('w-[220px]');
    expect(rail.textContent).not.toContain('Academics');
    expect(rail.textContent).not.toContain('More');
    const collapseBtn = host.querySelector(
      'button[aria-label="Collapse navigation"]',
    )!;
    expect(collapseBtn).not.toBeNull();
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
      host.querySelector('button[aria-label="Expand navigation"]'),
    ).not.toBeNull();
    expect(host.querySelector('aside#app-nav-rail')?.className).toContain(
      'w-[88px]',
    );

    await act(async () => root.unmount());
    host.remove();
  });

  test('bottom bar below md exposes brand-free nav items and VTOP menu trigger', async () => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(React.createElement(AppNavRail, railProps));
    });

    const bar = host.querySelector('nav#app-nav-bar')!;
    expect(bar).not.toBeNull();
    expect(bar.getAttribute('class')).toContain('md:hidden');
    expect(bar.querySelector('.nav-bar-menu-trigger')).not.toBeNull();

    await act(async () => root.unmount());
    host.remove();
  });

  test('brand wordmark returns to Home without exposing a VTOP switch', async () => {
    const source = read('src/components/layout/AppNavRail.tsx');
    expect(source).toContain('re');
    expect(source).not.toContain('Open native VTOP');
    expect(source).not.toContain('onVtop');
    expect(source).not.toContain('font-vtop');
    expect(source).not.toContain('<svg');
    expect(source).not.toContain('vitLogo.svg');
    expect(source).not.toContain('Tap to open VTOP');

    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    const navigated: string[] = [];
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(
        React.createElement(AppNavRail, {
          ...railProps,
          currentView: 'marks',
          onNavigate: (view) => {
            navigated.push(view);
          },
        }),
      );
    });
    expect(
      host.querySelector('button[aria-label="Open native VTOP"]'),
    ).toBeNull();
    await act(async () => {
      host
        .querySelector('button[aria-label="retop Home"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(navigated).toEqual(['dashboard']);
    await act(async () => root.unmount());
    host.remove();
  });

  test('single semester selector lives in TopBar left of profile button and not in AppNavRail', () => {
    const topBarSource = read('src/components/layout/TopBar.tsx');
    const railSource = read('src/components/layout/AppNavRail.tsx');
    expect(railSource).not.toContain('SemesterDropdown');
    expect(topBarSource).toContain('<SemesterDropdown');
    expect(topBarSource.indexOf('<SemesterDropdown')).toBeLessThan(
      topBarSource.indexOf('topbar-profile-btn'),
    );
  });

  test('rendered desktop rail mounts rail items cleanly without M3E custom tags', async () => {
    const markup = renderToStaticMarkup(
      React.createElement(AppNavRail, {
        ...railProps,
        currentView: 'attendance',
      }),
    );
    expect(markup).toContain('<aside id="app-nav-rail"');
    expect(markup).toContain('<nav id="app-nav-bar"');
    expect(markup).toContain('aria-label="Primary navigation"');
    expect(markup).not.toContain('<m3e-');
  });
});
