import React from 'react';
import { SettingTopicList } from './SettingTopicList';
import { MtrlButton, MtrlCheckbox } from '../mtrl';

interface IcalOptions {
  includeTimetable: boolean;
  includeCalendar: boolean;
  includeEvents: boolean;
  includeExams: boolean;
}

interface SyncSectionProps {
  icalOptions: IcalOptions;
  setIcalOptions: React.Dispatch<React.SetStateAction<IcalOptions>>;
  handleExportICal: () => void;
  googleConnected: boolean;
  googleAccount: string;
  googleStatus: string;
  googleBusy: boolean;
  handleGoogleConnect: () => void;
  handleGoogleSync: () => void;
}

const checkboxClass =
  'min-h-12 flex items-center gap-3 px-3 rounded-xl bg-(--mtrl-sys-color-surface-container-high) cursor-pointer select-none';
const optionLabelClass =
  'text-xs font-semibold text-(--mtrl-sys-color-on-surface)';

export const SyncSection: React.FC<SyncSectionProps> = ({
  icalOptions,
  setIcalOptions,
  handleExportICal,
  googleConnected,
  googleAccount,
  googleStatus,
  googleBusy,
  handleGoogleConnect,
  handleGoogleSync,
}) => {
  const toggleOption = (key: keyof IcalOptions) => (checked: boolean) =>
    setIcalOptions((prev) => ({ ...prev, [key]: checked }));

  return (
    <SettingTopicList title="Calendar export & sync">
      <div>
        <div className="grid grid-cols-1 gap-2 w-full sm:grid-cols-2">
          <label className={checkboxClass}>
            <MtrlCheckbox
              checked={icalOptions.includeTimetable}
              onChange={toggleOption('includeTimetable')}
            />
            <span className={optionLabelClass}>
              Timetable (Classes &amp; Slots)
            </span>
          </label>
          <label className={checkboxClass}>
            <MtrlCheckbox
              checked={icalOptions.includeCalendar}
              onChange={toggleOption('includeCalendar')}
            />
            <span className={optionLabelClass}>Academic Calendar</span>
          </label>
          <label className={checkboxClass}>
            <MtrlCheckbox
              checked={icalOptions.includeExams}
              onChange={toggleOption('includeExams')}
            />
            <span className={optionLabelClass}>Exam Schedules</span>
          </label>
          <label className={checkboxClass}>
            <MtrlCheckbox
              checked={icalOptions.includeEvents}
              onChange={toggleOption('includeEvents')}
            />
            <span className={optionLabelClass}>University Events</span>
          </label>
        </div>
      </div>

      <div>
        <div className="flex flex-col gap-1 w-full">
          <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface)">
            {googleConnected
              ? googleAccount || 'Google account connected'
              : 'Google account not connected'}
          </span>
          {googleStatus && (
            <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
              {googleStatus}
            </span>
          )}
        </div>
      </div>

      <div>
        <div className="flex flex-wrap justify-end gap-2 w-full">
          <MtrlButton
            variant="filled"
            disabled={googleBusy}
            text={
              googleBusy
                ? 'Working…'
                : googleConnected
                  ? 'Sync to Google Calendar'
                  : 'Connect Google Account'
            }
            onClick={googleConnected ? handleGoogleSync : handleGoogleConnect}
          />
          <MtrlButton
            variant="tonal"
            text="Download .ics"
            onClick={handleExportICal}
          />
        </div>
      </div>
    </SettingTopicList>
  );
};
