import React, { useState, useRef, useEffect } from 'react';
import { MtrlButton, MtrlIcon } from './mtrl';
import { QuickLink } from '../types/vtop';
import { fixBase64Image } from '../parsers/profile';
import { showAlertDialog } from './ui/AlertDialog';
import { isTypingEvent } from '../utils/keyboard';
import { currentCampus } from '../utils/campus';
import { createBackupJson, importBackupFromText } from '../utils/backupImport';

interface ProfileMenuProps {
  userName: string;
  userRegNo: string;
  userProfileImg?: string;
  onNavigate: (link: QuickLink) => void;
  onLogout: () => void;
  onClose: () => void;
}

const isUsableName = (name: string, regNo: string): boolean => {
  const trimmed = name.trim();
  if (!trimmed) return false;
  if (trimmed.toLowerCase() === 'student') return false;
  if (regNo && trimmed.toUpperCase() === regNo.trim().toUpperCase())
    return false;
  return true;
};

export const ProfileMenu: React.FC<ProfileMenuProps> = ({
  userName,
  userRegNo,
  userProfileImg,
  onNavigate,
  onLogout,
  onClose,
}) => {
  const [showLogoutDialog, setShowLogoutDialog] = useState(false);

  const cleanRegNo = (userRegNo || '').trim();
  const hasRealName = isUsableName(userName || '', cleanRegNo);
  const displayName = hasRealName
    ? userName.trim()
    : cleanRegNo && cleanRegNo !== '...'
      ? cleanRegNo
      : 'Student';
  const showRegSubtext = Boolean(
    hasRealName && cleanRegNo && cleanRegNo !== '...',
  );
  const photoSrc = cleanRegNo !== '...' ? fixBase64Image(userProfileImg) : '';

  const handleExportBackup = async () => {
    try {
      const json = await createBackupJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `retop_backup_${cleanRegNo || 'data'}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showAlertDialog({
        title: 'Export Error',
        message:
          err instanceof Error ? err.message : 'Could not export a backup.',
      });
    }
  };

  const handleImportBackup = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e: any) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        await importBackupFromText(await file.text());
        window.location.reload();
      } catch (err) {
        showAlertDialog({
          title: 'Import Error',
          message: err instanceof Error ? err.message : 'Invalid backup file.',
        });
      }
    };
    input.click();
  };

  const mainItems = [
    {
      title: 'Profile',
      targetTitle: 'Student Profile All View',
      iconName: 'account_circle',
      url: 'studentsRecord/StudentProfileAllView',
      cat: 'Profile',
    },
    {
      title: 'Bank Info',
      targetTitle: 'Student Bank Info',
      iconName: 'credit_card',
      url: 'fees/StudentBankInfo',
      cat: 'Profile',
    },
    {
      title: 'Login ID',
      targetTitle: 'Update Loginid',
      iconName: 'manage_accounts',
      url: 'user/updateLoginId',
      cat: 'Settings',
    },
    {
      title: 'Password',
      targetTitle: 'Change Password',
      iconName: 'key',
      url: 'user/changePassword',
      cat: 'Settings',
    },
    {
      title: 'Backup Codes',
      targetTitle: 'Backup Codes',
      iconName: 'filter_none',
      url: 'user/backupCodes',
      cat: 'Settings',
    },
    ...(currentCampus() === 'vitap'
      ? [
          {
            title: 'Biometric Log',
            targetTitle: 'Biometric Log',
            iconName: 'fingerprint',
            url: 'academics/biometriclogdisplay',
            cat: 'Academics',
          },
        ]
      : []),
  ];

  const [focusedIndex, setFocusedIndex] = useState(-1);

  const isOffline =
    typeof window !== 'undefined' && Boolean((window as any).__RETOP_OFFLINE__);
  const bottomActionsCount = isOffline ? 4 : 2;
  const totalItems = mainItems.length + bottomActionsCount;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingEvent(e)) return;

      if (showLogoutDialog) {
        if (e.key === 'Escape') {
          e.preventDefault();
          setShowLogoutDialog(false);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev + 1) % totalItems);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setFocusedIndex((prev) => (prev - 1 + totalItems) % totalItems);
      } else if ((e.key === 'Enter' || e.key === ' ') && focusedIndex >= 0) {
        e.preventDefault();
        if (focusedIndex < mainItems.length) {
          const item = mainItems[focusedIndex];
          onNavigate({
            title: item.targetTitle || item.title,
            url: item.url,
            category: item.cat,
          });
          onClose();
        } else {
          const bottomIdx = focusedIndex - mainItems.length;
          if (bottomIdx === 0) {
            onNavigate({
              title: 'Settings',
              url: '#settings',
              category: 'System',
            });
            onClose();
          } else if (isOffline && bottomIdx === 1) {
            void handleExportBackup();
          } else if (isOffline && bottomIdx === 2) {
            handleImportBackup();
          } else {
            setShowLogoutDialog(true);
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    onClose,
    showLogoutDialog,
    focusedIndex,
    totalItems,
    mainItems,
    onNavigate,
    isOffline,
  ]);

  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const rootNode = menuRef.current?.getRootNode?.() ?? document;
    const handleClickOutside = (e: Event) => {
      const event = e as MouseEvent;
      const target = event.target as Node | null;
      const path = event.composedPath
        ? event.composedPath()
        : target
          ? [target]
          : [];
      // Inside a closed shadow root, document-level listeners see #retop-host
      // instead of the clicked button and would close the menu before onClick.
      if (rootNode instanceof ShadowRoot && target === rootNode.host) {
        return;
      }
      const onTrigger = path.some(
        (node) =>
          node instanceof Element &&
          typeof node.closest === 'function' &&
          !!node.closest(
            '#topbar-profile-btn, [data-profile-trigger], [aria-label="Toggle profile menu"]',
          ),
      );
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        !path.includes(menuRef.current) &&
        !onTrigger
      ) {
        onClose();
      }
    };

    rootNode.addEventListener('mousedown', handleClickOutside, true);
    if (rootNode !== document) {
      document.addEventListener('mousedown', handleClickOutside, true);
    }
    return () => {
      rootNode.removeEventListener('mousedown', handleClickOutside, true);
      if (rootNode !== document) {
        document.removeEventListener('mousedown', handleClickOutside, true);
      }
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Account menu"
      style={{
        position: 'fixed',
        top: '58px',
        right: '12px',
        left: 'auto',
        width: '240px',
        transformOrigin: 'right top',
      }}
      className="mtrl-menu mtrl-menu--vertical mtrl-menu--visible z-9999 rounded-[18px] p-1.5 bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface) shadow-xl"
    >
      {/* Profile Identity Header */}
      <div className="flex flex-row items-center gap-2.5 px-2 py-1.5 mb-1 rounded-[12px] bg-(--mtrl-sys-color-surface-container)">
        <div className="w-8 h-8 rounded-full overflow-hidden bg-white shrink-0 flex items-start justify-center">
          {photoSrc ? (
            <img
              src={photoSrc}
              className={
                currentCampus() !== 'vitap'
                  ? 'h-full w-[80%] object-cover object-top'
                  : 'w-full h-full object-cover object-top'
              }
              alt={displayName}
              onError={(e) => {
                (e.target as HTMLElement).style.display = 'none';
              }}
            />
          ) : (
            <MtrlIcon
              name="account_circle"
              className="text-[22px] text-(--mtrl-sys-color-on-primary-container)"
            />
          )}
        </div>
        <div className="flex flex-col min-w-0 flex-1 text-left">
          <span
            className="text-[13px] font-bold leading-tight text-(--mtrl-sys-color-on-surface) truncate"
            title={displayName}
          >
            {displayName}
          </span>
          {showRegSubtext && (
            <span className="text-[11px] font-medium text-(--mtrl-sys-color-on-surface-variant) leading-tight truncate">
              {cleanRegNo}
            </span>
          )}
        </div>
      </div>

      {/* Material Menu List */}
      <div className="mtrl-menu__list flex flex-col gap-[1px]">
        {mainItems.map((item, i) => {
          const isHighlighted = focusedIndex === i;
          return (
            <button
              key={item.url}
              type="button"
              role="menuitem"
              onMouseEnter={() => setFocusedIndex(i)}
              onClick={() => {
                onNavigate({
                  title: item.targetTitle || item.title,
                  url: item.url,
                  category: item.cat,
                });
                onClose();
              }}
              className={`mtrl-menu__item rounded-[10px] min-h-8 px-2.5 py-1 text-left bg-transparent border-0 cursor-pointer transition-colors ${
                isHighlighted
                  ? 'mtrl-menu__item--active bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)'
                  : 'text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest)'
              }`}
            >
              <span className="mtrl-menu__item-icon">
                <MtrlIcon name={item.iconName} className="text-[18px]" />
              </span>
              <span className="mtrl-menu__item-text text-[13px] font-medium">
                {item.title}
              </span>
            </button>
          );
        })}
      </div>

      <div className="my-1.5 h-px bg-(--mtrl-sys-color-outline-variant)/60 mx-1" />

      {/* Bottom actions in one horizontal row */}
      <div className="flex flex-row items-center gap-1">
        <button
          type="button"
          role="menuitem"
          onMouseEnter={() => setFocusedIndex(mainItems.length)}
          onClick={() => {
            onNavigate({
              title: 'Settings',
              url: '#settings',
              category: 'System',
            });
            onClose();
          }}
          title="Settings"
          aria-label="Settings"
          className={`flex-1 h-8 flex items-center justify-center gap-1.5 px-2.5 rounded-full transition-colors cursor-pointer outline-none border-0 ${
            focusedIndex === mainItems.length
              ? 'bg-(--mtrl-sys-color-primary) text-(--mtrl-sys-color-on-primary)'
              : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest)'
          }`}
        >
          <MtrlIcon name="settings" className="text-[16px] shrink-0" />
          <span className="text-xs font-semibold truncate">Settings</span>
        </button>

        {isOffline && (
          <>
            <button
              type="button"
              role="menuitem"
              onMouseEnter={() => setFocusedIndex(mainItems.length + 1)}
              onClick={handleExportBackup}
              title="Export Backup"
              aria-label="Export Backup"
              className={`h-8 w-8 shrink-0 flex items-center justify-center rounded-full transition-colors cursor-pointer outline-none border-0 ${
                focusedIndex === mainItems.length + 1
                  ? 'bg-(--mtrl-sys-color-primary) text-(--mtrl-sys-color-on-primary)'
                  : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest)'
              }`}
            >
              <MtrlIcon name="download" className="text-[18px]" />
            </button>
            <button
              type="button"
              role="menuitem"
              onMouseEnter={() => setFocusedIndex(mainItems.length + 2)}
              onClick={handleImportBackup}
              title="Import Backup"
              aria-label="Import Backup"
              className={`h-8 w-8 shrink-0 flex items-center justify-center rounded-full transition-colors cursor-pointer outline-none border-0 ${
                focusedIndex === mainItems.length + 2
                  ? 'bg-(--mtrl-sys-color-primary) text-(--mtrl-sys-color-on-primary)'
                  : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest)'
              }`}
            >
              <MtrlIcon name="upload" className="text-[18px]" />
            </button>
          </>
        )}

        <button
          type="button"
          role="menuitem"
          onMouseEnter={() => setFocusedIndex(totalItems - 1)}
          onClick={() => setShowLogoutDialog(true)}
          title="Log Out"
          aria-label="Log Out"
          className={`h-8 w-8 shrink-0 flex items-center justify-center rounded-full transition-colors cursor-pointer outline-none border-0 ${
            focusedIndex === totalItems - 1
              ? 'bg-(--mtrl-sys-color-error) text-(--mtrl-sys-color-on-error)'
              : 'bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container) hover:brightness-110'
          }`}
        >
          <MtrlIcon name="logout" className="text-[18px]" />
        </button>
      </div>

      {showLogoutDialog && (
        <div className="absolute inset-0 z-50 bg-(--mtrl-sys-color-surface-container-high)/95 flex flex-col items-center justify-center p-5 text-center rounded-[20px]">
          <MtrlIcon
            name="warning"
            className="text-[40px] text-(--mtrl-sys-color-error) mb-2"
          />
          <h3 className="text-base font-bold font-expanded text-(--mtrl-sys-color-on-surface) mb-1">
            Log out?
          </h3>
          <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) mb-5">
            Are you sure you want to exit?
          </p>
          <div className="flex flex-row gap-2 w-full justify-center">
            <MtrlButton
              variant="tonal"
              size="s"
              text="Cancel"
              onClick={() => setShowLogoutDialog(false)}
            />
            <MtrlButton
              variant="filled"
              size="s"
              text="Log out"
              onClick={onLogout}
            />
          </div>
        </div>
      )}
    </div>
  );
};
