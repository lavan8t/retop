import React from 'react';
import { SettingTopicList } from './SettingTopicList';
import { SyncManager } from '../SyncManager';
import { MtrlButton } from '../mtrl';

interface DataStorageSectionProps {
  handleClearAllCache: () => void;
  clearStatus: string;
}

export const DataStorageSection: React.FC<DataStorageSectionProps> = ({
  handleClearAllCache,
  clearStatus,
}) => {
  return (
    <SettingTopicList title="Cache & Storage Management">
      <div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
              Clear All Portal Cache
            </span>
            <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
              Removes offline cached data for timetable, marks, attendance, and
              assignments
            </span>
          </div>
          <MtrlButton
            variant="filled"
            size="s"
            text="Clear Cache"
            onClick={handleClearAllCache}
          />
        </div>
      </div>

      {clearStatus && (
        <div>
          <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
            {clearStatus}
          </span>
        </div>
      )}

      <div>
        <div className="w-full">
          <span className="text-xs font-semibold uppercase font-expanded text-(--mtrl-sys-color-on-surface-variant) mb-2 block">
            Cached Endpoint Explorer
          </span>
          <SyncManager />
        </div>
      </div>
    </SettingTopicList>
  );
};
