import { useEffect, useState } from 'react';
import { AppSettings } from '../utils/settings-store';
import { clearCache } from '../utils/cache';
import { MtrlIcon, MtrlIconButton } from '../components/mtrl';

import { downloadICalFile } from '../utils/ical-export';
import { buildCalendarDrafts } from '../utils/google-calendar';
import { useDataStore } from '../store/dataStore';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { currentCampus } from '../utils/campus';

import { AppearanceSection } from '../components/settings/AppearanceSection';
import { DefaultsSection } from '../components/settings/DefaultsSection';
import { SyncSection } from '../components/settings/SyncSection';
import { DataStorageSection } from '../components/settings/DataStorageSection';
import { AboutSection } from '../components/settings/AboutSection';

interface SettingsPageProps {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => void;
  network?: any;
}

const CATEGORIES = [
  {
    id: 'appearance',
    label: 'Appearance',
    description: 'Theme, colour and format preferences',
    iconName: 'palette',
    iconBg: '#E9D5FF',
    iconFg: '#6B21A8',
    brandMark: false,
  },
  {
    id: 'preferences',
    label: 'Preferences',
    description: 'Timetable, launch view and privacy',
    iconName: 'tune',
    iconBg: '#A1C9FF',
    iconFg: '#04409F',
    brandMark: false,
  },
  {
    id: 'syncData',
    label: 'Sync & Data',
    description: 'Calendar export, Google sync and storage',
    iconName: 'sync',
    iconBg: '#80DA88',
    iconFg: '#00522C',
    brandMark: false,
  },
  {
    id: 'about',
    label: 'About',
    description: 'Version, links and project info',
    iconName: 'info',
    iconBg: '#A1C9FF',
    iconFg: '#04409F',
    brandMark: true,
  },
] as const;

type CategoryId = (typeof CATEGORIES)[number]['id'];

const COLORS = [
  { id: 'blue', hex: '#1B5299', label: 'Blue' },
  { id: 'red', hex: '#C01221', label: 'Red' },
  { id: 'green', hex: '#0F5223', label: 'Green' },
  { id: 'purple', hex: '#7D00B8', label: 'Purple' },
  { id: 'yellow', hex: '#F5B300', label: 'Yellow' },
  { id: 'grey', hex: '#808080', label: 'Monochrome' },
];

export function SettingsPage({ settings, updateSetting }: SettingsPageProps) {
  const [activeCategory, setActiveCategory] =
    useState<CategoryId>('appearance');
  const [mobileSelectedCategory, setMobileSelectedCategory] =
    useState<CategoryId | null>(null);
  const [clearStatus, setClearStatus] = useState<string>('');

  const [icalOptions, setIcalOptions] = useState({
    includeTimetable: true,
    includeCalendar: true,
    includeEvents: true,
    includeExams: true,
  });

  const [googleStatus, setGoogleStatus] = useState('');
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [googleAccount, setGoogleAccount] = useState('');

  useEffect(() => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    chrome.runtime
      .sendMessage({ action: 'GOOGLE_CALENDAR_STATUS' })
      .then((res: any) => {
        setGoogleConnected(Boolean(res?.connected));
        setGoogleAccount(String(res?.account || ''));
      })
      .catch(() => {});
  }, []);

  const currentRegNo = (() => {
    const { user } = useDataStore.getState();
    return user?.regNo && user.regNo !== '...' ? user.regNo : '';
  })();

  const handleExportICal = () => {
    const { ttCourses, calGridData, examGroups, events } =
      useDataStore.getState();
    downloadICalFile({
      courses: ttCourses,
      calGridData,
      examGroups,
      events,
      includeTimetable: icalOptions.includeTimetable,
      includeCalendar: icalOptions.includeCalendar,
      includeEvents: icalOptions.includeEvents,
      includeExams: icalOptions.includeExams,
    });
  };

  const handleGoogleSync = async () => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      setGoogleStatus(
        'Google Calendar sync needs the browser extension — it is not available in the offline app.',
      );
      return;
    }
    if (!currentRegNo) {
      setGoogleStatus(
        'Sign in to VTOP first — the calendar is named after your registration number.',
      );
      return;
    }

    setGoogleBusy(true);
    setGoogleStatus('Syncing your schedule…');
    try {
      const { ttCourses, calGridData, examGroups } = useDataStore.getState();
      const drafts = buildCalendarDrafts({
        courses: ttCourses,
        calGridData,
        examGroups,
      });
      const res: any = await chrome.runtime.sendMessage({
        action: 'GOOGLE_CALENDAR_SYNC',
        regNo: currentRegNo,
        drafts,
      });

      if (res?.success) {
        setGoogleStatus(
          res.changed
            ? `Synced ${res.total} events to your primary Google Calendar — ${res.created} new, ${res.updated} updated, ${res.removed} removed.`
            : `Your schedule is already up to date (${res.total} events).`,
        );
      } else {
        setGoogleStatus(res?.error || 'Google Calendar sync failed.');
      }
    } catch (e: any) {
      setGoogleStatus(e?.message || String(e));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleGoogleConnect = async () => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      setGoogleStatus('Google sign-in needs the browser extension.');
      return;
    }
    setGoogleBusy(true);
    setGoogleStatus('Connecting to Google…');
    try {
      const res: any = await chrome.runtime.sendMessage({
        action: 'GOOGLE_CALENDAR_CONNECT',
      });
      if (res?.success) {
        setGoogleConnected(true);
        setGoogleAccount(String(res.account || ''));
        setGoogleStatus(
          'Connected. Classes and exams sync to Google Calendar.',
        );
      } else {
        setGoogleStatus(res?.error || 'Google sign-in failed.');
      }
    } catch (e: any) {
      setGoogleStatus(e?.message || String(e));
    } finally {
      setGoogleBusy(false);
    }
  };

  const handleClearAllCache = async () => {
    const confirmed = await showAlertDialog({
      title: 'Clear portal cache?',
      message:
        'This removes offline cached data for timetable, marks, attendance, and assignments.',
      confirmText: 'Clear Cache',
      cancelText: 'Cancel',
      variant: 'error',
    });
    if (!confirmed) return;
    try {
      const { user } = useDataStore.getState();
      const currentRegNo =
        user?.regNo && user.regNo !== '...' ? user.regNo : undefined;
      await clearCache(currentRegNo);
      setClearStatus('Account cache cleared successfully!');
      setTimeout(() => setClearStatus(''), 3000);
    } catch (e) {
      setClearStatus('Failed to clear account cache.');
    }
  };

  const handleThemeChange = (
    _e: any,
    targetMode: 'light' | 'dark' | 'amoled' | 'auto',
  ) => {
    updateSetting('themeMode', targetMode as any);
  };

  const renderSectionContent = (categoryId: CategoryId) => {
    switch (categoryId) {
      case 'appearance':
        return (
          <AppearanceSection
            settings={settings}
            updateSetting={updateSetting}
            handleThemeChange={handleThemeChange}
            COLORS={COLORS}
          />
        );
      case 'preferences':
        return (
          <DefaultsSection settings={settings} updateSetting={updateSetting} />
        );
      case 'syncData':
        return (
          <>
            <SyncSection
              icalOptions={icalOptions}
              setIcalOptions={setIcalOptions}
              handleExportICal={handleExportICal}
              googleConnected={googleConnected}
              googleAccount={googleAccount}
              googleStatus={googleStatus}
              googleBusy={googleBusy}
              handleGoogleConnect={handleGoogleConnect}
              handleGoogleSync={handleGoogleSync}
            />
            <DataStorageSection
              handleClearAllCache={handleClearAllCache}
              clearStatus={clearStatus}
            />
          </>
        );
      case 'about':
        return <AboutSection />;
      default:
        return null;
    }
  };

  const currentMobileCatObj = CATEGORIES.find(
    (c) => c.id === mobileSelectedCategory,
  );
  const { user, stats } = useDataStore();
  const displayName =
    user?.name && user.name !== 'Student'
      ? user.name
      : user?.regNo || 'Account';
  const accountInitials = (displayName || 'A')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('');

  const accountHero = (
    <div className="flex flex-col items-center text-center gap-3 py-5 px-4 rounded-3xl bg-(--mtrl-sys-color-surface-container)">
      <div className="w-20 h-20 rounded-full overflow-hidden bg-white flex items-start justify-center shrink-0">
        {user?.profileImgBase64 ? (
          <img
            src={user.profileImgBase64}
            alt={displayName}
            className={
              currentCampus() !== 'vitap'
                ? 'h-full w-[80%] object-cover object-top'
                : 'w-full h-full object-cover object-top'
            }
          />
        ) : (
          <span className="text-xl font-bold text-(--mtrl-sys-color-on-surface-variant)">
            {accountInitials}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-lg font-semibold font-expanded text-(--mtrl-sys-color-on-surface) leading-tight truncate">
          {displayName}
        </p>
        {user?.regNo && user.regNo !== '...' && (
          <p className="text-xs tracking-wider text-(--mtrl-sys-color-on-surface-variant) mt-1">
            {user.regNo}
          </p>
        )}
      </div>
      {stats?.cgpa && stats.cgpa !== '...' && (
        <div className="flex items-center gap-6 pt-1">
          <div className="flex flex-col items-center">
            <span className="text-base font-bold text-(--mtrl-sys-color-on-surface)">
              {stats.cgpa}
            </span>
            <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
              CGPA
            </span>
          </div>
          {stats?.credits && stats.credits !== '...' && (
            <div className="flex flex-col items-center">
              <span className="text-base font-bold text-(--mtrl-sys-color-on-surface)">
                {stats.credits}
              </span>
              <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
                Credits
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const renderCategoryBadge = (cat: (typeof CATEGORIES)[number]) => (
    <span
      className="w-[38px] h-[38px] rounded-full flex items-center justify-center shrink-0"
      style={{ backgroundColor: cat.iconBg, color: cat.iconFg }}
    >
      {cat.brandMark ? (
        <span className="font-expanded font-black italic lowercase text-[15px] leading-none flex items-end">
          re
          <span
            className="w-1.5 h-1.5 rounded-full mb-0.5 -ml-0.5"
            style={{ backgroundColor: cat.iconFg }}
          />
        </span>
      ) : (
        <MtrlIcon name={cat.iconName} className="text-[20px]" />
      )}
    </span>
  );

  return (
    <div className="h-full w-full flex flex-col md:flex-row gap-6 lg:gap-8 py-3 px-4 md:px-6 lg:px-8 overflow-y-auto md:overflow-hidden bg-(--bg-main) text-(--text-main) relative custom-scrollbar">
      {/* MOBILE DRILL-DOWN (< md) */}
      <div className="flex md:hidden flex-col gap-4 w-full min-h-0 pb-24">
        {!mobileSelectedCategory ? (
          <>
            {accountHero}
            <nav
              aria-label="Settings sections"
              className="flex flex-col gap-[2px] w-full"
            >
              {CATEGORIES.map((cat, idx) => {
                const shape =
                  idx === 0
                    ? 'rounded-t-2xl rounded-b-[4px]'
                    : idx === CATEGORIES.length - 1
                      ? 'rounded-t-[4px] rounded-b-2xl'
                      : 'rounded-[4px]';
                return (
                  <button
                    key={cat.id}
                    onClick={() => {
                      setActiveCategory(cat.id);
                      setMobileSelectedCategory(cat.id);
                    }}
                    className={`w-full flex items-center gap-3.5 min-h-14 px-4 py-3 ${shape} text-left border-0 bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-high) outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) transition-colors cursor-pointer`}
                  >
                    {renderCategoryBadge(cat)}
                    <span className="flex flex-col gap-0.5 flex-1 min-w-0">
                      <span className="font-expanded font-semibold text-sm leading-tight">
                        {cat.label}
                      </span>
                      <span className="text-xs text-(--mtrl-sys-color-on-surface-variant) leading-snug truncate">
                        {cat.description}
                      </span>
                    </span>
                    <MtrlIcon
                      name="chevron_right"
                      className="text-[18px] text-(--mtrl-sys-color-on-surface-variant) shrink-0"
                    />
                  </button>
                );
              })}
            </nav>
          </>
        ) : (
          <div className="flex flex-col gap-4 w-full">
            <div className="flex items-center gap-2 pb-3 border-b border-(--border-dim)">
              <MtrlIconButton
                icon="arrow_back"
                size="s"
                variant="standard"
                ariaLabel="Back to settings"
                onClick={() => setMobileSelectedCategory(null)}
              />
              <div className="flex flex-col min-w-0 flex-1">
                <h2 className="text-base font-expanded font-semibold text-(--text-main) leading-tight truncate">
                  {currentMobileCatObj?.label}
                </h2>
                <span className="text-xs text-(--text-muted) leading-snug truncate">
                  {currentMobileCatObj?.description}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-6 pt-1">
              {renderSectionContent(mobileSelectedCategory)}
            </div>
          </div>
        )}
      </div>

      {/* DESKTOP LIST-DETAIL (>= md) — Account hero + pastel grouped rows */}
      <div className="hidden md:flex w-full flex-1 flex-row gap-6 lg:gap-10 min-h-0 overflow-hidden h-full max-w-6xl mx-auto">
        <div className="w-72 lg:w-80 shrink-0 flex flex-col gap-4 h-fit overflow-y-auto scrollbar-none pb-6 pr-1">
          {accountHero}
          <nav
            aria-label="Settings sections"
            className="flex flex-col gap-[2px] w-full"
          >
            {CATEGORIES.map((cat, idx) => {
              const isSelected = activeCategory === cat.id;
              const shape =
                idx === 0
                  ? 'rounded-t-2xl rounded-b-[4px]'
                  : idx === CATEGORIES.length - 1
                    ? 'rounded-t-[4px] rounded-b-2xl'
                    : 'rounded-[4px]';
              return (
                <button
                  key={cat.id}
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`w-full flex items-center gap-3.5 min-h-14 px-4 py-3 ${shape} text-left border-0 outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                      : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-high)'
                  }`}
                >
                  {renderCategoryBadge(cat)}
                  <span className="flex flex-col gap-0.5 flex-1 min-w-0">
                    <span
                      className={`font-expanded text-sm leading-tight ${
                        isSelected ? 'font-bold' : 'font-semibold'
                      }`}
                    >
                      {cat.label}
                    </span>
                    <span
                      className={`text-xs leading-snug truncate ${
                        isSelected
                          ? 'opacity-80'
                          : 'text-(--mtrl-sys-color-on-surface-variant)'
                      }`}
                    >
                      {cat.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex-1 min-w-0 h-full overflow-y-auto custom-scrollbar pb-24 md:pb-12 pr-2">
          <div className="flex flex-col gap-6 max-w-3xl">
            {renderSectionContent(activeCategory)}
          </div>
        </div>
      </div>
    </div>
  );
}

export default SettingsPage;
