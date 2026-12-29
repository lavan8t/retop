import React from 'react';
import { AppSettings } from '../../utils/settings-store';
import { SettingTopicList } from './SettingTopicList';
import { MtrlButtonGroup } from '../mtrl';
import { MaterialSwitch } from '../MaterialSwitch';

const TIMETABLE_MODES = [
  { label: 'Weekly View', text: 'Weekly View', value: 'weekly' },
  { label: 'Slot Grid', text: 'Slot Grid', value: 'slot' },
  { label: 'Consolidated', text: 'Consolidated', value: 'consolidated' },
  { label: 'Full Month', text: 'Full Month', value: 'fullMonth' },
] as const;

const TIME_FORMATS = [
  { label: '12h', text: '12h', value: '12h' },
  { label: 'AM/PM', text: 'AM/PM', value: '12h-ampm' },
  { label: '24h', text: '24h', value: '24h' },
] as const;

interface DefaultsSectionProps {
  settings: AppSettings;
  updateSetting: <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => void;
}

export const DefaultsSection: React.FC<DefaultsSectionProps> = ({
  settings,
  updateSetting,
}) => {
  return (
    <>
      <SettingTopicList title="Timetable View Mode">
        <div>
          <MtrlButtonGroup
            ariaLabel="Timetable view mode"
            size="s"
            variant="tonal"
            options={TIMETABLE_MODES}
            value={settings.timetableMode || 'weekly'}
            onChange={(val) => updateSetting('timetableMode', val as any)}
          />
        </div>
      </SettingTopicList>

      <SettingTopicList title="Default Launch View">
        <div>
          <div className="flex items-center justify-between gap-4 w-full">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Load retop on Login
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Automatically show retop dashboard instead of legacy{' '}
                <span className="font-vtop">VTOP</span> UI
              </span>
            </div>
            <MaterialSwitch
              selected={settings.defaultView === 'modern'}
              onChange={() => {
                const newVal =
                  settings.defaultView === 'modern' ? 'legacy' : 'modern';
                updateSetting('defaultView', newVal);
                if (newVal === 'legacy') {
                  sessionStorage.setItem('vtop-legacy-mode', 'true');
                } else {
                  sessionStorage.setItem('vtop-legacy-mode', 'false');
                }
              }}
            />
          </div>
        </div>
      </SettingTopicList>

      <SettingTopicList title="Display & Privacy Preferences">
        <div>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Time Format
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                How times are displayed across schedules and calendar
              </span>
            </div>
            <MtrlButtonGroup
              ariaLabel="Time format"
              size="s"
              variant="tonal"
              options={TIME_FORMATS}
              value={settings.timeFormat ?? '12h'}
              onChange={(val) => updateSetting('timeFormat', val as any)}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                Blur CGPA &amp; Credits
              </span>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Hide CGPA and credit totals on home dashboard for privacy
              </span>
            </div>
            <MaterialSwitch
              selected={settings.blurCgpa}
              onChange={() => updateSetting('blurCgpa', !settings.blurCgpa)}
            />
          </div>
        </div>
      </SettingTopicList>
    </>
  );
};
