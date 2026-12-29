import React from 'react';
import {
  AppSettings,
  getMaterialThemeColor,
  getMaterialOnThemeColor,
} from '../../utils/settings-store';
import { SettingTopicList } from './SettingTopicList';
import { ColorCirclePicker } from './ColorCirclePicker';
import { SettingsDropdown } from '../ui/Dropdown';
import { MaterialSwitch } from '../MaterialSwitch';
import { useIsDark } from '../../hooks/useTheme';
import { MtrlButtonGroup, MtrlIcon } from '../mtrl';

const THEME_MODES = [
  { value: 'light', label: 'Light', text: 'Light', icon: 'light_mode' },
  { value: 'dark', label: 'Dark', text: 'Dark', icon: 'dark_mode' },
  { value: 'auto', label: 'System', text: 'System', icon: 'computer' },
] as const;

interface AppearanceSectionProps {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => void;
  handleThemeChange: (
    e: any,
    targetMode: 'light' | 'dark' | 'amoled' | 'auto',
  ) => void;
  COLORS: { id: string; hex: string; label: string }[];
}

export const AppearanceSection: React.FC<AppearanceSectionProps> = ({
  settings,
  updateSetting,
  handleThemeChange,
  COLORS,
}) => {
  const isDark = useIsDark();

  const activeClassKey = settings.calendarClassColor;
  const activeEventKey = settings.calendarEventColor;

  const dummyClassBg = getMaterialThemeColor(activeClassKey, isDark);
  const dummyClassFg = getMaterialOnThemeColor(activeClassKey, isDark);
  const dummyEventBg = getMaterialThemeColor(activeEventKey, isDark);
  const dummyEventFg = getMaterialOnThemeColor(activeEventKey, isDark);

  const activeThemeMode =
    settings.themeMode === 'amoled' ? 'dark' : settings.themeMode;

  return (
    <>
      <SettingTopicList title="Theme & Color Scheme">
        <div>
          <MtrlButtonGroup
            ariaLabel="Color scheme"
            size="m"
            variant="tonal"
            options={THEME_MODES}
            value={activeThemeMode}
            onChange={(mode) => handleThemeChange(null, mode)}
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Use Pure Black
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Deeper black background for the dark theme
              </span>
            </div>
            <MaterialSwitch
              selected={settings.themeMode === 'amoled' || settings.pureBlack}
              disabled={settings.themeMode === 'light'}
              onChange={(checked) => {
                updateSetting('pureBlack', checked);
                if (
                  settings.themeMode === 'dark' ||
                  settings.themeMode === 'amoled'
                ) {
                  handleThemeChange(null, checked ? 'amoled' : 'dark');
                }
              }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Apply theme to classic <span className="font-vtop">VTOP</span>
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Match the legacy portal to your theme
              </span>
            </div>
            <MaterialSwitch
              selected={settings.vtopThemeMode !== 'none'}
              onChange={(checked) =>
                updateSetting('vtopThemeMode', checked ? 'same' : 'none')
              }
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Accent Color
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Select primary accent color across retop
              </span>
            </div>
            <ColorCirclePicker
              colors={COLORS}
              value={settings.accentColor}
              onChange={(id) => updateSetting('accentColor', id as any)}
              label="Accent color"
            />
          </div>
        </div>
      </SettingTopicList>

      <SettingTopicList title="Calendar Card Theme Colors">
        <div>
          <div className="flex flex-col gap-2 rounded-xl overflow-hidden w-full max-w-md bg-(--mtrl-sys-color-surface) p-3">
            <div
              className="flex flex-col p-3 rounded-xl transition-colors"
              style={{
                backgroundColor: dummyClassBg,
                color: dummyClassFg,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <span className="text-xs font-semibold shrink-0">08:00</span>
                  <span className="text-sm font-semibold truncate">
                    Operating Systems
                  </span>
                </div>
                <span className="text-xs font-semibold shrink-0 flex items-center gap-1 opacity-90">
                  <MtrlIcon name="location_on" className="text-[12px]" />
                  SJT 412
                </span>
              </div>
            </div>

            <div
              className="flex flex-col p-3 rounded-xl transition-colors"
              style={{
                backgroundColor: dummyEventBg,
                color: dummyEventFg,
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-sm font-semibold leading-tight flex-1">
                  Do Good Hackathon
                </span>
                <span className="shrink-0 text-xs font-semibold opacity-80 text-right">
                  The Club
                </span>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Classes Color
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Theme tone for timetable class cards
              </span>
            </div>
            <ColorCirclePicker
              colors={COLORS}
              value={settings.calendarClassColor}
              onChange={(id) => updateSetting('calendarClassColor', id as any)}
              label="Classes color"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Events Color
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Theme tone for event &amp; custom cards
              </span>
            </div>
            <ColorCirclePicker
              colors={COLORS}
              value={settings.calendarEventColor}
              onChange={(id) => updateSetting('calendarEventColor', id as any)}
              label="Events color"
            />
          </div>
        </div>
      </SettingTopicList>

      <SettingTopicList title="Font Scaling & Weight">
        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Font Size
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Scale text size across retop
              </span>
            </div>
            <div className="w-48 shrink-0">
              <SettingsDropdown
                options={[
                  { label: '80% (Compact)', value: 80 },
                  { label: '90% (Small)', value: 90 },
                  { label: '100% (Default)', value: 100 },
                  { label: '110% (Large)', value: 110 },
                  { label: '120% (Extra Large)', value: 120 },
                  { label: '130% (Huge)', value: 130 },
                ]}
                value={settings.fontScale ?? 100}
                onChange={(val) => {
                  updateSetting('fontScale', val);
                  document.documentElement.style.fontSize = `${val}%`;
                }}
              />
            </div>
          </div>
        </div>
      </SettingTopicList>
    </>
  );
};
