/**
 * Login takeover. Deferred ESM entry loaded by src/content.ts.
 *
 * Uses official Material 3 Expressive components from `material` (no custom
 * buttons, inputs, cards, or loaders) on a single unified surface across all
 * four campuses.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VtopLoginCard } from '../components/auth/VtopLoginCard';
import { LoginErrorBoundary } from '../components/auth/LoginErrorBoundary';
import { AsciiPanel } from '../components/asciiArt';
import {
  MtrlButton,
  MtrlIcon,
  MtrlList,
  MtrlLoadingIndicator,
  mtrlIconMarkup,
} from '../components/mtrl';
import {
  initializeContainer,
  getAppRoot,
  adoptExtensionStyles,
  setUIVisibility,
  injectGlobalFonts,
} from '../utils/bridge';
import { applyTheme, useSettingsStore } from '../utils/settings-store';
import { getExtUrl } from '../utils/url';
import { installErrorNet } from '../utils/teardown';
import { setStorageData } from '../utils/storageAdapter';
import { getVtopBaseUrl } from '../utils/vtopClient';
import { ensureMtrlSetup } from '../utils/mtrlSetup';
import { campusLabel, currentCampus } from '../utils/campus';
import type { CachedUser } from '../utils/syncOrchestrator';
import type { VtopClient } from '../utils/vtopClient';

const GSF: React.CSSProperties = {
  fontFamily: "'Google Sans Flex', system-ui, sans-serif",
};

/** Page-level marker that turns retop off. Read by the document_start bootstrap. */
const DISABLED_KEY = 'retop_disabled';
/** sessionStorage markers read by src/content.ts on the next load. */
const BYPASS_KEY = 'retop-login-bypass';
const FORGOT_KEY = 'retop-forgot-intent';

/**
 * Forgot password/username are POST-only handlers on VTOP's own login page, not
 * routes. Mark the intent, let the native page load, and content.ts clicks the
 * matching link there.
 */
const useNativeRecovery = (kind: 'password' | 'username') => {
  try {
    sessionStorage.setItem(FORGOT_KEY, kind);
    sessionStorage.setItem(BYPASS_KEY, '1');
  } catch {}
  window.location.assign('/vtop/login');
};

/** Exit button: turns retop off and hands VTOP back to the student. */
const BrandHeader: React.FC = () => {
  const disableRetop = () => {
    try {
      localStorage.setItem(DISABLED_KEY, '1');
    } catch {}

    let reloaded = false;
    const reload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    try {
      chrome.runtime.sendMessage({ action: 'SET_DISABLED' }, () => reload());
      chrome.runtime.sendMessage(
        { action: 'OPEN_DISABLE' },
        () => void chrome.runtime.lastError,
      );
    } catch {}

    setTimeout(reload, 800);
  };

  const brandNode = useMemo(() => {
    const wrap = document.createElement('span');
    wrap.className = 'lowercase inline-flex items-baseline';
    wrap.style.fontFamily = "'Google Sans Flex', system-ui, sans-serif";
    wrap.style.fontSize = '1.15rem';
    wrap.style.lineHeight = '1';

    const re = document.createElement('span');
    re.textContent = 're';
    re.style.fontVariationSettings =
      '"wdth" 151, "wght" 700, "GRAD" 100, "ROND" 100, "slnt" -10';

    const top = document.createElement('span');
    top.textContent = 'top';
    top.style.fontVariationSettings =
      '"wdth" 120, "wght" 700, "GRAD" 100, "ROND" 100, "slnt" -10';

    wrap.append(re, top);
    return wrap;
  }, []);

  return (
    <div className="fixed top-4 right-5 lg:top-5 lg:left-6 lg:right-auto z-30">
      <MtrlButton
        variant="text"
        size="s"
        shape="round"
        icon="power_settings_new"
        textNode={brandNode}
        ariaLabel="Turn retop off and use VTOP"
        title="Turn retop off and use VTOP"
        onClick={disableRetop}
      />
    </div>
  );
};

/** Escape hatch: opens cached offline data in the current tab. */
const OfflineLink: React.FC<{ className?: string }> = ({ className = '' }) => {
  const openOffline = () => {
    const fallback = () => {
      try {
        window.location.assign(getExtUrl('offline.html'));
      } catch {}
    };

    let answered = false;
    const done = (ok: boolean) => {
      if (answered) return;
      answered = true;
      if (!ok) fallback();
    };

    try {
      chrome.runtime.sendMessage({ action: 'OPEN_OFFLINE' }, (res) => {
        done(!chrome.runtime.lastError && !!res?.success);
      });
    } catch {
      done(false);
    }

    setTimeout(() => done(false), 1500);
  };

  return (
    <div className={className}>
      <MtrlButton
        variant="tonal"
        size="s"
        shape="round"
        icon="cloud_off"
        text="View offline data"
        ariaLabel="View cached VTOP data offline"
        title="View cached VTOP data offline"
        onClick={openOffline}
      />
    </div>
  );
};

const SpotLightStrip: React.FC = () => {
  const [items, setItems] = useState<{ text: string; href: string }[] | null>(
    null,
  );

  useEffect(() => {
    let cancelled = false;
    const base = getVtopBaseUrl(currentCampus());

    const load = async () => {
      try {
        const res = await fetch(`${base}/vtop/open/page`, {
          credentials: 'same-origin',
        });
        if (!res.ok) throw new Error(`open/page ${res.status}`);
        const doc = new DOMParser().parseFromString(
          await res.text(),
          'text/html',
        );
        const seen = new Set<string>();
        const found: { text: string; href: string }[] = [];
        doc
          .querySelectorAll(
            'a[onclick*="downloadSpotLightViewFile"], a[href*="downloadSpotLightViewFile"]',
          )
          .forEach((a) => {
            const raw =
              a.getAttribute('onclick') || a.getAttribute('href') || '';
            const id = raw.match(/downloadSpotLightViewFile\/(\d+)/)?.[1];
            if (!id || seen.has(id)) return;
            seen.add(id);
            found.push({
              text:
                a.querySelector('strong')?.textContent?.trim() ||
                a.textContent?.trim() ||
                'Announcement',
              href: `${base}/vtop/downloadSpotLightViewFile/${id}`,
            });
          });
        if (!cancelled) {
          setItems(found.length ? found.slice(0, 4) : []);
        }
      } catch {
        if (!cancelled) setItems([]);
      }
    };

    let tries = 0;
    const timer = setInterval(() => {
      if (getAppRoot()?.querySelector('input') || ++tries >= 50) {
        clearInterval(timer);
        load();
      }
    }, 100);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const listItems = useMemo(
    () =>
      (items ?? []).map((item, i) => ({
        id: String(i),
        headline: item.text,
        leading: {
          type: 'icon' as const,
          content: mtrlIconMarkup('campaign', true),
        },
        trailing: {
          type: 'icon' as const,
          content: mtrlIconMarkup('open_in_new', false),
        },
      })),
    [items],
  );

  return (
    <section
      aria-label="Campus spotlight"
      className="w-full max-w-[440px] space-y-2.5"
    >
      <div className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-[0.12em] text-(--mtrl-sys-color-on-surface-variant)">
        <MtrlIcon name="campaign" filled className="text-[18px] shrink-0" />
        <span>Spotlight</span>
      </div>
      {items === null ? (
        <div className="flex items-center gap-3 px-1 py-2">
          <MtrlLoadingIndicator
            size={36}
            contained
            ariaLabel="Loading announcements"
          />
          <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
            Loading announcements...
          </span>
        </div>
      ) : listItems.length > 0 ? (
        <MtrlList
          variant="segmented"
          tone="surface-container"
          ariaLabel="Spotlight announcements"
          items={listItems}
          onSelect={(entry) => {
            const target = items[Number(entry.id)];
            if (target?.href && target.href !== '#') {
              window.open(target.href, '_blank', 'noopener,noreferrer');
            }
          }}
        />
      ) : (
        <p className="px-1 text-xs text-(--mtrl-sys-color-on-surface-variant) m-0">
          No announcements right now.
        </p>
      )}
    </section>
  );
};

const LoginTakeover: React.FC = () => {
  const campus = currentCampus();

  const handleLoginSuccess = async (user: CachedUser, client: VtopClient) => {
    const regNo = user.regNo || client.registrationNumber;
    const record = {
      retop_active_user: regNo,
      retop_lastAuthId: regNo,
      retop_last_campus: client.campus,
    };

    await setStorageData(record).catch(() => {});
    try {
      localStorage.setItem('retop_active_user', regNo);
      localStorage.setItem('retop_lastAuthId', regNo);
    } catch {}

    const isLoginUrl = (url: string) =>
      [
        '/vtop/open/page',
        '/vtop/open/login',
        '/vtop/login',
        '/vtop/vtopLogin',
        '/vtop/prelogin',
        '/vtop/init/page',
      ].some((r) => url.includes(r));
    const currentUrl = window.location.href;
    const landing =
      currentUrl && !isLoginUrl(currentUrl)
        ? currentUrl
        : client.landingUrl || `${getVtopBaseUrl(client.campus)}/vtop/content`;
    window.location.assign(landing);
  };

  return (
    <div
      className="retop-login-m3 h-full w-full flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden overflow-x-hidden selection:bg-(--mtrl-sys-color-primary-container) selection:text-(--mtrl-sys-color-on-primary-container) relative"
      style={{
        ...GSF,
        backgroundColor: 'var(--mtrl-sys-color-surface)',
        color: 'var(--mtrl-sys-color-on-surface)',
      }}
    >
      <BrandHeader />
      <OfflineLink className="hidden lg:block fixed bottom-5 left-6 z-30" />

      {/* Left: Auth column directly on the unified surface */}
      <main className="relative z-20 w-full lg:w-[44%] xl:w-[42%] flex flex-col justify-center items-center px-6 pt-20 pb-8 sm:px-10 lg:px-12 lg:py-10 shrink-0">
        <div className="w-full max-w-[360px] space-y-4">
          <VtopLoginCard
            initialCampus={campus}
            title={
              <span className="flex flex-col items-center gap-2.5">
                <img
                  src={getExtUrl('dist/assets/vitLogo.svg')}
                  alt="VIT"
                  style={{
                    height: '66px',
                    width: 'auto',
                    maxWidth: '100%',
                    filter: 'invert(var(--vit-logo-invert))',
                  }}
                />
                <span
                  className="retop-campus-text"
                  style={{
                    fontFamily: "'Times New Roman', Times, serif",
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    textAlign: 'center',
                  }}
                >
                  {campusLabel(campus)} CAMPUS
                </span>
              </span>
            }
            subtitle=""
            syncAfterLogin={false}
            onLoginSuccess={handleLoginSuccess}
          />

          <div className="flex items-center justify-center gap-2 flex-wrap pt-1">
            <MtrlButton
              variant="text"
              size="s"
              text="Forgot password?"
              onClick={() => useNativeRecovery('password')}
            />
            <MtrlButton
              variant="text"
              size="s"
              text="Forgot username?"
              onClick={() => useNativeRecovery('username')}
            />
          </div>

          <OfflineLink className="flex justify-center pt-2 lg:hidden" />
        </div>
      </main>

      {/* Right: Spotlight + campus monument directly on the same unified surface */}
      <aside className="relative z-10 w-full lg:flex-1 flex flex-col justify-between px-6 pt-4 pb-6 lg:px-10 lg:pt-10 lg:pb-0 min-h-[300px] lg:min-h-0 lg:h-full">
        <div className="relative z-20 flex flex-col items-start lg:items-end">
          <SpotLightStrip />
        </div>

        <div className="retop-ascii-stage relative z-10 w-full flex-1 min-h-[240px] lg:min-h-[320px] mt-6 overflow-hidden">
          <AsciiPanel campus={campus} scale={1} />
        </div>
      </aside>
    </div>
  );
};

export async function mountLoginTakeover(): Promise<void> {
  installErrorNet();
  initializeContainer({ includeAppStylesheet: false });

  const rootEl = getAppRoot();
  if (!rootEl) {
    console.warn('[retop] Login takeover: shadow root unavailable');
    return;
  }

  try {
    await useSettingsStore.persist.rehydrate();
    applyTheme(useSettingsStore.getState().settings);
  } catch (err) {
    console.warn('[retop] Login takeover: theme rehydrate failed:', err);
  }

  const shadow = rootEl.getRootNode() as ShadowRoot;
  injectGlobalFonts();
  await adoptExtensionStyles(shadow, ['dist/style.css', 'dist/login.css']);
  setUIVisibility(true);

  try {
    const originalTitle = document.title || 'VTOP';
    document.title = originalTitle.includes('VTOP')
      ? originalTitle
      : 'VTOP - ' + originalTitle;
  } catch {}

  ensureMtrlSetup();

  createRoot(rootEl).render(
    <LoginErrorBoundary>
      <LoginTakeover />
    </LoginErrorBoundary>,
  );
}

mountLoginTakeover().catch((err) => {
  console.error('[retop] Login takeover mount failed:', err);
  try {
    sessionStorage.setItem('retop-login-bypass', '1');
  } catch {}
  window.location.reload();
});
