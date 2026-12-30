import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { MtrlButton, MtrlButtonGroup, MtrlIcon } from '../components/mtrl';
import { VTOPNetwork } from '../utils/network';
import { EmptyState } from '../components/EmptyState';
import {
  SearchableDropdown,
  SearchableOption,
} from '../components/ui/SearchableDropdown';
import { EntryCard } from '../components/late-hour/EntryCard';
import { LateHourStatusEntry } from '../types/vtop';
import {
  parseLateHourSelectOpts,
  parseLateHourRows,
  parseLateHourResponseMsg,
} from '../parsers/late-hour';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { formatTimeStr, parseVtopDate } from '../utils/formatting';
import { useNavigationGuard } from '../utils/navigationGuard';
import { isOfflineEnv } from '../utils/offlineEnv';
import { refreshEventFor } from '../utils/routes';
import { useAppStore } from '../store/appStore';

interface LateHourPageProps {
  network: VTOPNetwork;
}

const DEFAULT_TIME_OPTS: SearchableOption[] = [
  { value: '08:30 PM', label: '08:30 PM' },
  { value: '08:45 PM', label: '08:45 PM' },
  { value: '09:00 PM', label: '09:00 PM' },
  { value: '09:15 PM', label: '09:15 PM' },
  { value: '09:30 PM', label: '09:30 PM' },
  { value: '09:45 PM', label: '09:45 PM' },
  { value: '10:00 PM', label: '10:00 PM' },
  { value: '10:15 PM', label: '10:15 PM' },
  { value: '10:30 PM', label: '10:30 PM' },
  { value: '10:45 PM', label: '10:45 PM' },
  { value: '11:00 PM', label: '11:00 PM' },
  { value: '11:15 PM', label: '11:15 PM' },
  { value: '11:30 PM', label: '11:30 PM' },
  { value: '11:45 PM', label: '11:45 PM' },
  { value: '12:00 AM', label: '12:00 AM' },
  { value: '12:15 AM', label: '12:15 AM' },
  { value: '12:30 AM', label: '12:30 AM' },
  { value: '12:45 AM', label: '12:45 AM' },
  { value: '01:00 AM', label: '01:00 AM' },
];

const VENUE_TYPE_OPTS: SearchableOption[] = [
  { value: '2', label: 'Lab' },
  { value: '1', label: 'Class Room' },
  { value: '9', label: 'Foodys' },
  { value: '10', label: 'SMV Portico' },
  { value: '11', label: 'MH-B Block Workshop' },
  { value: '12', label: 'Cell' },
  { value: '14', label: 'MH-Music Room' },
  { value: '15', label: 'MH-Dance Room' },
];

const EVENT_TYPE_OPTS: SearchableOption[] = [
  { value: 'LHE1', label: 'LAB' },
  { value: 'LHE2', label: 'Clubs and Chapters' },
  { value: 'LHE3', label: 'Cultural Events' },
  { value: 'LHE4', label: 'Workshop and Conferences' },
];

type Tab = 'requests' | 'apply';

export const LateHourPage: React.FC<LateHourPageProps> = ({ network }) => {
  const isOffline = useMemo(isOfflineEnv, []);
  const draft = useAppStore((s) => s.lateHourDraft);
  const setDraft = useAppStore((s) => s.setLateHourDraft);
  const clearDraft = useAppStore((s) => s.clearLateHourDraft);

  const activeTab = isOffline ? 'requests' : draft.activeTab;
  const setActiveTab = (tab: Tab) => setDraft({ activeTab: tab });

  // Form values persisted across tab switches and page navigation
  const {
    school,
    faculty,
    venueType,
    block,
    venue,
    eventType,
    details,
    fromDate,
    toDate,
    fromTime,
    toTime,
    facultyOpts,
    blockOpts,
    venueOpts,
  } = draft;
  const fromTimeOpts =
    draft.fromTimeOpts.length > 0 ? draft.fromTimeOpts : DEFAULT_TIME_OPTS;
  const toTimeOpts =
    draft.toTimeOpts.length > 0 ? draft.toTimeOpts : DEFAULT_TIME_OPTS;

  const setSchool = (v: string) => setDraft({ school: v });
  const setFaculty = (v: string) => setDraft({ faculty: v });
  const setVenueType = (v: string) => setDraft({ venueType: v });
  const setBlock = (v: string) => setDraft({ block: v });
  const setVenue = (v: string) => setDraft({ venue: v });
  const setEventType = (v: string) => setDraft({ eventType: v });
  const setDetails = (v: string) => setDraft({ details: v });
  const setFromDate = (v: string) => setDraft({ fromDate: v });
  const setToDate = (v: string) => setDraft({ toDate: v });
  const setFromTime = (v: string) => setDraft({ fromTime: v });
  const setToTime = (v: string) => setDraft({ toTime: v });

  // Touch tracking for validation
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // School options fetched on mount; cascading options persist in store
  const [schoolOpts, setSchoolOpts] = useState<SearchableOption[]>([]);
  const setFacultyOpts = (opts: SearchableOption[]) =>
    setDraft({ facultyOpts: opts });
  const setBlockOpts = (opts: SearchableOption[]) =>
    setDraft({ blockOpts: opts });
  const setVenueOpts = (opts: SearchableOption[]) =>
    setDraft({ venueOpts: opts });
  const setFromTimeOpts = (opts: SearchableOption[]) =>
    setDraft({ fromTimeOpts: opts });
  const setToTimeOpts = (opts: SearchableOption[]) =>
    setDraft({ toTimeOpts: opts });

  // Loading states
  const [loadingSchool, setLoadingSchool] = useState(false);
  const [loadingFaculty, setLoadingFaculty] = useState(false);
  const [loadingBlocks, setLoadingBlocks] = useState(false);
  const [loadingVenues, setLoadingVenues] = useState(false);
  const [loadingDateBlock, setLoadingDateBlock] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg, setSubmitMsg] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);

  // Status / History
  const [statusEntries, setStatusEntries] = useState<LateHourStatusEntry[]>([]);
  const [statusLoading, setStatusLoading] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<LateHourStatusEntry[]>(
    [],
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [cancelling, setCancelling] = useState<string | null>(null);

  const needsBuilding = venueType === '1' || venueType === '2';
  const todayStr = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  // Validation errors
  const errors = useMemo(() => {
    const errs: Record<string, string> = {};
    if (!school) errs.school = 'Please select a school';
    if (!faculty) errs.faculty = 'Please select a faculty';
    if (!venueType) errs.venueType = 'Please select a venue type';
    if (needsBuilding) {
      if (!block) errs.block = 'Please select an academic block';
      if (!venue) errs.venue = 'Please select a venue';
    }
    if (!eventType) errs.eventType = 'Please select category';
    if (!details.trim()) {
      errs.details = 'Please enter brief details on work';
    } else if (details.trim().length < 4) {
      errs.details = 'Details should be at least 4 characters';
    }
    if (!fromDate) errs.fromDate = 'Please select from date';
    if (!toDate) {
      errs.toDate = 'Please select to date';
    } else if (fromDate && toDate < fromDate) {
      errs.toDate = 'To date cannot be earlier than From date';
    }
    if (!fromTime) errs.fromTime = 'Please select from time';
    if (!toTime) errs.toTime = 'Please select to time';

    return errs;
  }, [
    school,
    faculty,
    venueType,
    needsBuilding,
    block,
    venue,
    eventType,
    details,
    fromDate,
    toDate,
    fromTime,
    toTime,
  ]);

  const canSubmit = Object.keys(errors).length === 0;
  const touch = (field: string) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  // Protect against accidental loss of in-progress late hour permit draft
  const hasDraftForm = Boolean(
    !isOffline &&
    (submitting ||
      school ||
      faculty ||
      venueType ||
      block ||
      venue ||
      eventType ||
      details.trim().length > 0 ||
      fromDate ||
      toDate ||
      fromTime ||
      toTime),
  );

  useNavigationGuard(
    hasDraftForm,
    {
      title: 'Unsaved Late Hour Request',
      message:
        'Are you sure you want to discard these changes? Your draft stays saved until you submit or clear it.',
      confirmText: 'Leave',
      cancelText: 'Stay',
    },
    'late-hour-draft',
  );

  const handleClearDraft = async () => {
    const confirmed = await showAlertDialog({
      title: 'Discard Late Hour Draft?',
      message: 'Are you sure you want to discard these filled fields?',
      confirmText: 'Discard',
      cancelText: 'Keep',
    });
    if (!confirmed) return;
    clearDraft();
    setDraft({ activeTab: 'apply' });
    setTouched({});
    setSubmitMsg(null);
  };

  // Step 1 & 2 Init: load school options
  useEffect(() => {
    if (isOffline) return;
    setLoadingSchool(true);
    network
      .getLateHourInit()
      .then((html) => {
        const opts = parseLateHourSelectOpts(html, 'costCentreId');
        if (opts.length > 0) setSchoolOpts(opts);
      })
      .catch((e) => console.error('Late Hour Init Error:', e))
      .finally(() => setLoadingSchool(false));
  }, [network, isOffline]);

  // Step 3: School → Faculty
  const handleSchoolChange = useCallback(
    async (v: string) => {
      setSchool(v);
      touch('school');
      setFaculty('');
      setFacultyOpts([]);
      if (!v) return;

      setLoadingFaculty(true);
      try {
        const html = await network.getLateHourFaculties(v);
        setFacultyOpts(parseLateHourSelectOpts(html, 'appliedTo'));
      } catch (e) {
        console.error('Fetch Faculty Error:', e);
      } finally {
        setLoadingFaculty(false);
      }
    },
    [network],
  );

  // Step 4: VenueType → Academic Blocks
  const handleVenueTypeChange = useCallback(
    async (v: string) => {
      setVenueType(v);
      touch('venueType');
      setBlock('');
      setBlockOpts([]);
      setVenue('');
      setVenueOpts([]);

      if (!v) return;

      if (v === '1' || v === '2') {
        setLoadingBlocks(true);
        try {
          const html = await network.getLateHourAcademicBlocks({
            costCentreId: school,
            appliedTo: faculty,
            roomTypeId: v,
          });
          setBlockOpts(parseLateHourSelectOpts(html, 'buildingId'));
        } catch (e) {
          console.error('Fetch Blocks Error:', e);
        } finally {
          setLoadingBlocks(false);
        }
      }
    },
    [network, school, faculty],
  );

  // Step 5: Academic Block → Venues
  const handleBlockChange = useCallback(
    async (v: string) => {
      setBlock(v);
      touch('block');
      setVenue('');
      setVenueOpts([]);
      if (!v) return;

      setLoadingVenues(true);
      try {
        const html = await network.getLateHourVenues({
          costCentreId: school,
          appliedTo: faculty,
          roomTypeId: venueType,
          buildingId: v,
        });
        setVenueOpts(parseLateHourSelectOpts(html, 'venue'));
      } catch (e) {
        console.error('Fetch Venues Error:', e);
      } finally {
        setLoadingVenues(false);
      }
    },
    [network, school, faculty, venueType],
  );

  // Step 6: Event Type → Date & Time Slots
  const handleEventTypeChange = useCallback(
    async (v: string) => {
      setEventType(v);
      touch('eventType');
      if (!v) return;

      setLoadingDateBlock(true);
      try {
        const html = await network.getLateHourDateBlock({
          costCentreId: school,
          appliedTo: faculty,
          roomTypeId: venueType,
          buildingId: needsBuilding ? block : undefined,
          venue: needsBuilding ? venue : undefined,
          lateHourEventId: v,
        });

        const fromOpts = parseLateHourSelectOpts(html, 'fromTime');
        const toOpts = parseLateHourSelectOpts(html, 'toTime');

        if (fromOpts.length > 0) setFromTimeOpts(fromOpts);
        if (toOpts.length > 0) setToTimeOpts(toOpts);
      } catch (e) {
        console.error('Fetch DateBlock Error:', e);
      } finally {
        setLoadingDateBlock(false);
      }
    },
    [network, school, faculty, venueType, needsBuilding, block, venue],
  );

  // Step 7: From Time → Dynamic To Time Slots
  const handleFromTimeChange = useCallback(
    async (v: string) => {
      setFromTime(v);
      touch('fromTime');
      if (!v) return;

      try {
        const html = await network.getLateHourToTimeOptions({
          costCentreId: school,
          appliedTo: faculty,
          roomTypeId: venueType,
          buildingId: needsBuilding ? block : undefined,
          venue: needsBuilding ? venue : undefined,
          lateHourEventId: eventType,
          details,
          lateHourFromDate: fromDate,
          fromTime: v,
          lateHourToDate: toDate,
        });

        const toOpts = parseLateHourSelectOpts(html, 'toTime');
        if (toOpts.length > 0) {
          setToTimeOpts(toOpts);
        }
      } catch (e) {
        console.error('Fetch ToTime Options Error:', e);
      }
    },
    [
      network,
      school,
      faculty,
      venueType,
      needsBuilding,
      block,
      venue,
      eventType,
      details,
      fromDate,
      toDate,
    ],
  );

  // Status loader (cached with user-scoped keys)
  const loadStatus = useCallback(
    async (force = false) => {
      setStatusLoading(true);
      try {
        const html = await network.getLateHourStatus(force);
        const entries =
          typeof html === 'string' ? parseLateHourRows(html) : html;
        setStatusEntries(Array.isArray(entries) ? entries : []);
      } catch (e) {
        console.error('Fetch Status Error:', e);
      } finally {
        setStatusLoading(false);
      }
    },
    [network],
  );

  // History loader (cached with user-scoped keys)
  const loadHistory = useCallback(
    async (force = false) => {
      setHistoryLoading(true);
      try {
        const html = await network.getLateHourHistory(force);
        const entries =
          typeof html === 'string' ? parseLateHourRows(html) : html;
        setHistoryEntries(Array.isArray(entries) ? entries : []);
      } catch (e) {
        console.error('Fetch History Error:', e);
      } finally {
        setHistoryLoading(false);
      }
    },
    [network],
  );

  // Redo / Modify existing request from history or status
  const handleRedo = useCallback(async (entry: LateHourStatusEntry) => {
    setActiveTab('apply');
    setSubmitMsg(null);

    if (entry.details) setDetails(entry.details);

    // Match event category
    const matchedEvt = EVENT_TYPE_OPTS.find(
      (opt) =>
        opt.label.toLowerCase() === entry.eventType.toLowerCase() ||
        opt.value.toLowerCase() === entry.eventType.toLowerCase() ||
        entry.eventType.toLowerCase().includes(opt.label.toLowerCase()),
    );
    if (matchedEvt) {
      setEventType(matchedEvt.value);
    }

    // Convert VTOP date like "18-AUG-2026" to YYYY-MM-DD
    if (entry.fromDate) {
      const parsed = parseVtopDate(entry.fromDate);
      if (parsed && !isNaN(parsed.getTime())) {
        setFromDate(
          `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`,
        );
      }
    }
    if (entry.toDate) {
      const parsed = parseVtopDate(entry.toDate);
      if (parsed && !isNaN(parsed.getTime())) {
        setToDate(
          `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`,
        );
      }
    }

    // Extract time slots
    if (entry.time) {
      const parts = entry.time.split(/to|-/i).map((s) => s.trim());
      if (parts[0]) {
        const formatted = formatTimeStr(parts[0], '12h-ampm');
        if (formatted) setFromTime(formatted);
      }
      if (parts[1]) {
        const formatted = formatTimeStr(parts[1], '12h-ampm');
        if (formatted) setToTime(formatted);
      }
    }
  }, []);

  // Submit request
  const handleSubmit = async () => {
    if (isOffline) {
      setSubmitMsg({
        ok: false,
        text: 'Request submission is not available in the offline app.',
      });
      return;
    }

    setTouched({
      school: true,
      faculty: true,
      venueType: true,
      block: true,
      venue: true,
      eventType: true,
      details: true,
      fromDate: true,
      toDate: true,
      fromTime: true,
      toTime: true,
    });

    if (!canSubmit) return;
    setSubmitting(true);
    setSubmitMsg(null);

    try {
      const html = await network.submitLateHourRequest({
        costCentreId: school,
        appliedTo: faculty,
        roomTypeId: venueType,
        buildingId: needsBuilding ? block : undefined,
        venue: needsBuilding ? venue : undefined,
        lateHourEventId: eventType,
        details: details.trim(),
        lateHourFromDate: fromDate,
        fromTime,
        lateHourToDate: toDate,
        toTime,
      });

      const result = parseLateHourResponseMsg(html);
      setSubmitMsg(result);

      if (result.ok) {
        clearDraft();
        setTouched({});
        loadStatus(true);
      }
    } catch (e: any) {
      setSubmitMsg({
        ok: false,
        text: e.message || 'Failed to submit request.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Cancel pending request
  const handleCancel = useCallback(
    async (id: string) => {
      if (isOffline) return;
      setCancelling(id);
      try {
        const html = await network.cancelLateHourRequest(id);
        const result = parseLateHourResponseMsg(html);
        if (result.ok) {
          await loadStatus(true);
        } else {
          showAlertDialog({
            title: 'Cancellation Failed',
            message: result.text || 'Failed to cancel request.',
          });
        }
      } catch (e) {
        showAlertDialog({
          title: 'Cancellation Error',
          message: 'Failed to cancel request. Please try again.',
        });
      } finally {
        setCancelling(null);
      }
    },
    [network, loadStatus, isOffline],
  );

  useEffect(() => {
    loadStatus();
    loadHistory();
  }, [loadStatus, loadHistory]);

  // Listen to TopBar sync refresh event
  useEffect(() => {
    const onRefresh = () => {
      loadStatus(true);
      loadHistory(true);
    };
    const event = refreshEventFor('lateHour');
    window.addEventListener(event, onRefresh);
    return () => window.removeEventListener(event, onRefresh);
  }, [loadStatus, loadHistory]);

  const historyGroups = useMemo(() => {
    const statusIds = new Set(statusEntries.map((s) => s.id).filter(Boolean));
    const filtered = historyEntries.filter(
      (h) => !h.id || !statusIds.has(h.id),
    );
    const byYear = new Map<string, LateHourStatusEntry[]>();
    for (const item of filtered) {
      const y =
        (item.fromDate || item.toDate || '').match(/\b(20\d{2})\b/)?.[1] ||
        'Previous Requests';
      const list = byYear.get(y) || [];
      list.push(item);
      byYear.set(y, list);
    }
    return Array.from(byYear.entries()).sort(([a], [b]) => b.localeCompare(a));
  }, [statusEntries, historyEntries]);

  const renderContent = () => {
    return (
      <div className="flex flex-col gap-4 w-full">
        {/* TAB 1: NEW REQUEST (Online only) */}
        {!isOffline && activeTab === 'apply' && (
          <div className="bg-(--mtrl-sys-color-surface-container) rounded-3xl p-5 md:p-6 flex flex-col gap-4 w-full">
            <p className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
              Fill in your faculty guide, venue, and designated working hours
            </p>

            {/* School & Faculty */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SearchableDropdown
                label="School / Centre"
                required
                placeholder="— Choose School —"
                searchPlaceholder="Search schools..."
                options={schoolOpts}
                value={school}
                loading={loadingSchool}
                error={touched.school ? errors.school : undefined}
                onChange={handleSchoolChange}
              />
              <SearchableDropdown
                label="Faculty Guide"
                required
                placeholder="— Choose Faculty —"
                searchPlaceholder="Search faculty name or ID..."
                options={facultyOpts}
                value={faculty}
                disabled={!school}
                loading={loadingFaculty}
                error={touched.faculty ? errors.faculty : undefined}
                helperText={!school ? 'Select a school first' : undefined}
                onChange={(v) => {
                  setFaculty(v);
                  touch('faculty');
                }}
              />
            </div>

            {/* Venue & Location */}
            <div
              className={`grid grid-cols-1 ${needsBuilding ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}
            >
              <SearchableDropdown
                label="Venue Type"
                required
                placeholder="— Choose Type —"
                options={VENUE_TYPE_OPTS}
                value={venueType}
                disabled={!faculty}
                error={touched.venueType ? errors.venueType : undefined}
                helperText={!faculty ? 'Select faculty first' : undefined}
                onChange={handleVenueTypeChange}
              />
              {needsBuilding ? (
                <>
                  <SearchableDropdown
                    label="Academic Block"
                    required
                    placeholder="— Choose Block —"
                    searchPlaceholder="Search block..."
                    options={blockOpts}
                    value={block}
                    disabled={!venueType}
                    loading={loadingBlocks}
                    error={touched.block ? errors.block : undefined}
                    onChange={handleBlockChange}
                  />
                  <SearchableDropdown
                    label="Specific Venue"
                    required
                    placeholder="— Choose Venue —"
                    searchPlaceholder="Search venue code..."
                    options={venueOpts}
                    value={venue}
                    disabled={!block}
                    loading={loadingVenues}
                    error={touched.venue ? errors.venue : undefined}
                    onChange={(v) => {
                      setVenue(v);
                      touch('venue');
                    }}
                  />
                </>
              ) : (
                <div className="flex flex-col justify-center px-4 py-2 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border border-(--mtrl-sys-color-outline-variant) text-xs text-(--mtrl-sys-color-on-surface-variant)">
                  <span className="font-semibold text-(--mtrl-sys-color-on-surface) mb-0.5">
                    Fixed Facility Venue
                  </span>
                  Location is pre-assigned for this category.
                </div>
              )}
            </div>

            {/* Purpose & Description */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SearchableDropdown
                label="Work Category"
                required
                placeholder="— Choose Category —"
                options={EVENT_TYPE_OPTS}
                value={eventType}
                disabled={needsBuilding ? !venue : !venueType}
                error={touched.eventType ? errors.eventType : undefined}
                onChange={handleEventTypeChange}
              />
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="lh-details"
                  className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) flex items-center gap-1"
                >
                  Brief Work Summary
                  <span className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
                    (Required)
                  </span>
                </label>
                <input
                  id="lh-details"
                  type="text"
                  value={details}
                  aria-invalid={touched.details && !!errors.details}
                  aria-describedby={
                    touched.details && errors.details
                      ? 'lh-details-error'
                      : undefined
                  }
                  onChange={(e) => {
                    setDetails(e.target.value);
                    touch('details');
                  }}
                  onBlur={() => touch('details')}
                  placeholder="e.g. Project prototype testing"
                  className={`w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border text-sm font-medium text-(--mtrl-sys-color-on-surface) placeholder:text-(--mtrl-sys-color-on-surface-variant)/60 outline-none focus-visible:ring-2 transition-all ${
                    touched.details && errors.details
                      ? 'border-(--mtrl-sys-color-error) focus-visible:ring-(--mtrl-sys-color-error)'
                      : 'border-(--mtrl-sys-color-outline-variant) focus-visible:border-(--mtrl-sys-color-primary) focus-visible:ring-(--mtrl-sys-color-primary)/30'
                  }`}
                />
                {touched.details && errors.details && (
                  <span
                    id="lh-details-error"
                    role="alert"
                    className="text-xs font-medium text-(--mtrl-sys-color-error)"
                  >
                    {errors.details}
                  </span>
                )}
              </div>
            </div>

            {/* Date & Time Window */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* From Date & Time */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="lh-from-date"
                    className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) flex items-center gap-1"
                  >
                    From Date
                    <span className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
                      (Required)
                    </span>
                  </label>
                  <input
                    id="lh-from-date"
                    type="date"
                    min={todayStr}
                    value={fromDate}
                    aria-invalid={touched.fromDate && !!errors.fromDate}
                    aria-describedby={
                      touched.fromDate && errors.fromDate
                        ? 'lh-from-date-error'
                        : undefined
                    }
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      touch('fromDate');
                      if (toDate && e.target.value > toDate) {
                        setToDate(e.target.value);
                      }
                    }}
                    onBlur={() => touch('fromDate')}
                    className={`w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border text-sm font-medium text-(--mtrl-sys-color-on-surface) outline-none focus-visible:ring-2 transition-all ${
                      touched.fromDate && errors.fromDate
                        ? 'border-(--mtrl-sys-color-error) focus-visible:ring-(--mtrl-sys-color-error)'
                        : 'border-(--mtrl-sys-color-outline-variant) focus-visible:border-(--mtrl-sys-color-primary) focus-visible:ring-(--mtrl-sys-color-primary)/30'
                    }`}
                  />
                  {touched.fromDate && errors.fromDate && (
                    <span
                      id="lh-from-date-error"
                      role="alert"
                      className="text-xs font-medium text-(--mtrl-sys-color-error)"
                    >
                      {errors.fromDate}
                    </span>
                  )}
                </div>

                <SearchableDropdown
                  label="From Time"
                  required
                  placeholder="— Choose Start Time —"
                  options={fromTimeOpts}
                  value={fromTime}
                  loading={loadingDateBlock}
                  error={touched.fromTime ? errors.fromTime : undefined}
                  onChange={handleFromTimeChange}
                />
              </div>

              {/* To Date & Time */}
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="lh-to-date"
                    className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) flex items-center gap-1"
                  >
                    To Date
                    <span className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
                      (Required)
                    </span>
                  </label>
                  <input
                    id="lh-to-date"
                    type="date"
                    min={fromDate || todayStr}
                    value={toDate}
                    aria-invalid={touched.toDate && !!errors.toDate}
                    aria-describedby={
                      touched.toDate && errors.toDate
                        ? 'lh-to-date-error'
                        : undefined
                    }
                    onChange={(e) => {
                      setToDate(e.target.value);
                      touch('toDate');
                    }}
                    onBlur={() => touch('toDate')}
                    className={`w-full min-h-12 px-4 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) border text-sm font-medium text-(--mtrl-sys-color-on-surface) outline-none focus-visible:ring-2 transition-all ${
                      touched.toDate && errors.toDate
                        ? 'border-(--mtrl-sys-color-error) focus-visible:ring-(--mtrl-sys-color-error)'
                        : 'border-(--mtrl-sys-color-outline-variant) focus-visible:border-(--mtrl-sys-color-primary) focus-visible:ring-(--mtrl-sys-color-primary)/30'
                    }`}
                  />
                  {touched.toDate && errors.toDate && (
                    <span
                      id="lh-to-date-error"
                      role="alert"
                      className="text-xs font-medium text-(--mtrl-sys-color-error)"
                    >
                      {errors.toDate}
                    </span>
                  )}
                </div>

                <SearchableDropdown
                  label="To Time"
                  required
                  placeholder="— Choose End Time —"
                  options={toTimeOpts}
                  value={toTime}
                  loading={loadingDateBlock}
                  error={touched.toTime ? errors.toTime : undefined}
                  onChange={(v) => {
                    setToTime(v);
                    touch('toTime');
                  }}
                />
              </div>
            </div>

            {submitMsg && (
              <div
                role={submitMsg.ok ? 'status' : 'alert'}
                className={`p-3.5 rounded-2xl font-semibold text-xs flex items-center gap-2.5 ${
                  submitMsg.ok
                    ? 'bg-(--att-safe-container) text-(--att-safe) border border-(--att-safe)/30'
                    : 'bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container) border border-(--mtrl-sys-color-error)/30'
                }`}
              >
                <MtrlIcon
                  name={submitMsg.ok ? 'check_circle' : 'warning'}
                  className="text-[18px] shrink-0"
                />
                <span>{submitMsg.text}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              {hasDraftForm && !submitting && (
                <MtrlButton
                  variant="text"
                  size="m"
                  text="Clear"
                  onClick={handleClearDraft}
                />
              )}
              <MtrlButton
                variant="filled"
                size="m"
                disabled={submitting || !canSubmit}
                text={submitting ? 'Submitting...' : 'Submit Late Hour Request'}
                onClick={handleSubmit}
              />
            </div>
          </div>
        )}

        {/* UNIFIED REQUESTS FEED (Active + Year-grouped history) */}
        {activeTab === 'requests' && (
          <div className="flex flex-col gap-5">
            {statusLoading &&
            historyLoading &&
            statusEntries.length === 0 &&
            historyEntries.length === 0 ? (
              <div className="flex flex-col gap-[2px]">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-16 bg-(--mtrl-sys-color-surface-container) first:rounded-t-[18px] last:rounded-b-[18px] rounded-[4px] animate-pulse"
                  />
                ))}
              </div>
            ) : statusEntries.length === 0 && historyGroups.length === 0 ? (
              <EmptyState
                icon={() => (
                  <MtrlIcon name="schedule" className="text-[40px]" />
                )}
                msg="No late hour requests"
                subMsg="Active permissions and past late hour history appear here."
              />
            ) : (
              <>
                {statusEntries.length > 0 && (
                  <section className="flex flex-col gap-2">
                    <h2 className="text-[15px] font-bold text-(--mtrl-sys-color-primary) px-1">
                      Active requests
                    </h2>
                    <div className="flex flex-col gap-[2px]">
                      {statusEntries.map((e, idx) => (
                        <EntryCard
                          key={e.id || idx}
                          entry={e}
                          index={idx}
                          total={statusEntries.length}
                          onCancel={handleCancel}
                          onRedo={handleRedo}
                          cancelling={cancelling === e.id}
                        />
                      ))}
                    </div>
                  </section>
                )}

                {historyGroups.map(([year, entries]) => (
                  <section key={year} className="flex flex-col gap-2">
                    <h2 className="text-base font-bold text-(--mtrl-sys-color-on-surface) px-1">
                      {year}
                    </h2>
                    <div className="flex flex-col gap-[2px]">
                      {entries.map((e, idx) => (
                        <EntryCard
                          key={`${year}-${e.id || idx}`}
                          entry={e}
                          index={idx}
                          total={entries.length}
                          onRedo={handleRedo}
                        />
                      ))}
                    </div>
                  </section>
                ))}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full w-full overflow-y-auto custom-scrollbar bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface)">
      <div className="w-full max-w-2xl mx-auto px-4 md:px-6 lg:pr-14 pb-28 pt-3 flex flex-col gap-4">
        {!isOffline && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <MtrlButtonGroup
              ariaLabel="Late hour tabs"
              size="s"
              variant="tonal"
              options={[
                {
                  value: 'requests' as Tab,
                  label: 'Requests',
                  text: 'Requests',
                  icon: 'schedule',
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
          </div>
        )}

        {renderContent()}
      </div>
    </div>
  );
};

export default LateHourPage;
