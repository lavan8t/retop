import { afterEach, describe, expect, it } from 'bun:test';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { useAppStore } from '../../store/appStore';
import { LeaveRequestPage } from '../../pages/leave-request';
import { LateHourPage } from '../../pages/late-hour';
import { getActiveNavigationGuard } from '../navigationGuard';
import type { VTOPNetwork } from '../network';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement | undefined;
let root: Root | undefined;

const mockNetwork = {
  getLeaveInit: async () =>
    '<form id="LeaveRequestForm"><select id="leaveCode" name="leaveCode"><option value="HL">Home Leave</option></select></form>',
  getLeaveStatus: async () => [],
  getLeaveHistory: async () => [],
  getLateHourInit: async () =>
    '<select id="costCentreId"><option value="SCOPE">SCOPE</option></select>',
  getLateHourStatus: async () => [],
  getLateHourHistory: async () => [],
} as unknown as VTOPNetwork;

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  root = undefined;
  host = undefined;
  useAppStore.getState().clearLeaveDraft();
  useAppStore.getState().clearLateHourDraft();
});

async function mount(node: React.ReactElement) {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(node);
    await Promise.resolve();
  });
}

describe('form draft persistence and navigation guards', () => {
  it('preserves LeaveRequest draft across unmount/remount and arms guard even on Requests tab', async () => {
    useAppStore.getState().setLeaveDraft({
      activeTab: 'apply',
      visitingPlace: 'Chennai',
      reason: 'Family function',
    });

    await mount(
      React.createElement(LeaveRequestPage, { network: mockNetwork }),
    );
    expect(
      (host!.querySelector('input[placeholder*="City"]') as HTMLInputElement)
        ?.value,
    ).toBe('Chennai');
    expect(host!.querySelector('textarea')?.value).toBe('Family function');
    expect(getActiveNavigationGuard()).not.toBeNull();

    // Unmount (simulate leaving to another page) and remount on Requests tab.
    await act(async () => root!.unmount());
    root = undefined;
    useAppStore.getState().setLeaveDraft({ activeTab: 'requests' });

    await mount(
      React.createElement(LeaveRequestPage, { network: mockNetwork }),
    );
    expect(useAppStore.getState().leaveDraft.visitingPlace).toBe('Chennai');
    expect(useAppStore.getState().leaveDraft.reason).toBe('Family function');
    expect(getActiveNavigationGuard()).not.toBeNull();

    useAppStore.getState().clearLeaveDraft();
    expect(useAppStore.getState().leaveDraft.visitingPlace).toBe('');
  });

  it('preserves LateHour draft and cascading options across unmount/remount and arms guard', async () => {
    useAppStore.getState().setLateHourDraft({
      activeTab: 'apply',
      school: 'SCOPE',
      faculty: 'F1',
      facultyOpts: [{ value: 'F1', label: 'Dr. A. Menon' }],
      details: 'Capstone testing',
    });

    await mount(React.createElement(LateHourPage, { network: mockNetwork }));
    expect(
      (host!.querySelector('#lh-details') as HTMLInputElement)?.value,
    ).toBe('Capstone testing');
    expect(getActiveNavigationGuard()).not.toBeNull();

    await act(async () => root!.unmount());
    root = undefined;
    useAppStore.getState().setLateHourDraft({ activeTab: 'requests' });

    await mount(React.createElement(LateHourPage, { network: mockNetwork }));
    expect(useAppStore.getState().lateHourDraft.details).toBe(
      'Capstone testing',
    );
    expect(useAppStore.getState().lateHourDraft.facultyOpts).toHaveLength(1);
    expect(getActiveNavigationGuard()).not.toBeNull();

    useAppStore.getState().clearLateHourDraft();
    expect(useAppStore.getState().lateHourDraft.details).toBe('');
  });
});
