import React, { useCallback, useMemo, useRef, useState } from 'react';
import { VTOPNetwork } from '../utils/network';
import { currentCampus } from '../utils/campus';
import {
  groupPunchesByDate,
  parseBiometricHistory,
  summarizePunches,
} from '../parsers/biometric';
import { BiometricPunch } from '../types/vtop';
import { EmptyState } from '../components/EmptyState';
import { Badge } from '../components/ui/Badge';
import { MtrlButton, MtrlIcon, MtrlIconButton } from '../components/mtrl';
import {
  isPastDate,
  readBiometricCache,
  recentPastDates,
  toIsoDate,
  writeBiometricCache,
} from '../utils/biometricCache';

interface BiometricPageProps {
  network: VTOPNetwork;
}

type LoadState = 'idle' | 'loading' | 'done' | 'error';
type HistoryState = 'idle' | 'loading' | 'done';
type Mode = 'search' | 'history';

const HISTORY_DAYS = 30;

const today = () => toIsoDate(new Date());

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** VIT-AP expects dd/mm/yyyy; Bhopal uses bootstrap datepicker's dd-M-yyyy. */
const toVtopDate = (iso: string, campus = currentCampus()) => {
  const [year, month, day] = iso.split('-');
  if (campus === 'bhopal') {
    const mon = MONTHS[Math.max(0, parseInt(month, 10) - 1)] || month;
    return `${day}-${mon}-${year}`;
  }
  return `${day}/${month}/${year}`;
};

const toDisplayDate = (iso: string) => {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
};

const fromVtopDate = (value: string) => {
  const [day, month, year] = value.split('/');
  return `${year}-${month}-${day}`;
};

/** Centered tinted state tile — the grades/attendance empty-and-error pattern. */
const StateTile = ({
  iconName,
  title,
  message,
  action,
}: {
  iconName: string;
  title: string;
  message: string;
  action?: React.ReactNode;
}) => (
  <div className="mtrl-card mtrl-card--filled flex flex-col items-center justify-center gap-3 rounded-3xl px-6 py-16 text-center">
    <MtrlIcon
      name={iconName}
      className="text-[56px] text-(--mtrl-sys-color-primary)"
    />
    <h2 className="text-2xl font-bold font-expanded text-(--mtrl-sys-color-on-surface)">
      {title}
    </h2>
    <p className="max-w-sm text-sm text-(--mtrl-sys-color-on-surface-variant)">
      {message}
    </p>
    {action}
  </div>
);

export const BiometricPage: React.FC<BiometricPageProps> = ({ network }) => {
  const campus = currentCampus();
  const isSupported = campus === 'vitap' || campus === 'bhopal';
  const authId =
    network.authorizedID ||
    (typeof localStorage !== 'undefined'
      ? localStorage.getItem('retop_lastAuthId') || ''
      : '');

  const [date, setDate] = useState(today);
  const [punches, setPunches] = useState<BiometricPunch[]>([]);
  const [state, setState] = useState<LoadState>('idle');
  const [error, setError] = useState('');

  const [mode, setMode] = useState<Mode>('search');
  const [history, setHistory] = useState<BiometricPunch[]>([]);
  const [historyState, setHistoryState] = useState<HistoryState>('idle');
  const [progress, setProgress] = useState({ fetched: 0, total: 0, failed: 0 });
  const [historyCancelled, setHistoryCancelled] = useState(false);
  const [cachedDays, setCachedDays] = useState<Set<string>>(new Set());
  const [refreshingDate, setRefreshingDate] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const markCached = useCallback((day: string) => {
    setCachedDays((prev) => new Set(prev).add(day));
  }, []);

  /** Single-day search: past dates are cache-first, today always goes to VTOP. */
  const load = useCallback(
    async (force = false) => {
      if (!isSupported || !date) return;
      setState('loading');
      setError('');
      setMode('search');
      const past = isPastDate(date);
      try {
        if (past && !force) {
          const cached = await readBiometricCache(authId, date);
          if (cached) {
            setPunches(cached);
            markCached(toDisplayDate(date));
            setState('done');
            return;
          }
        }
        const parsed = parseBiometricHistory(
          await network.getBiometricHistory(toVtopDate(date, campus)),
        );
        setPunches(parsed);
        if (past) {
          await writeBiometricCache(authId, date, parsed);
          markCached(toDisplayDate(date));
        }
        setState('done');
      } catch (e: any) {
        setPunches([]);
        setError(e?.message || 'Could not load the biometric log.');
        setState('error');
      }
    },
    [isSupported, campus, date, network, authId, markCached],
  );

  /** Sequential single-day fetches; VTOP only accepts one fromDate per request. */
  const loadPastHistory = useCallback(async () => {
    if (!isSupported) return;
    cancelRef.current = false;
    const dates = recentPastDates(HISTORY_DAYS);
    setMode('history');
    setHistory([]);
    setError('');
    setHistoryCancelled(false);
    setHistoryState('loading');
    setCachedDays(new Set());
    setProgress({ fetched: 0, total: dates.length, failed: 0 });

    const collected: BiometricPunch[] = [];
    let failed = 0;
    let fetched = 0;
    for (const iso of dates) {
      if (cancelRef.current) break;
      const day = toDisplayDate(iso);
      try {
        const cached = await readBiometricCache(authId, iso);
        const parsed = cached
          ? cached
          : parseBiometricHistory(
              await network.getBiometricHistory(toVtopDate(iso, campus)),
            );
        if (!cached) await writeBiometricCache(authId, iso, parsed);
        collected.push(...parsed);
        markCached(day);
      } catch {
        failed++;
      }
      fetched++;
      setProgress({ fetched, total: dates.length, failed });
      setHistory([...collected]);
    }
    setHistoryState('done');
  }, [isSupported, campus, authId, network, markCached]);

  const cancelHistory = useCallback(() => {
    cancelRef.current = true;
    setHistoryCancelled(true);
  }, []);

  /** Force a fresh fetch for one cached day and replace it in the current view. */
  const refreshDay = useCallback(
    async (day: string) => {
      const iso = fromVtopDate(day);
      if (!isPastDate(iso) || refreshingDate) return;
      setRefreshingDate(day);
      setError('');
      try {
        const parsed = parseBiometricHistory(
          await network.getBiometricHistory(toVtopDate(iso, campus)),
        );
        await writeBiometricCache(authId, iso, parsed);
        markCached(day);
        if (mode === 'history') {
          setHistory((prev) => [
            ...prev.filter((punch) => punch.punchDate !== day),
            ...parsed,
          ]);
        } else {
          setPunches(parsed);
        }
      } catch (e: any) {
        setError(e?.message || `Could not refresh ${day}.`);
      } finally {
        setRefreshingDate(null);
      }
    },
    [network, campus, authId, mode, refreshingDate, markCached],
  );

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void load();
  };

  const activePunches = mode === 'history' ? history : punches;
  const groups = useMemo(
    () => groupPunchesByDate(activePunches),
    [activePunches],
  );
  const busy =
    state === 'loading' ||
    historyState === 'loading' ||
    refreshingDate !== null;

  const statusText = (() => {
    if (historyState === 'loading')
      return `Fetched ${progress.fetched} of ${progress.total} days`;
    if (error && state !== 'error') return error;
    if (mode === 'history' && historyState === 'done') {
      const parts = [
        `${history.length} punch${history.length === 1 ? '' : 'es'} from ${progress.fetched} day${progress.fetched === 1 ? '' : 's'}`,
      ];
      if (progress.failed)
        parts.push(
          `${progress.failed} day${progress.failed === 1 ? '' : 's'} failed`,
        );
      if (historyCancelled) parts.push('stopped early');
      return parts.join(' · ');
    }
    if (state === 'loading') return 'Loading punches…';
    if (state === 'done')
      return `${punches.length} punch${punches.length === 1 ? '' : 'es'} on ${toDisplayDate(date)}`;
    return '';
  })();

  return (
    <div className="h-full flex flex-col bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface) overflow-hidden text-left">
      <div className="flex-1 overflow-y-auto custom-scrollbar px-4 md:px-8 lg:px-10 xl:px-12 pb-32 pt-4">
        <div className="mx-auto w-full max-w-3xl flex flex-col gap-4">
          {!isSupported ? (
            <EmptyState
              icon={() => <MtrlIcon name="face" className="text-[40px]" />}
              msg="Only available on VIT-AP and VIT Bhopal"
              subMsg="The Biometric Log is not available on this campus."
            />
          ) : (
            <>
              <form
                onSubmit={handleSubmit}
                className="flex flex-col sm:flex-row sm:items-end gap-3"
              >
                <div className="flex flex-col gap-1.5 flex-1 min-w-0">
                  <label
                    htmlFor="biometric-date"
                    className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-(--mtrl-sys-color-on-surface-variant)"
                  >
                    <MtrlIcon name="calendar_month" className="text-[16px]" />
                    Punch date
                  </label>
                  <input
                    id="biometric-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    disabled={busy}
                    className="w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container) border border-(--mtrl-sys-color-outline-variant) text-sm font-bold text-(--mtrl-sys-color-on-surface) outline-none transition-colors hover:bg-(--mtrl-sys-color-surface-container-high) focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) disabled:opacity-60"
                  />
                </div>
                <MtrlButton
                  type="button"
                  variant="filled"
                  size="m"
                  icon="search"
                  disabled={busy || !date}
                  text={
                    state === 'loading' && mode === 'search'
                      ? 'Searching…'
                      : 'Search'
                  }
                  onClick={() => void load()}
                />
              </form>

              <div className="flex flex-col sm:flex-row gap-3">
                <MtrlButton
                  type="button"
                  variant="tonal"
                  size="m"
                  icon="history"
                  disabled={busy}
                  text={
                    historyState === 'loading'
                      ? 'Loading history…'
                      : `Load past ${HISTORY_DAYS} days`
                  }
                  onClick={() => void loadPastHistory()}
                  className="flex-1"
                />
                {historyState === 'loading' && (
                  <MtrlButton
                    type="button"
                    variant="text"
                    size="m"
                    text="Cancel"
                    onClick={cancelHistory}
                  />
                )}
              </div>

              {statusText && (
                <p
                  aria-live="polite"
                  className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant) px-1"
                >
                  {statusText}
                </p>
              )}

              {historyState === 'loading' && (
                <div
                  role="status"
                  aria-busy="true"
                  aria-label="Loading past history"
                  className="h-1.5 w-full overflow-hidden rounded-full bg-(--mtrl-sys-color-surface-container-highest)"
                >
                  <div
                    className="h-full rounded-full bg-(--mtrl-sys-color-primary) transition-[width] duration-200 motion-reduce:transition-none"
                    style={{
                      width: `${progress.total ? (progress.fetched / progress.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              )}

              {state === 'error' && mode === 'search' ? (
                <div role="alert">
                  <StateTile
                    iconName="error"
                    title="Unable to load biometric log"
                    message={error}
                    action={
                      <MtrlButton
                        variant="filled"
                        text="Retry"
                        onClick={() => void load()}
                      />
                    }
                  />
                </div>
              ) : (state === 'loading' && mode === 'search') ||
                (historyState === 'loading' && activePunches.length === 0) ? (
                <div
                  className="flex flex-col gap-2"
                  role="status"
                  aria-busy="true"
                  aria-label="Loading punches"
                >
                  <div className="h-8 w-1/3 rounded-xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse" />
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-14 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse"
                    />
                  ))}
                </div>
              ) : activePunches.length === 0 ? (
                <StateTile
                  iconName="search_off"
                  title="No punches found"
                  message={
                    mode === 'history'
                      ? `No biometric punches were recorded in the last ${HISTORY_DAYS} days.`
                      : 'No biometric punches were recorded for the selected date.'
                  }
                  action={
                    mode === 'search' ? (
                      <MtrlButton
                        variant="tonal"
                        text="Try again"
                        onClick={() => void load()}
                      />
                    ) : undefined
                  }
                />
              ) : (
                <div className="flex flex-col gap-5">
                  <p className="sr-only">
                    {activePunches.length} biometric punch
                    {activePunches.length === 1 ? '' : 'es'}, grouped by day
                    with the most recent day first.
                  </p>
                  {groups.map((group) => {
                    const summary = summarizePunches(group.punches);
                    const cached = cachedDays.has(group.date);
                    return (
                      <section
                        key={group.date}
                        className="flex flex-col gap-2"
                        aria-label={`Punches on ${group.date}`}
                      >
                        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1">
                          <h2 className="text-sm font-bold text-(--mtrl-sys-color-on-surface)">
                            {group.date}
                          </h2>
                          <div className="flex items-center gap-2">
                            {summary.firstIn && (
                              <p className="text-[11px] font-bold text-(--mtrl-sys-color-on-surface-variant)">
                                In {summary.firstIn} · Out {summary.lastOut} ·{' '}
                                {summary.count} punch
                                {summary.count === 1 ? '' : 'es'}
                              </p>
                            )}
                            {cached && <Badge>Cached</Badge>}
                            {cached && (
                              <MtrlIconButton
                                icon="refresh"
                                size="xs"
                                variant="standard"
                                disabled={refreshingDate !== null}
                                ariaLabel={`Refresh punches for ${group.date}`}
                                onClick={() => void refreshDay(group.date)}
                              />
                            )}
                          </div>
                        </header>
                        <ol className="flex flex-col gap-[2px]">
                          {group.punches.map((punch, index) => {
                            const total = group.punches.length;
                            const shape =
                              total === 1
                                ? 'rounded-[18px]'
                                : index === 0
                                  ? 'rounded-t-[18px] rounded-b-[4px]'
                                  : index === total - 1
                                    ? 'rounded-t-[4px] rounded-b-[18px]'
                                    : 'rounded-[4px]';
                            return (
                              <li
                                key={`${punch.punchDate}-${punch.punchTime}-${index}`}
                                className={`${shape} flex min-h-13 items-center gap-3 px-4 py-2.5 bg-(--mtrl-sys-color-surface-container)`}
                              >
                                <span className="w-16 shrink-0 text-sm font-bold text-(--mtrl-sys-color-primary)">
                                  {punch.punchTime}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block text-sm font-semibold leading-tight text-(--mtrl-sys-color-on-surface) wrap-break-word">
                                    {punch.venue}
                                  </span>
                                  <span className="mt-0.5 block text-[11px] font-medium text-(--mtrl-sys-color-on-surface-variant)">
                                    Sl.No {punch.slNo}
                                  </span>
                                </span>
                              </li>
                            );
                          })}
                        </ol>
                      </section>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default BiometricPage;
