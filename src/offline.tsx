import React, { useEffect, useState, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { MtrlButton, MtrlIcon, ensureMtrlSetup } from './components/mtrl';
import { renderDashboard } from './pages/app';
import {
  getStorageData,
  setStorageData,
  clearAllStorage,
} from './utils/storageAdapter';
import {
  getUserPinRecord,
  saveUserPin,
  verifyUserPin,
  getUserProfileImage,
  migrateLegacyPhotoData,
  saveUserProfileImage,
} from './utils/pinSecurity';
import { importBackupFromText } from './utils/backupImport';
import { REG_NO_PATTERN } from './utils/loginValidation';
ensureMtrlSetup();
import { AsciiPanel } from './components/asciiArt';
import { applyTheme, DEFAULT_SETTINGS } from './utils/settings-store';
import { VitLogo } from './components/VitLogo';
import { VitEmblemLoader } from './components/common/VitEmblemLoader';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { fixBase64Image } from './parsers/profile';
import { createSessionFacts } from './utils/sessionFacts';
import { campusLabel, currentCampus } from './utils/campus';
import { parseSafeVtopFromUrl } from './utils/offlineNavigation';
import { getVtopBaseUrl, VtopCampus } from './utils/vtopClient';
import { get as idbGet } from 'idb-keyval';
import {
  AlertDialogManager,
  showAlertDialog,
} from './components/ui/AlertDialog';

// Apply default theme immediately on module load so variables are present before first render
try {
  applyTheme(DEFAULT_SETTINGS);
} catch {}

const GSF: React.CSSProperties = {
  fontFamily: "'Google Sans Flex', system-ui, sans-serif",
};

export const cleanUserString = (str?: string) => {
  if (!str) return '';
  return str
    .replace(/\s*\(offline\)/gi, '')
    .replace(/\)+$/, '')
    .trim();
};

export interface CachedUser {
  regNo: string;
  username?: string;
  name: string;
  profileImgBase64?: string;
  lastActive: number;
  campus?: VtopCampus;
}

/* ── Account Switcher Dropdown (retop custom dropdown style) ─────────────── */
interface AccountDropdownProps {
  users: CachedUser[];
  activeUser: CachedUser;
  onSelect: (u: CachedUser) => void;
  onImport: () => void;
  onAddAccount?: () => void;
}

const AccountDropdown: React.FC<AccountDropdownProps> = ({
  users,
  activeUser,
  onSelect,
  onImport,
  onAddAccount,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeLabel =
    cleanUserString(activeUser.username) || cleanUserString(activeUser.regNo);

  useEffect(() => {
    if (!isOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      const path = e.composedPath ? e.composedPath() : [e.target as Node];
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node) &&
        !path.includes(containerRef.current)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside, true);
    document.addEventListener('touchstart', onOutside, true);
    return () => {
      document.removeEventListener('mousedown', onOutside, true);
      document.removeEventListener('touchstart', onOutside, true);
    };
  }, [isOpen]);

  return (
    <div ref={containerRef} className="relative w-full max-w-[320px] mx-auto">
      {/* Trigger button */}
      <button
        type="button"
        onClick={() => setIsOpen((o) => !o)}
        className="w-full flex items-center justify-between gap-3 bg-(--mtrl-sys-color-surface-container-high) hover:bg-(--mtrl-sys-color-surface-container-highest) text-(--mtrl-sys-color-on-surface) rounded-full px-5 py-3.5 sm:px-6 sm:py-4 transition-all cursor-pointer group border border-(--mtrl-sys-color-outline-variant)"
        style={GSF}
      >
        <div className="flex items-center gap-3 min-w-0">
          {fixBase64Image(activeUser.profileImgBase64) ? (
            <img
              src={fixBase64Image(activeUser.profileImgBase64)}
              alt={activeLabel}
              className="w-6 h-6 rounded-full bg-white px-px object-contain shrink-0"
            />
          ) : (
            <div className="w-6 h-6 rounded-full bg-(--mtrl-sys-color-secondary-container) flex items-center justify-center text-(--mtrl-sys-color-on-secondary-container) shrink-0">
              <MtrlIcon name="account_circle" className="text-[16px]" />
            </div>
          )}
          <span className="text-xs sm:text-sm font-bold text-(--mtrl-sys-color-on-surface) leading-none truncate">
            {activeLabel}
          </span>
        </div>
        <MtrlIcon
          name="keyboard_arrow_down"
          className={`text-[20px] shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
          style={{ color: 'var(--mtrl-sys-color-primary)' }}
        />
      </button>

      {/* Dropdown menu */}
      {isOpen && (
        <div
          className="absolute z-50 left-0 right-0 top-full pt-2 animate-in fade-in slide-in-from-top-1 duration-150"
          style={{ willChange: 'transform, opacity' }}
        >
          <div className="mtrl-card mtrl-card--elevated w-full bg-(--mtrl-sys-color-surface-container) rounded-3xl overflow-hidden shadow-2xl p-2 space-y-1.5 border border-(--mtrl-sys-color-outline-variant)/60 text-(--mtrl-sys-color-on-surface)">
            <div className="max-h-56 overflow-y-auto space-y-1.5 custom-scrollbar p-1">
              {users.map((u) => {
                const isSelected =
                  u.regNo.toLowerCase() === activeUser.regNo.toLowerCase();
                const itemLabel =
                  cleanUserString(u.username) || cleanUserString(u.regNo);
                return (
                  <button
                    key={u.regNo}
                    type="button"
                    onClick={() => {
                      onSelect(u);
                      setIsOpen(false);
                    }}
                    className={`w-full flex items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl transition-all cursor-pointer text-left border-0 ${
                      isSelected
                        ? 'bg-(--mtrl-sys-color-primary) text-(--mtrl-sys-color-on-primary) font-bold shadow-md'
                        : 'bg-transparent text-(--mtrl-sys-color-on-surface-variant) hover:bg-(--mtrl-sys-color-surface-container-highest) hover:text-(--mtrl-sys-color-on-surface)'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {fixBase64Image(u.profileImgBase64) ? (
                        <img
                          src={fixBase64Image(u.profileImgBase64)}
                          alt={itemLabel}
                          className="w-6 h-6 rounded-full bg-white px-px object-contain shrink-0"
                        />
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-(--mtrl-sys-color-secondary-container) flex items-center justify-center text-(--mtrl-sys-color-on-secondary-container) shrink-0">
                          <MtrlIcon
                            name="account_circle"
                            className="text-[16px]"
                          />
                        </div>
                      )}
                      <span className="text-xs sm:text-sm truncate">
                        {itemLabel}
                      </span>
                    </div>
                    {isSelected && (
                      <MtrlIcon
                        name="check"
                        className="text-[20px] shrink-0 text-(--mtrl-sys-color-on-primary)"
                      />
                    )}
                  </button>
                );
              })}
            </div>
            {/* Account Actions in dropdown footer */}
            <div className="border-t border-(--mtrl-sys-color-outline-variant)/60 pt-1.5 mt-1 space-y-1">
              {onAddAccount && (
                <button
                  type="button"
                  onClick={() => {
                    onAddAccount();
                    setIsOpen(false);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl bg-transparent border-0 text-(--mtrl-sys-color-on-surface-variant) hover:text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest) transition-all cursor-pointer text-xs font-bold text-left"
                  style={GSF}
                >
                  <MtrlIcon
                    name="account_circle"
                    className="text-[20px] shrink-0"
                    style={{ color: 'var(--mtrl-sys-color-primary)' }}
                  />
                  <span>Add VTOP account</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onImport();
                  setIsOpen(false);
                }}
                className="w-full flex items-center gap-3 px-4 py-3 sm:px-5 sm:py-3.5 rounded-2xl bg-transparent border-0 text-(--mtrl-sys-color-on-surface-variant) hover:text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-highest) transition-all cursor-pointer text-xs font-bold text-left"
                style={GSF}
              >
                <MtrlIcon
                  name="add"
                  className="text-[20px] shrink-0"
                  style={{ color: 'var(--mtrl-sys-color-primary)' }}
                />
                <span>Import backup JSON</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ── Emblem Star Vector Component ────────────────────────────────────── */
export const EmblemStar: React.FC<{
  type?: 'left' | 'right';
  className?: string;
  style?: React.CSSProperties;
}> = ({ type = 'left', className = 'w-9 h-9', style }) => {
  if (type === 'right') {
    return (
      <svg
        viewBox="112 110.8 10 9"
        fill="currentColor"
        className={className}
        style={style}
      >
        <polygon points="116.91,117.121 113.45,118.501 114.95,115.311 113.45,112.111 116.91,113.501 120.359,112.111 118.87,115.311 120.359,118.501" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="20 110.8 10 9"
      fill="currentColor"
      className={className}
      style={style}
    >
      <polygon points="24.61,117.121 21.15,118.501 22.66,115.311 21.15,112.111 24.61,113.501 28.07,112.111 26.58,115.311 28.07,118.501" />
    </svg>
  );
};

/* ── Star-Based PIN Input Component ───────────────────────────────────── */
interface StarPinInputProps {
  value: string;
  onChange: (val: string) => void;
  onSubmit?: (pinVal?: string) => void;
  error?: boolean;
  prompt?: string;
  autoFocus?: boolean;
  maxDigits?: number;
}

const StarPinInput: React.FC<StarPinInputProps> = ({
  value,
  onChange,
  onSubmit,
  error = false,
  prompt = 'Enter your PIN',
  autoFocus = true,
  maxDigits = 10,
}) => {
  const hiddenInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (autoFocus) {
      hiddenInputRef.current?.focus();
    }

    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        activeEl !== hiddenInputRef.current &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      )
        return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        if (value.length < maxDigits) {
          const newVal = value + e.key;
          onChange(newVal);
          if (onSubmit) {
            onSubmit(newVal);
          }
        }
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        onChange(value.slice(0, -1));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (e.isComposing || e.keyCode === 229) return;
        if (value.length >= 4 && onSubmit) {
          onSubmit(value);
        }
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    return () => window.removeEventListener('keydown', onGlobalKeyDown);
  }, [value, onChange, onSubmit, autoFocus, maxDigits]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^0-9]/g, '').slice(0, maxDigits);
    onChange(raw);
    if (onSubmit) {
      onSubmit(raw);
    }
  };

  const handleContainerClick = () => {
    hiddenInputRef.current?.focus();
  };

  return (
    <div
      onClick={handleContainerClick}
      className={`relative w-full py-10 px-4 sm:px-6 flex flex-col items-center justify-center cursor-pointer select-none transition-all duration-200 min-h-32.5 ${
        error ? 'animate-pin-shake' : ''
      }`}
    >
      {/* Hidden input for mobile keyboard support and accessibility */}
      <input
        ref={hiddenInputRef}
        type="password"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={maxDigits}
        value={value}
        onChange={handleInputChange}
        className="sr-only opacity-0 absolute pointer-events-none"
        aria-label="PIN input"
        autoFocus={autoFocus}
      />

      {value.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-1.5 animate-in fade-in duration-200">
          <p className="text-base sm:text-lg font-bold text-(--text-muted) tracking-wide uppercase">
            {prompt}
          </p>
          <span className="text-[11px] text-(--text-dim) font-medium font-sans">
            Type 4–10 digit PIN to unlock
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-center gap-3.5 sm:gap-5 flex-wrap max-w-full transition-all duration-300 ease-out">
          {Array.from({ length: value.length }).map((_, idx) => {
            const isLeft = idx % 2 === 0;
            return (
              <div key={idx} className="star-pin-slot animate-star-pin">
                <EmblemStar
                  type={isLeft ? 'left' : 'right'}
                  className="w-8 h-8 sm:w-10 sm:h-10 transition-colors duration-150"
                  style={{
                    color: error
                      ? 'var(--color-error, #ef4444)'
                      : 'var(--accent-base)',
                  }}
                />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&*';

const OfflineApp = () => {
  const [step, setStep] = useState<
    'LOADING' | 'NO_CACHE' | 'PIN_LOCK' | 'UNLOCKED'
  >('LOADING');
  const [loaderFinishing, setLoaderFinishing] = useState<boolean>(false);
  const [loaderFading, setLoaderFading] = useState<boolean>(false);
  const [usersIndex, setUsersIndex] = useState<CachedUser[]>([]);
  const [activeUser, setActiveUser] = useState<CachedUser | null>(null);
  const [hasPinSet, setHasPinSet] = useState<boolean>(false);
  const [pinInput, setPinInput] = useState<string>('');
  const [pinError, setPinError] = useState<boolean>(false);

  const [isSettingPin, setIsSettingPin] = useState<boolean>(false);
  const [newPin, setNewPin] = useState<string>('');
  const [pinSuccessMsg, setPinSuccessMsg] = useState<string>('');
  const [showForgotPinModal, setShowForgotPinModal] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const searchParams =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : null;
  const queryCampus = searchParams?.get('campus');
  const initialCampus: VtopCampus =
    queryCampus === 'chennai' ||
    queryCampus === 'vitap' ||
    queryCampus === 'bhopal' ||
    queryCampus === 'vellore'
      ? queryCampus
      : currentCampus();
  const fromVtopUrl = parseSafeVtopFromUrl(searchParams?.get('from') ?? null);
  const isExtensionSurface =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'chrome-extension:' ||
      window.location.protocol === 'moz-extension:');

  const campus: VtopCampus = (activeUser as any)?.campus || initialCampus;
  const vtopLoginUrl =
    fromVtopUrl || `${getVtopBaseUrl(campus)}/vtop/open/page`;

  const handleResetCacheAndRedirect = async () => {
    try {
      // chrome.storage.local feeds the web bridge, so clearing only IDB/localStorage
      // would let the "cleared" data reappear after the redirect.
      await clearAllStorage();
      localStorage.clear();
      sessionStorage.clear();
    } catch {}
    window.location.href = vtopLoginUrl;
  };

  useEffect(() => {
    loadCachedProfiles();
    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      window.location.protocol.startsWith('http')
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  useEffect(() => {
    let pageName = 'Offline Cache';
    if (step === 'PIN_LOCK') pageName = 'Login';
    else if (step === 'UNLOCKED') pageName = 'Home';
    const brand = campus === 'chennai' ? 'retop Chennai' : 'retop';
    document.title = `${pageName} - ${brand}`;
  }, [step, activeUser]);

  const loadCachedProfiles = async () => {
    await migrateLegacyPhotoData();
    const res = await getStorageData([
      'retop_cached_users',
      'retop_lastAuthId',
      'retop-saved-username',
      'retop_lastName',
      'retop_active_user',
      'retop-settings',
    ]);

    try {
      let rawSettings = res['retop-settings'];
      if (!rawSettings) {
        try {
          rawSettings = await idbGet('retop-settings');
        } catch {}
      }
      if (rawSettings) {
        let parsed = rawSettings;
        if (typeof rawSettings === 'string') {
          try {
            const decoded = rawSettings.startsWith('enc_')
              ? decodeURIComponent(atob(rawSettings.slice(4)))
              : rawSettings;
            parsed = JSON.parse(decoded);
          } catch {}
        }
        const settings = parsed?.state?.settings || parsed;
        if (settings) applyTheme(settings);
      } else {
        applyTheme(DEFAULT_SETTINGS);
      }
    } catch {
      applyTheme(DEFAULT_SETTINGS);
    }

    let users: CachedUser[] = res.retop_cached_users || [];
    const lastAuthId = res.retop_lastAuthId as string;
    const savedUsername = (res['retop-saved-username'] as string) || lastAuthId;
    const lastName = res.retop_lastName as string;

    if (users.length === 0 && lastAuthId) {
      users = [
        {
          regNo: lastAuthId,
          username: savedUsername,
          name: lastName || 'Student',
          profileImgBase64: '',
          lastActive: Date.now(),
        },
      ];
    } else {
      users = users.map((u) => ({
        ...u,
        username:
          u.username || (u.regNo === lastAuthId ? savedUsername : u.regNo),
      }));
    }

    // Comprehensive IndexedDB fallback scan if users list is still empty
    if (users.length === 0) {
      try {
        const { getAllStorageData } = await import('./utils/storageAdapter');
        const allData = await getAllStorageData();
        const portalData =
          allData['portal-app-storage']?.state?.data ||
          allData['portal-app-storage']?.data;
        if (portalData?.user?.regNo) {
          const u = portalData.user;
          users.push({
            regNo: u.regNo,
            username: u.regNo,
            name: u.name || 'Student',
            profileImgBase64: '',
            lastActive: Date.now(),
            campus: u.campus || 'vellore',
          });
        } else if (allData['retop_lastAuthId']) {
          users.push({
            regNo: allData['retop_lastAuthId'],
            username:
              allData['retop-saved-username'] || allData['retop_lastAuthId'],
            name: allData['retop_lastName'] || 'Student',
            profileImgBase64: '',
            lastActive: Date.now(),
          });
        } else {
          // Scan for real registration-number owners, not arbitrary prefixes.
          const scopedKey = new RegExp(
            `^(${REG_NO_PATTERN.source.slice(1, -1)})_`,
            'i',
          );
          for (const k of Object.keys(allData)) {
            const cleanKey = k.replace(/^retop_cache_/, '');
            const match = cleanKey.match(scopedKey);
            if (match && match[1]) {
              const reg = match[1];
              if (
                !users.some((u) => u.regNo.toLowerCase() === reg.toLowerCase())
              ) {
                users.push({
                  regNo: reg,
                  username: reg,
                  name: 'Student',
                  lastActive: Date.now(),
                });
              }
            }
          }
        }
      } catch (e) {
        console.warn('[retop] Storage recovery scan failed', e);
      }
    }

    // Sanitize and deduplicate cached users by clean registration number
    const cleanUsersMap = new Map<string, CachedUser>();
    for (const rawUser of users) {
      const regNo = cleanUserString(rawUser.regNo);
      if (!regNo) continue;
      const key = regNo.toUpperCase();
      const existing = cleanUsersMap.get(key);
      const username = cleanUserString(rawUser.username) || regNo;
      const name = cleanUserString(rawUser.name) || existing?.name || 'Student';
      let rawImg = '';
      try {
        rawImg = await getUserProfileImage(regNo);
      } catch {}
      const profileImgBase64 = fixBase64Image(rawImg);
      const lastActive = Math.max(
        rawUser.lastActive || 0,
        existing?.lastActive || 0,
      );

      cleanUsersMap.set(key, {
        regNo,
        username,
        name,
        profileImgBase64,
        lastActive,
        campus: rawUser.campus || existing?.campus,
      });
    }
    users = Array.from(cleanUsersMap.values());
    if (users.length > 0) {
      // keep photos only in the encrypted per-account record
      const persisted = users.map((u) => ({ ...u, profileImgBase64: '' }));
      setStorageData({ retop_cached_users: persisted }).catch(() => {});
    }

    setUsersIndex(users);

    const finishLoading = (onComplete: () => void) => {
      setLoaderFinishing(true);
      setTimeout(() => {
        setLoaderFading(true);
        setTimeout(() => {
          onComplete();
        }, 50);
      }, 150);
    };

    if (users.length === 0) {
      finishLoading(() => setStep('NO_CACHE'));
    } else {
      // Backup imports persist the active user in lowercase while cached users
      // keep the original case; match case-insensitively or the wrong student
      // is selected and then persisted as active.
      const activeRegNo = (
        (res.retop_active_user as string) ||
        lastAuthId ||
        users[0].regNo
      ).toUpperCase();
      const targetUser =
        users.find((u) => u.regNo.toUpperCase() === activeRegNo) || users[0];

      let isUnlocked = false;
      try {
        const unlockedRegNo = sessionStorage.getItem('retop_session_unlocked');
        if (unlockedRegNo && unlockedRegNo === targetUser.regNo) {
          isUnlocked = true;
        }
      } catch {}

      if (isUnlocked) {
        setActiveUser(targetUser);
        finishLoading(() => launchDashboard(targetUser));
      } else if (isExtensionSurface) {
        const pinRecord = await getUserPinRecord(targetUser.regNo);
        if (!pinRecord) {
          // On the extension's own offline surface, open cached data directly
          // unless the user explicitly configured a PIN.
          setActiveUser(targetUser);
          finishLoading(() => launchDashboard(targetUser));
          return;
        }
        finishLoading(() => selectUser(targetUser));
      } else {
        finishLoading(() => selectUser(targetUser));
      }
    }
  };

  const selectUser = async (user: CachedUser) => {
    setActiveUser(user);
    setPinInput('');
    setPinError(false);
    setIsSettingPin(false);
    setPinSuccessMsg('');

    const record = await getUserPinRecord(user.regNo);
    const pinExists = Boolean(record);
    setHasPinSet(pinExists);

    if (!pinExists) {
      setIsSettingPin(true);
    }

    setStep('PIN_LOCK');
  };

  const handleUnlock = async (overridePin?: string) => {
    if (!activeUser) return;
    const pinToVerify = overridePin !== undefined ? overridePin : pinInput;
    if (!pinToVerify || pinToVerify.length < 4) return;

    if (!hasPinSet) {
      // If PIN is not set yet, require 4-10 digit PIN setup before unlocking
      if (pinToVerify.length >= 4 && pinToVerify.length <= 10) {
        await saveUserPin(activeUser.regNo, pinToVerify);
        setHasPinSet(true);
      } else {
        setIsSettingPin(true);
        return;
      }
    } else {
      const isValid = await verifyUserPin(activeUser.regNo, pinToVerify);
      if (!isValid) {
        if (pinToVerify.length >= 10 || overridePin === undefined) {
          setPinError(true);
          setTimeout(() => setPinError(false), 600);
        }
        return;
      }
    }

    try {
      sessionStorage.setItem('retop_session_unlocked', activeUser.regNo);
    } catch {}

    await setStorageData({
      retop_lastAuthId: activeUser.regNo,
      retop_lastName: activeUser.name,
      retop_active_user: activeUser.regNo,
    });

    launchDashboard(activeUser);
  };

  const handleSaveNewPin = async () => {
    if (!activeUser || newPin.length < 4 || newPin.length > 10) return;
    await saveUserPin(activeUser.regNo, newPin);
    setHasPinSet(true);
    setIsSettingPin(false);
    setPinInput(newPin);
    setNewPin('');
    setPinSuccessMsg('Security PIN encrypted and saved successfully!');
    setTimeout(() => setPinSuccessMsg(''), 3000);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const launchDashboard = (user: CachedUser) => {
    setStep('UNLOCKED');

    try {
      const safeImg = fixBase64Image(user.profileImgBase64);
      if (safeImg) saveUserProfileImage(user.regNo, safeImg).catch(() => {});
      localStorage.setItem('retop_lastAuthId', user.regNo);
      localStorage.setItem('retop_active_user', user.regNo);
      if (user.name) localStorage.setItem('retop_lastName', user.name);
      setStorageData({
        retop_lastAuthId: user.regNo,
        retop_active_user: user.regNo,
        retop_lastName: user.name || 'Student',
        [`${user.regNo}_user_basic_profile`]: {
          name: user.name || 'Student',
          regNo: user.regNo,
          campus: user.campus || 'vellore',
        },
      });
    } catch (e) {}

    document.body.replaceChildren();

    const input = document.createElement('input');
    input.id = 'authorizedIDX';
    input.value = user.regNo;
    document.body.appendChild(input);

    const header = document.createElement('div');
    header.className = 'navbar-text text-light small fw-bold';
    header.textContent = `${user.regNo} - ${user.name || 'Student'}`;
    document.body.appendChild(header);

    const safeImg = fixBase64Image(user.profileImgBase64);
    if (safeImg && safeImg.length > 50 && !safeImg.endsWith('base64,')) {
      const img = document.createElement('img');
      img.id = 'retop-profile-image-mock';
      img.src = safeImg;
      img.style.display = 'none';
      document.body.appendChild(img);
    }

    // Install the offline session through the same seam live VTOP uses.
    createSessionFacts({ mode: 'jar' }).update({
      csrf: 'offline_csrf',
      regNo: user.regNo,
    });
    (window as any).__RETOP_OFFLINE__ = true;

    renderDashboard();
  };

  if (step === 'LOADING') {
    return (
      <div
        className="h-screen w-screen bg-(--bg-main) flex flex-col items-center justify-center text-(--text-main) transition-opacity duration-50 ease-out"
        style={{
          ...GSF,
          opacity: loaderFading ? 0 : 1,
        }}
      >
        <VitEmblemLoader
          size={210}
          className="text-(--accent-base)"
          finishing={loaderFinishing}
        />
      </div>
    );
  }

  if (step === 'UNLOCKED') {
    return null;
  }

  return (
    <div
      className="min-h-screen w-screen bg-(--bg-main) text-(--text-main) flex flex-col lg:flex-row overflow-x-hidden selection:bg-(--accent-base)/30 selection:text-(--text-main)"
      style={GSF}
    >
      {/* Left 50% Column: Form (.container-fluid / #loginBox) */}
      <div className="w-full lg:w-1/2 min-h-[55vh] lg:min-h-screen flex flex-col justify-center items-center px-4 py-8 sm:px-8 lg:px-16 z-10">
        <div className="w-full max-w-md space-y-6 mx-auto">
          {/* Header matching login-theme.css .card-header h4 */}
          {step === 'PIN_LOCK' && (
            <div className="text-left space-y-1">
              <h1
                className="text-4xl sm:text-5xl font-black lowercase tracking-tighter text-(--text-main) select-none inline-block cursor-default"
                style={{
                  fontFamily: "'Google Sans Flex', system-ui, sans-serif",
                  fontVariationSettings:
                    '"wdth" 151, "wght" 800, "GRAD" 100, "ROND" 100, "slnt" -10',
                  transition:
                    'font-variation-settings 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
                }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLElement).style.fontVariationSettings =
                    '"wdth" 151, "wght" 1, "GRAD" 100, "ROND" 100, "slnt" -10';
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLElement).style.fontVariationSettings =
                    '"wdth" 151, "wght" 800, "GRAD" 100, "ROND" 100, "slnt" -10';
                }}
              >
                retop
              </h1>
              <p
                className="text-(--text-muted) text-sm sm:text-base font-medium"
                style={GSF}
              >
                offline access portal
              </p>
            </div>
          )}

          {step === 'NO_CACHE' && (
            <div className="space-y-6">
              <div className="text-left space-y-2">
                <h1
                  className="text-4xl sm:text-5xl font-black lowercase tracking-tighter text-(--text-main) select-none inline-block cursor-default"
                  style={{
                    fontFamily: "'Google Sans Flex', system-ui, sans-serif",
                    fontVariationSettings:
                      '"wdth" 151, "wght" 800, "GRAD" 100, "ROND" 100, "slnt" -10',
                  }}
                >
                  retop
                </h1>
                <p
                  className="text-(--text-muted) text-sm sm:text-base font-medium"
                  style={GSF}
                >
                  Nothing cached yet.
                </p>
              </div>

              <div className="mtrl-card mtrl-card--filled rounded-3xl p-6 space-y-4">
                <p
                  className="text-sm text-(--mtrl-sys-color-on-surface-variant) leading-relaxed"
                  style={GSF}
                >
                  Sign in on VTOP once while online and retop caches your
                  timetable, attendance, marks and profile right in this
                  browser.
                </p>
                <MtrlButton
                  variant="filled"
                  size="m"
                  text="Go to VTOP and Sign In"
                  className="w-full"
                  onClick={() => window.location.assign(vtopLoginUrl)}
                />
              </div>

              <div className="flex justify-center pt-2">
                <MtrlButton
                  variant="text"
                  size="s"
                  icon="upload"
                  text="Or import a backup JSON file"
                  onClick={() => fileInputRef.current?.click()}
                />
              </div>
            </div>
          )}

          {/* Step 2: PIN LOCK SCREEN & MULTI-USER SELECTOR */}
          {step === 'PIN_LOCK' && activeUser && (
            <div className="space-y-6">
              {/* Account Switcher Dropdown */}
              <AccountDropdown
                users={usersIndex}
                activeUser={activeUser}
                onSelect={selectUser}
                onImport={() => fileInputRef.current?.click()}
                onAddAccount={() =>
                  window.open(vtopLoginUrl, '_blank', 'noopener')
                }
              />

              {/* Input Group matching login-theme.css */}
              <div className="space-y-4">
                {!isSettingPin ? (
                  <>
                    <StarPinInput
                      value={pinInput}
                      onChange={setPinInput}
                      onSubmit={(p) => handleUnlock(p)}
                      error={pinError}
                      prompt="Enter your PIN"
                    />

                    {pinError && (
                      <div className="text-red-400 text-xs font-medium bg-red-500/10 border border-red-500/20 p-3 rounded-2xl flex items-center justify-center gap-2 text-center animate-in fade-in duration-150">
                        <MtrlIcon
                          name="error"
                          className="text-[16px] shrink-0"
                        />
                        <span>Incorrect Security PIN. Please try again.</span>
                      </div>
                    )}

                    {pinSuccessMsg && (
                      <div className="text-emerald-400 text-xs font-medium bg-emerald-500/10 border border-emerald-500/20 p-3 rounded-2xl flex items-center justify-center gap-2 text-center animate-in fade-in duration-150">
                        <MtrlIcon
                          name="check_circle"
                          className="text-[16px] shrink-0"
                        />
                        <span>{pinSuccessMsg}</span>
                      </div>
                    )}

                    <div className="flex items-center justify-center gap-3 text-xs pt-1">
                      <MtrlButton
                        variant="text"
                        size="s"
                        text="Re-sync on VTOP"
                        onClick={() =>
                          window.open(vtopLoginUrl, '_blank', 'noopener')
                        }
                      />
                      <span className="text-(--mtrl-sys-color-on-surface-variant)/40">
                        •
                      </span>
                      <MtrlButton
                        variant="text"
                        size="s"
                        text="Forgot PIN?"
                        onClick={() => setShowForgotPinModal(true)}
                      />
                    </div>
                  </>
                ) : (
                  <div className="mtrl-card mtrl-card--filled rounded-3xl p-6 space-y-4 text-center">
                    <h4 className="text-xs font-bold text-(--mtrl-sys-color-on-surface) flex items-center justify-center gap-2 uppercase tracking-wider">
                      <MtrlIcon
                        name="key"
                        className="text-[16px]"
                        style={{ color: 'var(--mtrl-sys-color-primary)' }}
                      />
                      <span>
                        {hasPinSet
                          ? 'Update Security PIN'
                          : 'Setup Offline PIN'}
                      </span>
                    </h4>
                    <p className="text-xs text-(--mtrl-sys-color-on-surface-variant) text-center">
                      {hasPinSet
                        ? 'Enter a new 4–10 digit PIN to update your offline encryption passcode.'
                        : 'Please create a 4–10 digit Security PIN to protect & access your offline data.'}
                    </p>
                    <StarPinInput
                      value={newPin}
                      onChange={setNewPin}
                      onSubmit={handleSaveNewPin}
                      prompt={hasPinSet ? 'Enter new PIN' : 'Create PIN'}
                    />
                    <div className="flex gap-2.5 pt-1 justify-center">
                      <MtrlButton
                        variant="filled"
                        size="s"
                        text="Save Encrypted PIN"
                        disabled={newPin.length < 4 || newPin.length > 10}
                        onClick={handleSaveNewPin}
                        className="flex-1"
                      />
                      {hasPinSet && (
                        <MtrlButton
                          variant="outlined"
                          size="s"
                          text="Cancel"
                          onClick={() => setIsSettingPin(false)}
                          className="flex-1"
                        />
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Hidden File Input */}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImportBackup}
          />
        </div>
      </div>

      {/* Right 50% Column: Hero Branding (#vtopOpenPageHeader) */}
      <div
        id="vtopOpenPageHeader"
        className="w-full lg:w-1/2 min-h-55 lg:min-h-screen border-b lg:border-b-0 lg:border-l border-(--border-dim)/50 flex flex-col justify-center items-center py-10 px-6 sm:px-12 relative overflow-hidden order-first lg:order-last z-10 shrink-0"
      >
        <div className="relative z-10 text-center flex flex-col items-center max-w-sm w-full">
          <div className="mb-3 flex items-center justify-center p-2 text-(--text-main)">
            <VitLogo className="h-16 sm:h-20 md:h-24 w-auto max-w-65 sm:max-w-85 text-(--text-main) drop-shadow-md" />
          </div>
          <div
            className="text-(--text-muted) text-sm sm:text-base tracking-[0.15em] mt-2 uppercase font-bold"
            style={{ fontFamily: "'Times New Roman', Times, serif" }}
          >
            {campusLabel(campus)} CAMPUS
          </div>
        </div>
      </div>

      {/* ASCII art scan, fixed to the viewport's bottom-right */}
      <div
        id="retop-right-footer-wrapper"
        className="hidden lg:flex"
        style={{
          position: 'fixed',
          bottom: 0,
          right: 0,
          width: '100vw',
          height: '100vh',
          flexDirection: 'column',
          alignItems: 'flex-end',
          justifyContent: 'flex-end',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      >
        <AsciiPanel campus={campus} />
      </div>

      {/* Forgot PIN Confirmation Modal */}
      {showForgotPinModal && (
        <div className="fixed inset-0 z-100 bg-(--mtrl-sys-color-scrim)/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div
            className="mtrl-card mtrl-card--elevated bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-error)/30 rounded-[28px] max-w-md w-full p-6 space-y-4 shadow-2xl text-left"
            style={GSF}
          >
            <div className="flex items-center gap-3 text-(--mtrl-sys-color-error)">
              <div className="w-10 h-10 rounded-full bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container) flex items-center justify-center shrink-0">
                <MtrlIcon name="warning" className="text-[20px]" />
              </div>
              <div>
                <h3 className="text-base font-bold text-(--mtrl-sys-color-on-surface) leading-snug">
                  Forgot Security PIN?
                </h3>
                <p className="text-xs text-(--mtrl-sys-color-error) font-semibold">
                  Action is irreversible
                </p>
              </div>
            </div>

            <p
              className="text-(--mtrl-sys-color-on-surface-variant) text-xs leading-relaxed"
              style={GSF}
            >
              You cannot access your offline profile without your PIN. Resetting
              your PIN will clear all cached profile data on this device.
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <MtrlButton
                variant="text"
                size="s"
                text="Cancel"
                onClick={() => setShowForgotPinModal(false)}
              />
              <MtrlButton
                variant="filled"
                size="s"
                text="Reset & Clear Cache"
                onClick={handleResetCacheAndRedirect}
              />
            </div>
          </div>
        </div>
      )}
      <AlertDialogManager />
    </div>
  );
};

export const initializeOfflineMode = () => {
  const container = document.createElement('div');
  container.id = 'offline-root';
  document.body.appendChild(container);
  const root = createRoot(container);
  root.render(
    <ErrorBoundary variant="fullscreen" name="retop Offline">
      <OfflineApp />
    </ErrorBoundary>,
  );
};

// Auto-initialize when loaded as a standalone script (injected by webBridge)
initializeOfflineMode();
