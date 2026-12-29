import React, { useEffect, useState } from 'react';
import { Close } from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { getExtUrl } from '../../utils/url';
import { isOfflineEnv } from '../../utils/offlineEnv';

const DISMISS_KEY = 'retop_app_promo_dismissed_v1';
const APP_GET_URL = 'https://getretop.web.app/get/';
const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.kd.retop';

/**
 * Android app promo. Only rendered inside retop itself (the web app surface),
 * never on VTOP, and it stays dismissed once the user closes it.
 */
export const AppDownloadCard: React.FC<{ className?: string }> = ({
  className = '',
}) => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isOfflineEnv()) return;
    try {
      if (localStorage.getItem(DISMISS_KEY) === '1') return;
    } catch {}
    setVisible(true);
  }, []);

  if (!visible) return null;

  const dismiss = () => {
    setVisible(false);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {}
  };

  return (
    <section
      aria-label="Get the retop app"
      className={`relative w-full rounded-3xl bg-(--md-sys-color-surface-container) p-4 sm:p-5 flex items-center gap-4 sm:gap-5 overflow-hidden ${className}`}
    >
      <a
        href={APP_GET_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="shrink-0 rounded-2xl bg-white p-2 sm:p-2.5 transition-transform active:scale-95"
        aria-label="Open the retop download page"
      >
        <img
          src={getExtUrl('assets/app-download-qr.svg')}
          alt="QR code to get the retop Android app"
          width={96}
          height={96}
          className="w-20 h-20 sm:w-24 sm:h-24 block"
        />
      </a>

      <div className="min-w-0 flex flex-col items-start gap-1.5 pr-6">
        <span className="text-[10px] sm:text-[11px] font-expanded font-bold uppercase tracking-wider text-(--md-sys-color-primary) leading-none">
          retop for Android
        </span>
        <h3 className="text-base sm:text-lg font-bold font-expanded text-(--md-sys-color-on-surface) leading-tight">
          Scan to get the app
        </h3>
        <p className="text-xs sm:text-sm text-(--md-sys-color-on-surface-variant) leading-snug">
          Your timetable, attendance and marks in your pocket.
        </p>
        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-flex items-center gap-2 rounded-full bg-(--md-sys-color-primary) px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-(--md-sys-color-on-primary) transition-opacity hover:opacity-90 active:scale-95"
        >
          <svg
            className="w-4 h-4 shrink-0 fill-current"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M3.609 1.814L13.792 12 3.61 22.186c-.198-.198-.31-.476-.31-.786V2.6c0-.31.112-.588.31-.786zm11.306 11.307l2.253 2.253-11.897 6.84 9.644-9.093zm0-2.242L5.271 1.786l11.897 6.84-2.253 2.253zm1.121 1.121l3.527 2.029c.725.417.725 1.096 0 1.513l-3.527 2.029-2.002-2.002 2.002-2.002z" />
          </svg>
          Get it on Google Play
        </a>
      </div>

      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss app download card"
        className="absolute top-2 right-2 inline-flex items-center justify-center w-9 h-9 rounded-full text-(--md-sys-color-on-surface-variant) hover:bg-(--md-sys-color-surface-container-high) hover:text-(--md-sys-color-on-surface) transition-colors cursor-pointer"
      >
        <Close className="w-5 h-5" aria-hidden="true" />
      </button>
    </section>
  );
};
