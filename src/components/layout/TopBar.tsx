import React from 'react';
import { QuickLink } from '../../types/vtop';
import { M3eIcon } from '../attendance/m3eTags';
import { getPageTitle } from './appShell';
import { useDataStore } from '../../store/dataStore';
import { isTypingEvent } from '../../utils/keyboard';
import { formatSyncAge } from '../../utils/formatting';

interface TopBarProps {
  currentView: string;
  contentTitle: string;
  handleLinkClick: (link: QuickLink) => void;
  setCurrentView: (view: any) => void;
  pinnedLinks: QuickLink[];
  onProfileClick?: () => void;
  showProfileMenu?: boolean;
  onSync?: () => void;
}

/**
 * Restored compact context bar: page title, sync-now and profile only.
 * The single semester selector lives in AppNavRail; search lives in its panel.
 */
export const TopBar: React.FC<TopBarProps> = ({
  currentView,
  contentTitle,
  handleLinkClick,
  setCurrentView,
  pinnedLinks,
  onProfileClick,
  showProfileMenu,
  onSync,
}) => {
  const { pageSyncTimes, status, isSyncing, user } = useDataStore();
  const [syncLabel, setSyncLabel] = React.useState(() =>
    formatSyncAge(pageSyncTimes[currentView]),
  );

  React.useEffect(() => {
    setSyncLabel(formatSyncAge(pageSyncTimes[currentView]));
  }, [currentView, pageSyncTimes]);

  const profileImg = user?.profileImgBase64;
  const profileInitials =
    (user?.name || user?.regNo || '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || '?';

  // Hotkey 0 is Home, 1-9 are pinned pages; never intercept typing.
  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingEvent(e)) return;
      if (e.key === '0') {
        e.preventDefault();
        setCurrentView('dashboard');
        return;
      }
      const num = parseInt(e.key);
      if (!isNaN(num) && num > 0 && num <= Math.min(pinnedLinks.length, 9)) {
        e.preventDefault();
        handleLinkClick(pinnedLinks[num - 1]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentView, pinnedLinks, handleLinkClick, setCurrentView]);

  return (
    <header
      aria-busy={status === 'Syncing...' || isSyncing}
      className="shrink-0 h-14 bg-(--bg-main) border-b border-(--border-dim) px-3 sm:px-4 flex items-center justify-between gap-3 pointer-events-auto"
    >
      <h1 className="text-sm sm:text-base font-expanded font-bold text-(--text-main) truncate min-w-0">
        {getPageTitle(currentView, contentTitle) || 'retop'}
      </h1>

      <div className="flex items-center gap-2 md:gap-4 shrink-0">
        <m3e-icon-button
          id="topbar-reload"
          aria-label="Reload current page"
          aria-busy={isSyncing}
          disabled={isSyncing}
          onClick={onSync}
          onMouseEnter={() =>
            setSyncLabel(
              formatSyncAge(useDataStore.getState().pageSyncTimes[currentView]),
            )
          }
        >
          <M3eIcon name="refresh" variant="rounded" />
        </m3e-icon-button>
        <m3e-tooltip for="topbar-reload">{syncLabel}</m3e-tooltip>
        <button
          type="button"
          aria-label="Toggle profile menu"
          aria-expanded={showProfileMenu}
          onClick={onProfileClick}
          className="min-h-11 min-w-11 flex items-center justify-center rounded-xl text-(--text-muted) hover:text-(--text-main) hover:bg-(--bg-highlight) focus-visible:ring-2 focus-visible:ring-(--accent-base) outline-none cursor-pointer"
        >
          {profileImg ? (
            <img
              src={profileImg}
              alt=""
              className="w-8 h-8 rounded-full bg-white px-0.5 object-contain"
            />
          ) : (
            <span className="w-8 h-8 rounded-full bg-(--bg-highlight) flex items-center justify-center text-xs font-medium text-(--accent-base)">
              {profileInitials}
            </span>
          )}
        </button>
      </div>
    </header>
  );
};
