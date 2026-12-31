import { beforeEach, describe, expect, it, mock } from 'bun:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { parseDASemesters } from '../../parsers/digital-assignments';
import { SemesterDropdown } from '../../components/ui/Dropdown';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const tiers: Record<string, any> = {};
mock.module('../storageAdapter', () => ({
  getStorageData: async (keys: string[]) =>
    Object.fromEntries(
      keys.filter((k) => tiers[k] !== undefined).map((k) => [k, tiers[k]]),
    ),
  setStorageData: async (data: Record<string, any>) => {
    Object.assign(tiers, data);
  },
  getAllStorageData: async () => ({ ...tiers }),
  removeStorageKeys: async (keys: string[]) => {
    keys.forEach((k) => delete tiers[k]);
  },
  clearAllStorage: async () => {
    for (const k of Object.keys(tiers)) delete tiers[k];
  },
}));

const { VTOPNetwork } = await import('../network');
const { MarksPage } = await import('../../pages/marks');

const ACCOUNT = '24BDS0155';

describe('semester selector & empty-state regressions', () => {
  beforeEach(() => {
    for (const k of Object.keys(tiers)) delete tiers[k];
    localStorage.clear();
    localStorage.setItem('retop_active_user', ACCOUNT);
  });

  it('parseDASemesters preserves the VTOP selected semester as isLatest', () => {
    const sems = parseDASemesters(`
      <select id="semesterSubId">
        <option value="VL20252601">Fall Semester 2025-26</option>
        <option value="VL20262701" selected>Fall Semester 2026-27</option>
      </select>
    `);
    expect(sems).toEqual([
      { id: 'VL20252601', label: 'Fall Semester 2025-26', isLatest: false },
      { id: 'VL20262701', label: 'Fall Semester 2026-27', isLatest: true },
    ]);
  });

  it('does not inject a synthetic option when selectedId is missing from semesters', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      await act(async () => {
        root.render(
          <SemesterDropdown
            semesters={[{ id: 'VL20262701', label: 'Fall Semester 2026-27' }]}
            selectedId="STALE_OLD_ID"
            onChange={() => {}}
          />,
        );
      });
      const input = host.querySelector(
        'input[role="combobox"]',
      ) as HTMLInputElement | null;
      expect(input).not.toBeNull();
      expect(input!.value).toBe('');
      expect(host.textContent).not.toContain('STALE_OLD_ID');
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });

  it('refetches poisoned empty marks_data_ cache entries instead of freezing empty forever', async () => {
    const cacheKey = `retop_cache_${ACCOUNT}_marks_data_VL20262701`;
    tiers[cacheKey] = { timestamp: Date.now(), data: [] };
    const network = new VTOPNetwork('csrf', ACCOUNT);
    const freshCourse = [
      {
        classNumber: '1',
        code: 'CSE1001',
        title: 'Fresh Course',
        type: 'TH',
        credits: '3',
        faculty: 'Dr. A',
        slot: 'A1',
        assessments: [],
      },
    ];
    const fetcher = mock(async () => freshCourse);

    const result = await network.fetchWithCache(
      'marks_data_VL20262701',
      fetcher as any,
      false,
      Infinity,
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(result).toEqual(freshCourse);
  });

  it('MarksPage picks isLatest when selectedSem is stale and drops late responses from an older semester', async () => {
    let resolveOld!: (v: any) => void;
    let resolveNew!: (v: any) => void;
    const oldPromise = new Promise((r) => {
      resolveOld = r;
    });
    const newPromise = new Promise((r) => {
      resolveNew = r;
    });

    const net = {
      getMarksView: async () => [],
      getStudentMarks: mock(async (sem: string) =>
        sem === 'OLD' ? oldPromise : newPromise,
      ),
    } as any;

    const semesters = [
      { id: 'OLD', label: 'Fall Semester 2025-26', isLatest: false },
      { id: 'NEW', label: 'Fall Semester 2026-27', isLatest: true },
    ];
    let selectedSem = 'STALE';
    const setSelectedSem = mock((s: string) => {
      selectedSem = s;
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    try {
      await act(async () => {
        root.render(
          <MarksPage
            network={net}
            semesters={semesters}
            setSemesters={() => {}}
            selectedSem="STALE"
            setSelectedSem={setSelectedSem}
            searchQuery=""
          />,
        );
      });
      expect(setSelectedSem).toHaveBeenCalledWith('NEW');
      expect(selectedSem).toBe('NEW');

      await act(async () => {
        root.render(
          <MarksPage
            network={net}
            semesters={semesters}
            setSemesters={() => {}}
            selectedSem="OLD"
            setSelectedSem={setSelectedSem}
            searchQuery=""
          />,
        );
      });
      await act(async () => {
        root.render(
          <MarksPage
            network={net}
            semesters={semesters}
            setSemesters={() => {}}
            selectedSem="NEW"
            setSelectedSem={setSelectedSem}
            searchQuery=""
          />,
        );
      });

      await act(async () => {
        resolveNew([
          {
            classNumber: '2',
            code: 'CSE2002',
            title: 'Current Sem Course',
            type: 'TH',
            credits: '3',
            faculty: 'Dr. B',
            slot: 'B1',
            assessments: [],
          },
        ]);
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(host.textContent).toContain('Current Sem Course');

      await act(async () => {
        resolveOld([]);
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(host.textContent).toContain('Current Sem Course');
      expect(host.textContent).not.toContain('No marks found');
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });
});
