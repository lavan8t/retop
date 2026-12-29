import { describe, expect, it, beforeEach, afterEach } from 'bun:test';
import {
  findLegacyTarget,
  getLegacyActivation,
  shouldRevealModernUI,
} from '../legacyNav';

let root: HTMLDivElement;

beforeEach(() => {
  root = document.createElement('div');
  document.body.appendChild(root);
});

afterEach(() => {
  root.remove();
});

describe('findLegacyTarget', () => {
  it('never matches #MG1 Academics collapse toggle when URL ends with /1 (e.g. Leave Request)', () => {
    root.innerHTML = `
      <nav id="top-hmenu-bar">
        <ul class="navbar-nav">
          <li class="nav-item">
            <a class="hmenuItem" data-bs-toggle="collapse" href="#MG1">Academics</a>
            <div id="MG1" class="collapse hmenubox">
              <a class="list-group-item" data-url="academics/common/StudentTimeTable">Time Table</a>
            </div>
          </li>
          <li class="nav-item">
            <a class="hmenuItem" data-bs-toggle="collapse" href="#MG12">Hostels</a>
            <div id="MG12" class="collapse hmenubox">
              <a class="list-group-item" data-url="hostels/student/leave/1">Leave Request</a>
              <a class="list-group-item" data-url="hostels/late/hour/student/request/1">Late Hour Request</a>
            </div>
          </li>
        </ul>
      </nav>
    `;

    const leaveTarget = findLegacyTarget(
      'Leave Request',
      'hostels/student/leave/1',
      document,
    );
    expect(leaveTarget).not.toBeNull();
    expect(leaveTarget?.getAttribute('data-url')).toBe(
      'hostels/student/leave/1',
    );
    expect(leaveTarget?.textContent?.trim()).toBe('Leave Request');

    const lateTarget = findLegacyTarget(
      'Late Hour Request',
      'hostels/late/hour/student/request/1',
      document,
    );
    expect(lateTarget).not.toBeNull();
    expect(lateTarget?.getAttribute('data-url')).toBe(
      'hostels/late/hour/student/request/1',
    );
  });

  it('skips Bootstrap 5 accordion collapse buttons and container <li> elements', () => {
    root.innerHTML = `
      <div id="expandedSideBar">
        <div id="accordianMenuHead_1001">
          <div class="accordion-item">
            <div class="accordion-header">
              <button class="accordion-button" data-bs-toggle="collapse" data-bs-target="#collapse_1">Academics</button>
            </div>
            <div id="collapse_1" class="accordion-collapse">
              <ul>
                <li><a data-url="academics/common/StudentAttendance">Class Attendance</a></li>
              </ul>
            </div>
          </div>
          <div class="accordion-item">
            <div class="accordion-header">
              <button class="accordion-button" data-bs-toggle="collapse" data-bs-target="#collapse_12">Hostels</button>
            </div>
            <div id="collapse_12" class="accordion-collapse">
              <ul>
                <li><a data-url="hostels/student/leave/1">Leave Request</a></li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    `;

    const target = findLegacyTarget(
      'Leave Request',
      'hostels/student/leave/1',
      document,
    );
    expect(target?.tagName).toBe('A');
    expect(target?.getAttribute('data-url')).toBe('hostels/student/leave/1');
  });

  it('falls back to exact text match when path differs without clicking #MG1', () => {
    root.innerHTML = `
      <nav id="top-hmenu-bar">
        <a class="hmenuItem" href="#MG1">Academics</a>
        <div id="MG12">
          <a data-url="hostels/v2/leave/1">Leave Request</a>
        </div>
      </nav>
    `;

    const target = findLegacyTarget(
      'Leave Request',
      'hostels/student/leave/1',
      document,
    );
    expect(target?.getAttribute('data-url')).toBe('hostels/v2/leave/1');
  });

  it('supports onclick legacy calls and trailing non-numeric URL segments', () => {
    root.innerHTML = `
      <div id="sidePanel">
        <a href="#MG1">Academics</a>
        <a onclick="ajaxB5Call('academics/common/StudentCoursePage', 'id=1')">Course Page</a>
      </div>
    `;

    const target = findLegacyTarget(
      'Course Page Consolidated',
      'academics/common/StudentCoursePage',
      document,
    );
    expect(target?.textContent?.trim()).toBe('Course Page');
  });
});

describe('getLegacyActivation', () => {
  it('clicks a javascript:void(0) target so VTOP data-url handler runs', () => {
    root.innerHTML = `
      <nav id="top-hmenu-bar">
        <a class="hmenuItem" data-bs-toggle="collapse" href="#MG1">Academics</a>
        <div id="MG1" class="collapse hmenubox">
          <a data-url="academics/common/StudentTimeTable" href="javascript:void(0);">Time Table</a>
        </div>
      </nav>
    `;

    const target = findLegacyTarget(
      'Time Table',
      'academics/common/StudentTimeTable',
      document,
    );
    expect(target?.textContent?.trim()).toBe('Time Table');
    expect(getLegacyActivation(target!)).toEqual({
      kind: 'click',
      selector:
        '[data-url="academics/common/StudentTimeTable"][href="javascript:void(0);"]',
    });
    // The selector resolves in the page's main world to the same anchor,
    // without triggering a javascript:-URL CSP violation from the extension.
    expect(
      document.querySelector((getLegacyActivation(target!) as any).selector),
    ).toBe(target);
  });

  it('keeps executing real legacy JS calls and plain onclick targets', () => {
    const codeAnchor = document.createElement('a');
    codeAnchor.setAttribute('href', "javascript:ajaxB5Call('x','y')");
    expect(getLegacyActivation(codeAnchor)).toEqual({
      kind: 'code',
      code: "ajaxB5Call('x','y')",
    });

    const onclickAnchor = document.createElement('a');
    onclickAnchor.setAttribute('onclick', "ajaxCall('a','b')");
    expect(getLegacyActivation(onclickAnchor)).toEqual({
      kind: 'code',
      code: "ajaxCall('a','b')",
    });

    const plain = document.createElement('a');
    plain.setAttribute('href', '/vtop/content');
    expect(getLegacyActivation(plain)).toEqual({
      kind: 'click',
      selector: '[href="/vtop/content"]',
    });
  });
});

describe('shouldRevealModernUI', () => {
  it('never re-shows retop on a forced legacy navigation', () => {
    expect(shouldRevealModernUI(false, 'timetable', true)).toBe(false);
    expect(shouldRevealModernUI(false, 'content', true)).toBe(false);
  });

  it('still re-shows retop for ordinary retop destinations only', () => {
    expect(shouldRevealModernUI(false, 'timetable', false)).toBe(true);
    expect(shouldRevealModernUI(true, 'timetable', false)).toBe(false);
    expect(shouldRevealModernUI(false, 'content', false)).toBe(false);
  });
});
