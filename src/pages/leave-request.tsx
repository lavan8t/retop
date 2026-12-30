import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  MtrlButton,
  MtrlButtonGroup,
  MtrlIcon,
  MtrlIconButton,
} from '../components/mtrl';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { SearchableDropdown } from '../components/ui/SearchableDropdown';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { LeaveEntry, LeaveFormSpec } from '../types/vtop';
import {
  isActiveLeaveStatus,
  parseLeaveActionMsg,
  parseLeaveInitForm,
} from '../parsers/leave';
import { parseVtopDate, toTitleCase } from '../utils/formatting';
import { isOfflineEnv } from '../utils/offlineEnv';
import { refreshEventFor } from '../utils/routes';
import { useNavigationGuard } from '../utils/navigationGuard';
import { useAppStore } from '../store/appStore';

interface LeaveRequestPageProps {
  network: VTOPNetwork;
}

type Tab = 'requests' | 'apply';

const MONTH_SHORT = [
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
];

function splitLeaveDateTime(raw: string): { date: string; time: string } {
  if (!raw) return { date: '', time: '' };
  const timeMatch = raw.match(/\b(\d{1,2}:\d{2}(?:\s*[AP]M)?)\b/i);
  const time = timeMatch ? timeMatch[1].replace(/\s+/, ' ').toUpperCase() : '';
  const datePart = timeMatch
    ? raw.replace(timeMatch[0], '').trim()
    : raw.trim();
  const parsed = parseVtopDate(datePart);
  if (!parsed) return { date: datePart, time };
  const curYear = new Date().getFullYear();
  const d = parsed.getDate();
  const m = MONTH_SHORT[parsed.getMonth()];
  const y = parsed.getFullYear();
  return {
    date: y === curYear ? `${d} ${m}` : `${d} ${m} ${y}`,
    time,
  };
}

function classifyLeaveStatus(status: string) {
  const lower = (status || '').toLowerCase();
  const isCancelledOrRejected =
    lower.includes('cancel') ||
    lower.includes('reject') ||
    lower.includes('declin') ||
    lower.includes('deni');
  const isOverridden = !isCancelledOrRejected && lower.includes('overrid');
  const isApproved =
    !isCancelledOrRejected &&
    !isOverridden &&
    !lower.includes('pending') &&
    !lower.includes('await') &&
    lower.includes('approv');
  const isPending = !isApproved && !isCancelledOrRejected && !isOverridden;
  return { isCancelledOrRejected, isOverridden, isApproved, isPending };
}

export const LeaveRequestPage: React.FC<LeaveRequestPageProps> = ({
  network,
}) => {
  const isOffline = useMemo(isOfflineEnv, []);
  const draft = useAppStore((s) => s.leaveDraft);
  const setDraft = useAppStore((s) => s.setLeaveDraft);
  const clearDraft = useAppStore((s) => s.clearLeaveDraft);

  const activeTab = isOffline ? 'requests' : draft.activeTab;
  const setActiveTab = (tab: Tab) => setDraft({ activeTab: tab });
  const {
    leaveCode,
    visitingPlace,
    fromDate,
    fromTime,
    toDate,
    toTime,
    reason,
    contactNumber,
  } = draft;
  const setLeaveCode = (v: string) => setDraft({ leaveCode: v });
  const setVisitingPlace = (v: string) => setDraft({ visitingPlace: v });
  const setFromDate = (v: string) => setDraft({ fromDate: v });
  const setFromTime = (v: string) => setDraft({ fromTime: v });
  const setToDate = (v: string) => setDraft({ toDate: v });
  const setToTime = (v: string) => setDraft({ toTime: v });
  const setReason = (v: string) => setDraft({ reason: v });
  const setContactNumber = (v: string) => setDraft({ contactNumber: v });

  const [formSpec, setFormSpec] = useState<LeaveFormSpec | null>(null);

  const [statusRows, setStatusRows] = useState<LeaveEntry[]>([]);
  const [historyRows, setHistoryRows] = useState<LeaveEntry[]>([]);
  const [loadingInit, setLoadingInit] = useState(false);
  const [loadingLists, setLoadingLists] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [expandedLeaveKey, setExpandedLeaveKey] = useState<string | null>(null);

  const hasDraft = Boolean(
    !isOffline &&
    (submitting ||
      leaveCode ||
      visitingPlace.trim() ||
      fromDate ||
      fromTime ||
      toDate ||
      toTime ||
      reason.trim() ||
      contactNumber.trim()),
  );

  useNavigationGuard(
    hasDraft,
    {
      title: 'Unsaved Leave Application',
      message:
        'Are you sure you want to discard these changes? Your filled form stays saved until you submit or clear it.',
      confirmText: 'Leave',
      cancelText: 'Stay',
    },
    'leave-request-draft',
  );

  const handleClearDraft = async () => {
    const confirmed = await showAlertDialog({
      title: 'Discard Leave Draft?',
      message: 'Are you sure you want to discard these filled fields?',
      confirmText: 'Discard',
      cancelText: 'Keep',
    });
    if (!confirmed) return;
    clearDraft();
    setActiveTab('apply');
  };

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const loadForm = useCallback(async () => {
    if (isOffline) return;
    setLoadingInit(true);
    try {
      const html = await network.getLeaveInit();
      setFormSpec(parseLeaveInitForm(html));
    } catch (e) {
      console.error('Leave init error:', e);
    } finally {
      setLoadingInit(false);
    }
  }, [network, isOffline]);

  const loadLists = useCallback(
    async (force = false) => {
      setLoadingLists(true);
      try {
        const [status, history] = await Promise.all([
          network.getLeaveStatus(force),
          network.getLeaveHistory(force),
        ]);
        setStatusRows(status);
        setHistoryRows(history);
      } catch (e) {
        console.error('Leave list load error:', e);
      } finally {
        setLoadingLists(false);
      }
    },
    [network],
  );

  useEffect(() => {
    void loadForm();
    void loadLists(false);
    const onRefresh = () => {
      void loadForm();
      void loadLists(true);
    };
    const event = refreshEventFor('leaveRequest');
    window.addEventListener(event, onRefresh);
    return () => window.removeEventListener(event, onRefresh);
  }, [loadForm, loadLists]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !leaveCode ||
      !visitingPlace.trim() ||
      !fromDate ||
      !fromTime ||
      !toDate ||
      !toTime ||
      !reason.trim()
    ) {
      await showAlertDialog({
        title: 'Missing Information',
        message:
          'Fill in leave type, visiting place, dates, times, and reason.',
        variant: 'error',
      });
      return;
    }

    setSubmitting(true);
    try {
      const html = await network.submitLeaveRequest({
        endpoint: formSpec?.submitUrl,
        control: formSpec?.submitControl,
        hiddenFields: formSpec?.hiddenFields,
        leaveCode,
        visitingPlace: visitingPlace.trim(),
        leaveFromDate: fromDate,
        fromTime,
        leaveToDate: toDate,
        toTime,
        reason: reason.trim(),
        contactFieldName: formSpec?.contactFieldName,
        contactNumber: contactNumber.trim() || undefined,
      });
      const res = parseLeaveActionMsg(html);
      await showAlertDialog({
        title: res.ok ? 'Leave Submitted' : 'Request Failed',
        message: res.text,
        variant: res.ok ? 'default' : 'error',
      });
      if (res.ok) {
        clearDraft();
        void loadLists(true);
      }
    } catch (err: any) {
      await showAlertDialog({
        title: 'Submission Error',
        message: err?.message || 'Unable to submit leave request.',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async (entry: LeaveEntry) => {
    if (!entry.id) return;
    setCancellingId(entry.id);
    try {
      const html = await network.cancelLeaveRequest(
        entry.id,
        entry.cancelUrl,
        entry.cancelControl,
      );
      const res = parseLeaveActionMsg(html);
      await showAlertDialog({
        title: res.ok ? 'Leave Cancelled' : 'Cancellation Notice',
        message: res.text,
        variant: res.ok ? 'default' : 'error',
      });
      await loadLists(true);
    } catch (err: any) {
      await showAlertDialog({
        title: 'Cancel Error',
        message: err?.message || 'Unable to cancel leave request.',
        variant: 'error',
      });
    } finally {
      setCancellingId(null);
    }
  };

  const handleReuse = (entry: LeaveEntry) => {
    const matched = formSpec?.leaveTypes.find(
      (o) =>
        o.label.toLowerCase() === entry.leaveType.toLowerCase() ||
        o.label.toLowerCase().includes(entry.leaveType.toLowerCase()),
    );
    if (matched) setLeaveCode(matched.value);
    if (entry.place) setVisitingPlace(entry.place);
    if (entry.reason) setReason(entry.reason);
    if (entry.contactNo) setContactNumber(entry.contactNo);
    setActiveTab('apply');
  };

  const historyGroups = useMemo(() => {
    const statusIds = new Set(statusRows.map((s) => s.id).filter(Boolean));
    const filtered = historyRows.filter((h) => !h.id || !statusIds.has(h.id));
    const byYear = new Map<string, LeaveEntry[]>();
    for (const item of filtered) {
      const y =
        (item.fromDateTime || item.appliedDate || '').match(
          /\b(20\d{2})\b/,
        )?.[1] || 'Previous Requests';
      const list = byYear.get(y) || [];
      list.push(item);
      byYear.set(y, list);
    }
    return Array.from(byYear.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [statusRows, historyRows]);

  const renderScheduleBox = (item: LeaveEntry, boxBg: string) => {
    const from = splitLeaveDateTime(item.fromDateTime);
    const to = splitLeaveDateTime(item.toDateTime);
    if (!from.date && !to.date) return null;
    return (
      <div
        className={`rounded-[16px] ${boxBg} px-4 py-3 flex items-center justify-between gap-3`}
      >
        <div className="min-w-0 flex flex-col gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-(--mtrl-sys-color-on-surface-variant)">
            From
          </span>
          <span className="text-[16px] font-bold leading-tight">
            {from.date || '—'}
          </span>
          {from.time && (
            <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
              {from.time}
            </span>
          )}
        </div>
        <MtrlIcon
          name="arrow_forward"
          className="text-[18px] text-(--mtrl-sys-color-on-surface-variant) shrink-0"
        />
        <div className="min-w-0 flex flex-col items-end text-right gap-0.5">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-(--mtrl-sys-color-on-surface-variant)">
            To
          </span>
          <span className="text-[16px] font-bold leading-tight">
            {to.date || '—'}
          </span>
          {to.time && (
            <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
              {to.time}
            </span>
          )}
        </div>
      </div>
    );
  };

  const renderOngoingCard = (item: LeaveEntry, idx: number) => {
    const { isPending } = classifyLeaveStatus(item.status);
    const active = isActiveLeaveStatus(item.status);
    const cardBg = isPending
      ? 'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)'
      : 'bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)';
    const muted = isPending
      ? 'text-(--mtrl-sys-color-on-primary-container)/80'
      : 'text-(--mtrl-sys-color-on-surface-variant)';
    const insetBg = isPending
      ? 'bg-(--mtrl-sys-color-surface)/25'
      : 'bg-(--mtrl-sys-color-surface-container)';

    return (
      <div
        key={`ongoing-${item.id || idx}`}
        className={`rounded-[24px] p-5 flex flex-col gap-3.5 ${cardBg}`}
      >
        <div className="flex flex-col gap-0.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-[22px] font-bold leading-tight truncate">
              {toTitleCase(item.place || item.leaveType || 'Hostel Leave')}
            </h3>
            {item.id && (
              <span className={`text-xs font-medium shrink-0 pt-1 ${muted}`}>
                {item.id}
              </span>
            )}
          </div>
          {item.leaveType && (
            <p className="text-sm font-semibold leading-snug">
              {toTitleCase(item.leaveType)}
            </p>
          )}
          {item.status && (
            <p className={`text-sm leading-snug ${muted}`}>{item.status}</p>
          )}
        </div>

        {renderScheduleBox(item, insetBg)}

        {item.reason && (
          <div className="flex flex-col gap-0.5">
            <span className={`text-[11px] font-medium ${muted}`}>Reason</span>
            <p className="text-sm leading-snug">{item.reason}</p>
          </div>
        )}

        {!isOffline && (
          <div className="flex items-center justify-end gap-2 pt-0.5">
            <MtrlButton
              variant="text"
              size="s"
              text="Reuse"
              onClick={() => handleReuse(item)}
            />
            {active && item.id && (
              <MtrlButton
                variant="tonal"
                size="s"
                disabled={cancellingId === item.id}
                text={cancellingId === item.id ? 'Cancelling...' : 'Cancel'}
                onClick={() => handleCancel(item)}
              />
            )}
          </div>
        )}
      </div>
    );
  };

  const renderRequests = () => {
    const hasAny = statusRows.length > 0 || historyGroups.length > 0;
    if (loadingLists && !hasAny) {
      return (
        <div className="flex flex-col gap-[2px]">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 bg-(--mtrl-sys-color-surface-container) first:rounded-t-[18px] last:rounded-b-[18px] rounded-[4px] animate-pulse"
            />
          ))}
        </div>
      );
    }
    if (!hasAny) {
      return (
        <EmptyState
          icon={() => <MtrlIcon name="luggage" className="text-[40px]" />}
          msg="No leave requests yet"
          subMsg="Ongoing applications and past hostel leave history appear here."
        />
      );
    }

    return (
      <div className="flex flex-col gap-5">
        {statusRows.length > 0 && (
          <section className="flex flex-col gap-2.5">
            <h2 className="text-[15px] font-bold text-(--mtrl-sys-color-primary) px-1">
              Ongoing leave
            </h2>
            <div className="flex flex-col gap-3">
              {statusRows.map((item, idx) => renderOngoingCard(item, idx))}
            </div>
          </section>
        )}

        {historyGroups.map(([year, groupItems]) => (
          <section key={year} className="flex flex-col gap-2">
            <h2 className="text-base font-bold text-(--mtrl-sys-color-on-surface) px-1">
              {year}
            </h2>
            <div className="flex flex-col gap-[2px]">
              {groupItems.map((item, idx) => {
                const rowKey = `${year}-${item.id || item.fromDateTime}-${idx}`;
                const expanded = expandedLeaveKey === rowKey;
                const { isCancelledOrRejected, isOverridden, isPending } =
                  classifyLeaveStatus(item.status);
                const from = splitLeaveDateTime(item.fromDateTime);
                const to = splitLeaveDateTime(item.toDateTime);
                const dateRange = [from.date, to.date]
                  .filter(Boolean)
                  .join(' - ');

                if (expanded) {
                  const cardBg = isPending
                    ? 'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)'
                    : 'bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)';
                  const muted = isPending
                    ? 'text-(--mtrl-sys-color-on-primary-container)/80'
                    : 'text-(--mtrl-sys-color-on-surface-variant)';
                  const insetBg = isPending
                    ? 'bg-(--mtrl-sys-color-surface)/25'
                    : 'bg-(--mtrl-sys-color-surface-container)';
                  return (
                    <div
                      key={rowKey}
                      className={`my-1.5 rounded-[24px] p-5 flex flex-col gap-3.5 ${cardBg}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex flex-col gap-0.5">
                          <h3 className="text-[20px] font-bold leading-tight truncate">
                            {toTitleCase(
                              item.place || item.leaveType || 'Hostel Leave',
                            )}
                          </h3>
                          {item.id && (
                            <span className={`text-xs ${muted}`}>
                              {item.id}
                            </span>
                          )}
                          {item.status && (
                            <span
                              className={`text-xs font-medium mt-0.5 ${
                                isCancelledOrRejected
                                  ? 'text-(--mtrl-sys-color-error)'
                                  : muted
                              }`}
                            >
                              {item.status}
                            </span>
                          )}
                        </div>
                        <MtrlIconButton
                          icon="close"
                          variant="standard"
                          size="s"
                          ariaLabel="Close details"
                          onClick={() => setExpandedLeaveKey(null)}
                        />
                      </div>
                      {renderScheduleBox(item, insetBg)}
                      {item.leaveType && (
                        <div className="flex flex-col gap-0.5">
                          <span className={`text-[11px] font-medium ${muted}`}>
                            Leave Type
                          </span>
                          <p className="text-sm">
                            {toTitleCase(item.leaveType)}
                          </p>
                        </div>
                      )}
                      {item.reason && (
                        <div className="flex flex-col gap-0.5">
                          <span className={`text-[11px] font-medium ${muted}`}>
                            Reason
                          </span>
                          <p className="text-sm">{item.reason}</p>
                        </div>
                      )}
                      {item.approvedBy && (
                        <div className="flex flex-col gap-0.5">
                          <span className={`text-[11px] font-medium ${muted}`}>
                            Approved By
                          </span>
                          <p className="text-sm">{item.approvedBy}</p>
                        </div>
                      )}
                      {!isOffline && (
                        <div className="flex justify-end pt-0.5">
                          <MtrlButton
                            variant="tonal"
                            size="s"
                            text="Reuse"
                            onClick={() => handleReuse(item)}
                          />
                        </div>
                      )}
                    </div>
                  );
                }

                const shape =
                  groupItems.length <= 1
                    ? 'rounded-[18px]'
                    : idx === 0
                      ? 'rounded-t-[18px] rounded-b-[4px]'
                      : idx === groupItems.length - 1
                        ? 'rounded-t-[4px] rounded-b-[18px]'
                        : 'rounded-[4px]';
                const containerColors = isPending
                  ? 'bg-(--mtrl-sys-color-primary-container) text-(--mtrl-sys-color-on-primary-container)'
                  : isOverridden
                    ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                    : 'bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)';
                const mutedColor = isPending
                  ? 'text-(--mtrl-sys-color-on-primary-container)/80'
                  : isOverridden
                    ? 'text-(--mtrl-sys-color-on-secondary-container)/80'
                    : 'text-(--mtrl-sys-color-on-surface-variant)';

                return (
                  <button
                    key={rowKey}
                    type="button"
                    onClick={() => setExpandedLeaveKey(rowKey)}
                    className={`w-full text-left border-0 ${shape} ${containerColors} px-4 py-3 flex items-center gap-3 cursor-pointer hover:brightness-105 transition-all`}
                  >
                    <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                      <p className="text-[16px] font-bold leading-snug truncate">
                        {toTitleCase(
                          item.place || item.leaveType || 'Hostel Leave',
                        )}
                      </p>
                      {dateRange && (
                        <p className={`text-xs truncate ${mutedColor}`}>
                          {dateRange}
                        </p>
                      )}
                      {item.status && (
                        <p
                          className={`text-xs leading-snug ${
                            isCancelledOrRejected
                              ? 'text-(--mtrl-sys-color-error)'
                              : mutedColor
                          }`}
                        >
                          {item.status}
                        </p>
                      )}
                    </div>
                    {isPending && (
                      <MtrlIcon
                        name="warning"
                        className="text-[22px] text-(--mtrl-sys-color-tertiary) shrink-0"
                      />
                    )}
                    {isCancelledOrRejected && (
                      <MtrlIcon
                        name="close"
                        className="text-[22px] text-(--mtrl-sys-color-error) shrink-0"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    );
  };

  return (
    <div className="h-full w-full overflow-y-auto custom-scrollbar bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface)">
      <div className="w-full max-w-2xl mx-auto px-4 md:px-6 lg:pr-14 pb-28 pt-3 flex flex-col gap-4">
        {!isOffline && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <MtrlButtonGroup
              ariaLabel="Leave tabs"
              size="s"
              variant="tonal"
              options={[
                {
                  value: 'requests' as Tab,
                  label: 'Requests',
                  text: 'Requests',
                  icon: 'luggage',
                },
                {
                  value: 'apply' as Tab,
                  label: 'Apply',
                  text: 'Apply',
                  icon: 'add',
                },
              ]}
              value={activeTab}
              onChange={setActiveTab}
            />

            {formSpec?.approver && (
              <div className="px-3.5 py-1.5 rounded-full bg-(--mtrl-sys-color-surface-container-high) text-xs text-(--mtrl-sys-color-on-surface-variant)">
                Proctor:{' '}
                <span className="font-bold text-(--mtrl-sys-color-on-surface)">
                  {formSpec.approver}
                </span>
              </div>
            )}
          </div>
        )}

        {activeTab === 'requests' ? (
          renderRequests()
        ) : !loadingInit && formSpec && !formSpec.formAvailable ? (
          <EmptyState
            icon={() => <MtrlIcon name="luggage" className="text-[40px]" />}
            msg="Leave application unavailable"
            subMsg={
              formSpec.message ||
              'VTOP is currently not accepting hostel leave requests for this account.'
            }
          />
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-(--mtrl-sys-color-surface-container) rounded-3xl p-5 md:p-6 flex flex-col gap-4"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <SearchableDropdown
                label="Leave Type"
                required
                placeholder="— Choose Leave Type —"
                options={formSpec?.leaveTypes || []}
                value={leaveCode}
                loading={loadingInit}
                onChange={setLeaveCode}
              />

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  Visiting Place
                </label>
                <input
                  type="text"
                  maxLength={150}
                  value={visitingPlace}
                  onChange={(e) => setVisitingPlace(e.target.value)}
                  placeholder="City / hometown / destination"
                  className="w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-sm text-(--mtrl-sys-color-on-surface) placeholder:text-(--mtrl-sys-color-on-surface-variant)/60 outline-none focus:border-(--mtrl-sys-color-primary)"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  From Date
                </label>
                <input
                  type="date"
                  min={todayStr}
                  value={fromDate}
                  onChange={(e) => {
                    setFromDate(e.target.value);
                    if (toDate && e.target.value > toDate) {
                      setToDate(e.target.value);
                    }
                  }}
                  className="w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-sm text-(--mtrl-sys-color-on-surface) outline-none focus:border-(--mtrl-sys-color-primary)"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  From Time
                </label>
                <input
                  type="time"
                  value={fromTime}
                  onChange={(e) => setFromTime(e.target.value)}
                  className="w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-sm text-(--mtrl-sys-color-on-surface) outline-none focus:border-(--mtrl-sys-color-primary)"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  To Date
                </label>
                <input
                  type="date"
                  min={fromDate || todayStr}
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-sm text-(--mtrl-sys-color-on-surface) outline-none focus:border-(--mtrl-sys-color-primary)"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  To Time
                </label>
                <input
                  type="time"
                  value={toTime}
                  onChange={(e) => setToTime(e.target.value)}
                  className="w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-sm text-(--mtrl-sys-color-on-surface) outline-none focus:border-(--mtrl-sys-color-primary)"
                />
              </div>
            </div>

            {formSpec?.contactFieldName && (
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  Contact Number
                </label>
                <input
                  type="tel"
                  value={contactNumber}
                  onChange={(e) => setContactNumber(e.target.value)}
                  placeholder="Emergency contact phone"
                  className="w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-sm text-(--mtrl-sys-color-on-surface) placeholder:text-(--mtrl-sys-color-on-surface-variant)/60 outline-none focus:border-(--mtrl-sys-color-primary)"
                />
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                Reason
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Purpose of leave"
                className="w-full p-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-sm text-(--mtrl-sys-color-on-surface) placeholder:text-(--mtrl-sys-color-on-surface-variant)/60 outline-none focus:border-(--mtrl-sys-color-primary) resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              {hasDraft && !submitting && (
                <MtrlButton
                  variant="text"
                  size="m"
                  text="Clear"
                  onClick={handleClearDraft}
                />
              )}
              <MtrlButton
                type="submit"
                variant="filled"
                size="m"
                disabled={submitting || loadingInit}
                text={submitting ? 'Submitting...' : 'Submit Leave Application'}
              />
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
