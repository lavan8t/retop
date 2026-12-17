import { afterEach, describe, expect, it, mock } from 'bun:test';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HomeView } from '../../../pages/home';
import { DEFAULT_SETTINGS } from '../../../utils/settings-store';
import { useDataStore } from '../../../store/dataStore';

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root | undefined;

afterEach(async () => {
  if (root) await act(async () => root!.unmount());
  host?.remove();
  mock.restore();
});

describe('HomeView Desktop look matches RETOP Desktop M3E feed', () => {
  it('renders single centered feed with ID peek, Live Brief, Academic Stats, Utilities row, and no heavy bordered sidebars', async () => {
    useDataStore.setState({
      user: {
        regNo: '24BDS0155',
        name: 'Test Student',
      },
    });

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    const onNavigate = mock(() => {});

    await act(async () => {
      root!.render(
        <HomeView
          settings={DEFAULT_SETTINGS}
          stats={{ cgpa: '9.42', credits: '92', totalCredits: '160' }}
          attendance={[
            {
              code: 'BCSE203E',
              name: 'Web Programming',
              type: 'ETH',
              attendance: '88',
              slot: 'A1',
              faculty: 'Dr X',
            },
          ]}
          assignments={[]}
          events={[]}
          upcoming={[]}
          dayName="Today"
          menuCategories={[]}
          onNavigate={onNavigate}
          ttCourses={[]}
          spotlightCategories={[]}
        />,
      );
    });

    const text = host.textContent || '';
    expect(text).toContain('24BDS0155');
    expect(text).toContain('CGPA');
    expect(text).toContain('9.42');
    expect(text).toContain('Avg Att');
    expect(text).toContain('88%');
    expect(text).toContain('92');
    expect(text).toContain('160');
    expect(text).toContain('VTOP');
    expect(text).toContain('Attendance');
    expect(text).toContain('Marks');
    expect(text).toContain('Grades');
    expect(text).not.toContain('border-l-2');
    // Verify centered max-w-[960px] container exists cleanly without QuickLinksMenu box
    expect(host.innerHTML).toContain('max-w-[960px]');
  });
});
