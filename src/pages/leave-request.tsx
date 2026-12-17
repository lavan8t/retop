import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Add,
  Autorenew,
  Cancel,
  EventBusy,
  History,
  HourglassEmpty,
  Luggage,
  Person,
  Schedule,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import { SearchableDropdown } from '../components/ui/SearchableDropdown';
import { StatusBadge } from '../components/late-hour/StatusBadge';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { LeaveEntry, LeaveFormSpec } from '../types/vtop';
import {
  isActiveLeaveStatus,
  parseLeaveActionMsg,
  parseLeaveInitForm,
  parseLeaveRows,
} from '../parsers/leave';

interface LeaveRequestPageProps {
  network: VTOPNetwork;
}

type Tab = 'apply' | 'status' | 'history';

const isOfflineEnv = () =>
  typeof window !== 'undefined' &&
  (!!(window as any).__RETOP_OFFLINE__ ||
    window.location.pathname.includes('offline') ||
    window.location.hostname.includes('web.app') ||
    window.location.protocol === 'file:');

export const LeaveRequestPage: React.FC<LeaveRequestPageProps> = ({
  network,
}) => {
  const isOffline = useMemo(isOfflineEnv, []);
  const [activeTab, setActiveTab] = useState<Tab>(() =>
    isOffline ? 'status' : 'apply',
  );

  const [formSpec, setFormSpec] = useState<LeaveFormSpec | null>(null);
  const [leaveCode, setLeaveCode] = useState('');
  const [visitingPlace, setVisitingPlace] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [fromTime, setFromTime] = useState('');
  const [toDate, setToDate] = useState('');
  const [toTime, setToTime] = useState('');
  const [reason, setReason] = useState('');
  const [contactNumber, setContactNumber] = useState('');

  const [statusRows, setStatusRows] = useState<LeaveEntry[]>([]);
  const [historyRows, setHistoryRows] = useState<LeaveEntry[]>([]);
  const [loadingInit, setLoadingInit] = useState(false);
  const [loadingLists, setLoadingLists] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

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
        const [statusHtml, historyHtml] = await Promise.all([
          network.getLeaveStatus(force),
          network.getLeaveHistory(force),
        ]);
        setStatusRows(parseLeaveRows(statusHtml));
        setHistoryRows(parseLeaveRows(historyHtml));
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
    window.addEventListener('retop-refresh-leave-request', onRefresh);
    return () =>
      window.removeEventListener('retop-refresh-leave-request', onRefresh);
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
        setVisitingPlace('');
        setFromDate('');
        setFromTime('');
        setToDate('');
        setToTime('');
        setReason('');
        setActiveTab('status');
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

  const renderCards = (items: LeaveEntry[], isStatusTab: boolean) => {
    if (loadingLists && items.length === 0) {
      return (
        <div className="py-12 text-center text-sm text-(--text-muted)">
          Loading leave records...
        </div>
      );
    }
    if (items.length === 0) {
      return (
        <EmptyState
          icon={isStatusTab ? HourglassEmpty : EventBusy}
          msg={
            isStatusTab ? 'No pending leave requests' : 'No leave history yet'
          }
          subMsg={
            isStatusTab
              ? 'Active and pending hostel leave applications appear here.'
              : 'Past approved, rejected, and cancelled leaves appear here.'
          }
        />
      );
    }
    return (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item, idx) => {
          const active = isActiveLeaveStatus(item.status);
          return (
            <div
              key={`${item.id || item.fromDateTime}-${idx}`}
              className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-4 md:p-5 flex flex-col gap-3 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-base font-bold text-(--text-main) truncate">
                    {item.place || 'Hostel Leave'}
                  </p>
                  <p className="text-xs font-semibold text-(--accent-base) mt-0.5">
                    {item.leaveType || 'Leave'}
                  </p>
                </div>
                <StatusBadge status={item.status || 'Unknown'} />
              </div>

              {item.reason && (
                <p className="text-xs text-(--text-muted) line-clamp-2">
                  {item.reason}
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs text-(--text-muted) pt-1 border-t border-(--border-dim)/25">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Schedule className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.fromDateTime || '—'}</span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <Schedule className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{item.toDateTime || '—'}</span>
                </div>
                {item.approvedBy && (
                  <div className="col-span-2 flex items-center gap-1.5 truncate">
                    <Person className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.approvedBy}</span>
                  </div>
                )}
              </div>

              {!isOffline && (
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleReuse(item)}
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-(--bg-main) border border-(--border-dim)/60 text-(--text-main) hover:bg-(--accent-base) hover:text-(--text-inverse) transition-colors cursor-pointer"
                  >
                    <Autorenew className="w-3.5 h-3.5" />
                    <span>Reuse</span>
                  </button>
                  {isStatusTab && active && item.id && (
                    <button
                      type="button"
                      disabled={cancellingId === item.id}
                      onClick={() => handleCancel(item)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold bg-(--md-sys-color-error-container) text-(--md-sys-color-on-error-container) hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                    >
                      <Cancel className="w-3.5 h-3.5" />
                      <span>
                        {cancellingId === item.id ? 'Cancelling...' : 'Cancel'}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 md:px-6 pb-20 pt-3 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 bg-(--bg-surface) p-1.5 rounded-2xl border border-(--border-dim)/40">
          {!isOffline && (
            <button
              type="button"
              onClick={() => setActiveTab('apply')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                activeTab === 'apply'
                  ? 'bg-(--accent-base) text-(--text-inverse)'
                  : 'text-(--text-muted) hover:text-(--text-main)'
              }`}
            >
              <Add className="w-4 h-4" />
              <span>Apply</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'status'
                ? 'bg-(--accent-base) text-(--text-inverse)'
                : 'text-(--text-muted) hover:text-(--text-main)'
            }`}
          >
            <HourglassEmpty className="w-4 h-4" />
            <span>Status ({statusRows.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'history'
                ? 'bg-(--accent-base) text-(--text-inverse)'
                : 'text-(--text-muted) hover:text-(--text-main)'
            }`}
          >
            <History className="w-4 h-4" />
            <span>History ({historyRows.length})</span>
          </button>
        </div>

        {formSpec?.approver && (
          <div className="px-3.5 py-1.5 rounded-full bg-(--bg-surface) border border-(--border-dim)/40 text-xs text-(--text-muted)">
            Proctor:{' '}
            <span className="font-bold text-(--text-main)">
              {formSpec.approver}
            </span>
          </div>
        )}
      </div>

      {activeTab === 'apply' && !isOffline && (
        <>
          {!loadingInit && formSpec && !formSpec.formAvailable ? (
            <EmptyState
              icon={Luggage}
              msg="Leave application unavailable"
              subMsg={
                formSpec.message ||
                'VTOP is currently not accepting hostel leave requests for this account.'
              }
            />
          ) : (
            <form
              onSubmit={handleSubmit}
              className="bg-(--bg-surface) border border-(--border-dim)/40 rounded-3xl p-5 md:p-6 flex flex-col gap-4"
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
                  <label className="text-xs font-semibold text-(--text-muted)">
                    Visiting Place
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    value={visitingPlace}
                    onChange={(e) => setVisitingPlace(e.target.value)}
                    placeholder="City / hometown / destination"
                    className="w-full min-h-12 px-4 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50 text-sm text-(--text-main) outline-none focus:border-(--accent-base)"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-(--text-muted)">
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
                    className="w-full min-h-12 px-4 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50 text-sm text-(--text-main) outline-none focus:border-(--accent-base)"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-(--text-muted)">
                    From Time
                  </label>
                  <input
                    type="time"
                    value={fromTime}
                    onChange={(e) => setFromTime(e.target.value)}
                    className="w-full min-h-12 px-4 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50 text-sm text-(--text-main) outline-none focus:border-(--accent-base)"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-(--text-muted)">
                    To Date
                  </label>
                  <input
                    type="date"
                    min={fromDate || todayStr}
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full min-h-12 px-4 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50 text-sm text-(--text-main) outline-none focus:border-(--accent-base)"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-(--text-muted)">
                    To Time
                  </label>
                  <input
                    type="time"
                    value={toTime}
                    onChange={(e) => setToTime(e.target.value)}
                    className="w-full min-h-12 px-4 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50 text-sm text-(--text-main) outline-none focus:border-(--accent-base)"
                  />
                </div>
              </div>

              {formSpec?.contactFieldName && (
                <div className="flex flex-col gap-1.5">
                  <label className="text-xs font-semibold text-(--text-muted)">
                    Contact Number
                  </label>
                  <input
                    type="tel"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    placeholder="Emergency contact phone"
                    className="w-full min-h-12 px-4 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50 text-sm text-(--text-main) outline-none focus:border-(--accent-base)"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-semibold text-(--text-muted)">
                  Reason
                </label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Purpose of leave"
                  className="w-full p-4 rounded-2xl bg-(--bg-main) border border-(--border-dim)/50 text-sm text-(--text-main) outline-none focus:border-(--accent-base) resize-none"
                />
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={submitting || loadingInit}
                  className="px-6 py-3 rounded-2xl bg-(--accent-base) text-(--text-inverse) text-sm font-bold disabled:opacity-50 hover:opacity-95 transition-opacity cursor-pointer"
                >
                  {submitting ? 'Submitting...' : 'Submit Leave Application'}
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {activeTab === 'status' && renderCards(statusRows, true)}
      {activeTab === 'history' && renderCards(historyRows, false)}
    </div>
  );
};
