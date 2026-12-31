import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  MtrlButton,
  MtrlIcon,
  MtrlIconButton,
  MtrlLoadingIndicator,
} from '../components/mtrl';
import { Badge, CourseTypeBadge } from '../components/ui/Badge';
import { OfflineNotSynced } from '../components/ui/OfflineNotSynced';
import { showAlertDialog } from '../components/ui/AlertDialog';
import { EmptyState } from '../components/EmptyState';
import { useDataStore } from '../store/dataStore';
import { useAppStore } from '../store/appStore';
import { parseVtopDate } from '../utils/formatting';
import { describeNetworkError, VTOPNetwork } from '../utils/network';
import { useNavigationGuard } from '../utils/navigationGuard';
import { refreshEventFor } from '../utils/routes';
import { FADE_IN_150, PAGE_CROSSFADE, POPUP_OPEN } from '../utils/motion';
import {
  DA_FILE_ACCEPT,
  DA_UPLOAD_MAX_BYTES,
  bundleAndCompressToPdf,
  formatFileSize,
  getFileExtension,
  isImageFile,
  isOfficeFile,
  isPdfFile,
  isSupportedDAFile,
} from '../utils/pdfBundle';
import { DACourse, DAAssignment } from '../parsers/digital-assignments';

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

const DAY_MS = 24 * 60 * 60 * 1000;

interface QueuedUploadFile {
  id: string;
  file: File;
  previewUrl?: string;
}

function makeQueueItem(file: File): QueuedUploadFile {
  return {
    id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    previewUrl: isImageFile(file) ? URL.createObjectURL(file) : undefined,
  };
}

function revokePreview(item: QueuedUploadFile) {
  if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
}

function isLabCourse(course: DACourse): boolean {
  const t = (course.type || '').trim().toLowerCase();
  const c = (course.code || '').trim().toUpperCase();
  if (t.includes('theory') || t === 'th' || t === 'eth') return false;
  return t.includes('lab') || t === 'lo' || t === 'ela' || c.endsWith('P');
}

function getDueMs(
  assgn: Pick<DAAssignment, 'dueDate' | 'dueDateMs'>,
): number | undefined {
  return assgn.dueDateMs ?? parseVtopDate(assgn.dueDate)?.getTime();
}

function isAssignmentSubmitted(
  assgn: Pick<DAAssignment, 'lastUpdated'>,
): boolean {
  return Boolean(assgn.lastUpdated && assgn.lastUpdated.trim() !== '');
}

function isAssignmentOverdue(
  assgn: Pick<DAAssignment, 'dueDate' | 'dueDateMs' | 'lastUpdated'>,
  nowMs: number,
): boolean {
  if (isAssignmentSubmitted(assgn)) return false;
  const dueMs = getDueMs(assgn);
  return dueMs !== undefined && nowMs > dueMs + DAY_MS;
}

function formatDueShort(raw: string, dueMs?: number): string {
  const ms = dueMs ?? parseVtopDate(raw)?.getTime();
  if (ms === undefined) return raw || 'N/A';
  const d = new Date(ms);
  const year = d.getFullYear();
  const curYear = new Date().getFullYear();
  const base = `${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
  return year === curYear ? base : `${base} ${year}`;
}

function formatRelativeDue(
  raw: string,
  dueMs: number | undefined,
  nowMs: number,
): {
  label: string;
  urgent: boolean;
} {
  const ms = dueMs ?? parseVtopDate(raw)?.getTime();
  if (ms === undefined) return { label: 'Open', urgent: false };
  const diffDays = Math.ceil((ms + DAY_MS - nowMs) / DAY_MS);
  if (diffDays <= 0) return { label: 'Today', urgent: true };
  if (diffDays === 1) return { label: '1d', urgent: true };
  if (diffDays <= 3) return { label: `${diffDays}d`, urgent: true };
  if (diffDays < 7) return { label: `${diffDays}d`, urgent: false };
  if (diffDays <= 35)
    return { label: `${Math.round(diffDays / 7)}w`, urgent: false };
  return { label: formatDueShort(raw, ms), urgent: false };
}

/** Checks VTOP response for success, OTP prompt, or errors. */
function checkDAUploadResponse(html: string): {
  success: boolean;
  requiresOtp: boolean;
  emailHint?: string;
  otpPrefix?: string;
  error?: string;
} {
  if (
    html.includes('daUploadOtpAlert') ||
    html.includes('doDAssignmentOtpUpload') ||
    html.includes('otpEmail')
  ) {
    const emailMatch = html.match(
      /sent to your email ID\s*<span[^>]*>([\s\S]*?)<\/span>/i,
    );
    const emailHint = emailMatch
      ? emailMatch[1].replace(/<[^>]+>/g, '').trim()
      : '';

    const prefixMatch = html.match(
      /id=["']otpIdCode["'][^>]*>([\s\S]*?)<\/output>/i,
    );
    const otpPrefix = prefixMatch
      ? prefixMatch[1].replace(/<[^>]+>/g, '').trim()
      : 'SDA -';

    return { success: false, requiresOtp: true, emailHint, otpPrefix };
  }

  const successInputMatch = html.match(
    /id=["']success["'][^>]*value=["']([^"']*)["']/i,
  );
  const successVal = successInputMatch ? successInputMatch[1].trim() : '';

  const jsonBomMatch = html.match(
    /id=["']jsonBom["'][^>]*value=["']([^"']*)["']/i,
  );
  const jsonBomVal = jsonBomMatch ? jsonBomMatch[1].trim() : '';

  if (successVal || html.toLowerCase().includes('uploaded successfully')) {
    return { success: true, requiresOtp: false };
  }

  if (jsonBomVal) {
    return { success: false, requiresOtp: false, error: jsonBomVal };
  }

  const alertMatch = html.match(
    /<span[^>]*style=["'][^"']*color:\s*red[^"']*["'][^>]*>([\s\S]*?)<\/span>/i,
  );
  if (alertMatch && alertMatch[1].trim()) {
    return {
      success: false,
      requiresOtp: false,
      error: alertMatch[1].replace(/<[^>]+>/g, '').trim(),
    };
  }

  if (
    html.toLowerCase().includes('unable to process your request') ||
    html.includes('HTTP Status 404') ||
    html.includes('404 - Not Found')
  ) {
    return {
      success: false,
      requiresOtp: false,
      error: 'VTOP could not process the upload. Please try again.',
    };
  }

  return { success: false, requiresOtp: false };
}

export default function DigitalAssignments({
  network,
}: {
  network: VTOPNetwork;
}) {
  const {
    daSemesters,
    daCourses,
    daAssignments,
    daLoading,
    status,
    fetchDASemesters,
    fetchDACourses,
    fetchDAAssignments,
    daSelectedSem,
    daError,
  } = useDataStore();

  const { daDropFile, setDaDropFile, daTarget, setDaTarget } = useAppStore();

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(max-width: 767px)').matches
      : false,
  );
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  const [selectedClassId, setSelectedClassId] = useState<string>('');
  const [focusTitle, setFocusTitle] = useState<string | null>(null);

  // Upload & multi-file PDF/image queue state
  const [activeUploadAssgn, setActiveUploadAssgn] = useState<{
    classId: string;
    code: string;
    title: string;
    opt: string;
  } | null>(null);
  const [queuedFiles, setQueuedFiles] = useState<QueuedUploadFile[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error' | 'progress';
    text: string;
  } | null>(null);

  // OTP state for re-upload verification
  const [otpState, setOtpState] = useState<{
    requiresOtp: boolean;
    emailHint: string;
    otpPrefix: string;
    otpVal: string;
  } | null>(null);

  const [downloadingQP, setDownloadingQP] = useState<string | null>(null);
  const [downloadingDA, setDownloadingDA] = useState<string | null>(null);

  const [isDraggingOverWindow, setIsDraggingOverWindow] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const queueRef = useRef<QueuedUploadFile[]>([]);
  queueRef.current = queuedFiles;

  const getPortalRoot = () => {
    const shadow = (window as any).__retopShadowRoot as ShadowRoot | undefined;
    return (
      (shadow?.querySelector('#retop-root') as HTMLElement | null) ||
      document.getElementById('retop-root') ||
      document.body
    );
  };

  // Revoke object URLs on unmount.
  useEffect(() => {
    return () => {
      queueRef.current.forEach(revokePreview);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const hasPendingUpload = Boolean(
    otpState || isUploading || isProcessing || queuedFiles.length > 0,
  );

  useNavigationGuard(
    hasPendingUpload,
    {
      title: otpState ? 'Exit OTP Verification?' : 'Discard Assignment Upload?',
      message: otpState
        ? 'You have an active OTP verification session for this assignment. Leaving will cancel the upload and invalidate this code.'
        : 'You have files queued for upload. Are you sure you want to exit without submitting?',
      confirmText: 'Discard & Exit',
      cancelText: 'Stay',
    },
    'da-upload-active',
  );

  const clearQueue = () => {
    setQueuedFiles((prev) => {
      prev.forEach(revokePreview);
      return [];
    });
  };

  const handleDismissUpload = async () => {
    if (otpState || isUploading || isProcessing) {
      const confirmed = await showAlertDialog({
        title: 'Cancel Upload?',
        message: otpState
          ? 'You have an active OTP verification session in progress. Leaving will cancel the upload and invalidate this code.'
          : 'Processing is still in progress. Are you sure you want to cancel?',
        confirmText: 'Discard & Exit',
        cancelText: 'Stay',
      });
      if (!confirmed) return;
    } else if (queuedFiles.length > 0) {
      const confirmed = await showAlertDialog({
        title: 'Discard Attached Files?',
        message: 'Are you sure you want to discard the queued files?',
        confirmText: 'Discard',
        cancelText: 'Keep',
      });
      if (!confirmed) return;
    }
    clearQueue();
    setActiveUploadAssgn(null);
    setOtpState(null);
    setStatusMsg(null);
  };

  // 1. Initial semester & courses load
  useEffect(() => {
    if (status !== 'Demo Mode Active' && daSemesters.length === 0) {
      fetchDASemesters(network);
    }
  }, [status, daSemesters.length, fetchDASemesters, network]);

  // Shell reload event
  useEffect(() => {
    const handleRefresh = async () => {
      const state = useDataStore.getState();
      const sem = state.daSelectedSem || state.ttSelectedSem;
      if (sem) await state.fetchDACourses(network, sem, true);
      const courses = useDataStore.getState().daCourses;
      await Promise.all(
        courses.map((course) =>
          useDataStore
            .getState()
            .fetchDAAssignments(network, course.classId, true),
        ),
      );
    };
    const event = refreshEventFor('digitalAssignments');
    window.addEventListener(event, handleRefresh);
    return () => window.removeEventListener(event, handleRefresh);
  }, [network]);

  // Keep selected course valid across semester switches
  useEffect(() => {
    if (daCourses.length === 0) return;
    if (!daCourses.some((course) => course.classId === selectedClassId)) {
      setSelectedClassId(daCourses[0].classId);
    }
  }, [daCourses, selectedClassId]);

  // Resolve navigation targets from Home / Calendar
  useEffect(() => {
    if (!daTarget || daCourses.length === 0) return;
    const wanted = daTarget.courseTitle.trim().toLowerCase();
    const match = daCourses.find(
      (course) => course.title.trim().toLowerCase() === wanted,
    );
    if (match) {
      setSelectedClassId(match.classId);
      if (isMobile) setMobileShowDetail(true);
      setFocusTitle(daTarget.assignmentTitle);
      window.setTimeout(() => setFocusTitle(null), 4000);
    }
    setDaTarget(null);
  }, [daTarget, daCourses, setDaTarget, isMobile]);

  // Fetch assignments for active course
  useEffect(() => {
    if (selectedClassId && network && !daAssignments[selectedClassId]) {
      fetchDAAssignments(network, selectedClassId);
    }
  }, [selectedClassId, daAssignments, fetchDAAssignments, network]);

  // Gently preload assignments for remaining courses so next-due badges & sorting
  // are ready without stressing VTOP (350ms spacing, skips already-cached entries).
  useEffect(() => {
    if (
      !network ||
      status === 'Demo Mode Active' ||
      (typeof window !== 'undefined' && (window as any).__RETOP_OFFLINE__) ||
      daCourses.length === 0
    ) {
      return;
    }
    let cancelled = false;
    const missing = daCourses.filter(
      (c) =>
        c.classId &&
        c.classId !== selectedClassId &&
        !useDataStore.getState().daAssignments[c.classId],
    );
    if (missing.length === 0) return;

    (async () => {
      for (let i = 0; i < missing.length; i++) {
        if (cancelled) break;
        const cid = missing[i].classId;
        if (useDataStore.getState().daAssignments[cid]) continue;
        if (i > 0) await new Promise((r) => setTimeout(r, 350));
        if (cancelled) break;
        await useDataStore
          .getState()
          .fetchDAAssignments(network, cid, false, true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [daCourses, status, network, selectedClassId]);

  const appendFiles = (incoming: File[]) => {
    if (incoming.length === 0) return;
    const unsupported = incoming.filter((f) => !isSupportedDAFile(f));
    if (unsupported.length > 0) {
      showAlertDialog({
        title: 'Unsupported File Format',
        message: 'Allowed formats: PDF, JPG, PNG, WebP, DOC, DOCX, XLS, XLSX.',
      });
      return;
    }

    const incomingOffice = incoming.filter((f) => isOfficeFile(f));
    const currentHasOffice = queuedFiles.some((q) => isOfficeFile(q.file));
    const currentHasPdfOrImage = queuedFiles.some(
      (q) => isPdfFile(q.file) || isImageFile(q.file),
    );

    if (incomingOffice.length > 0) {
      if (
        incoming.length > 1 ||
        incomingOffice.length > 1 ||
        currentHasPdfOrImage ||
        currentHasOffice
      ) {
        showAlertDialog({
          title: 'Upload Office File Separately',
          message:
            'DOC, DOCX, XLS, and XLSX files cannot be merged with PDFs or images. Upload one office file on its own, or convert it to PDF first.',
        });
        return;
      }
      if (incomingOffice[0].size > DA_UPLOAD_MAX_BYTES) {
        showAlertDialog({
          title: 'File Too Large',
          message: `Office files must be under ${formatFileSize(DA_UPLOAD_MAX_BYTES)}. Convert to PDF to compress automatically.`,
        });
        return;
      }
      clearQueue();
      setQueuedFiles([makeQueueItem(incomingOffice[0])]);
      setStatusMsg(null);
      return;
    }

    if (currentHasOffice) {
      clearQueue();
      setQueuedFiles(incoming.map(makeQueueItem));
      setStatusMsg(null);
      return;
    }

    setQueuedFiles((prev) => [...prev, ...incoming.map(makeQueueItem)]);
    setStatusMsg(null);
  };

  // Global drag-and-drop file attachment
  useEffect(() => {
    if (!daDropFile) return;
    const file = daDropFile;
    setDaDropFile(null);
    appendFiles([file]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [daDropFile, setDaDropFile]);

  const nowMs = Date.now();
  const filteredCourses = daCourses || [];

  const activeCourse = useMemo(() => {
    return (
      daCourses.find((c) => c.classId === selectedClassId) ||
      daCourses[0] ||
      null
    );
  }, [daCourses, selectedClassId]);

  const { theoryCourses, labCourses } = useMemo(() => {
    const courseDueRank = (course: DACourse): [number, number] => {
      const assgns = daAssignments[course.classId];
      if (!assgns || assgns.length === 0) return [3, Infinity];
      const unsubmitted = assgns.filter((a) => !isAssignmentSubmitted(a));
      if (unsubmitted.length === 0) return [3, Infinity];
      const upcoming = unsubmitted
        .filter((a) => !isAssignmentOverdue(a, nowMs))
        .map((a) => getDueMs(a) ?? Infinity);
      if (upcoming.length > 0) return [0, Math.min(...upcoming)];
      const overdue = unsubmitted.map((a) => getDueMs(a) ?? Infinity);
      return [1, Math.min(...overdue)];
    };

    const sortByNearestDue = (list: DACourse[]) =>
      list
        .map((course, idx) => ({ course, idx, rank: courseDueRank(course) }))
        .sort((a, b) => {
          if (a.rank[0] !== b.rank[0]) return a.rank[0] - b.rank[0];
          if (a.rank[1] !== b.rank[1]) return a.rank[1] - b.rank[1];
          return a.idx - b.idx;
        })
        .map((entry) => entry.course);

    const theory: DACourse[] = [];
    const lab: DACourse[] = [];
    for (const c of filteredCourses) {
      if (isLabCourse(c)) lab.push(c);
      else theory.push(c);
    }
    return {
      theoryCourses: sortByNearestDue(theory),
      labCourses: sortByNearestDue(lab),
    };
  }, [filteredCourses, daAssignments, nowMs]);

  const upcomingMobile = useMemo(() => {
    if (!isMobile) return [];
    const items: Array<{
      course: DACourse;
      assgn: DAAssignment;
      dueMs?: number;
    }> = [];
    for (const course of filteredCourses) {
      for (const assgn of daAssignments[course.classId] || []) {
        if (
          !isAssignmentSubmitted(assgn) &&
          !isAssignmentOverdue(assgn, nowMs)
        ) {
          items.push({ course, assgn, dueMs: getDueMs(assgn) });
        }
      }
    }
    return items
      .sort((a, b) => (a.dueMs ?? Infinity) - (b.dueMs ?? Infinity))
      .slice(0, 3);
  }, [isMobile, filteredCourses, daAssignments, nowMs]);

  const currentAssignments = useMemo(() => {
    if (!activeCourse) return [];
    const list = daAssignments[activeCourse.classId] || [];
    return list.toSorted((a, b) => {
      const aSub = isAssignmentSubmitted(a);
      const bSub = isAssignmentSubmitted(b);
      if (aSub !== bSub) return aSub ? 1 : -1;
      return (getDueMs(a) ?? Infinity) - (getDueMs(b) ?? Infinity);
    });
  }, [activeCourse, daAssignments]);

  const queueTotalBytes = useMemo(
    () => queuedFiles.reduce((sum, q) => sum + q.file.size, 0),
    [queuedFiles],
  );
  const queueHasOffice = queuedFiles.some((q) => isOfficeFile(q.file));
  const queueNeedsBundle =
    !queueHasOffice &&
    (queuedFiles.length > 1 ||
      queuedFiles.some((q) => isImageFile(q.file)) ||
      queueTotalBytes > DA_UPLOAD_MAX_BYTES);

  const moveQueueItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= queuedFiles.length || fromIdx === toIdx) return;
    setQueuedFiles((prev) => {
      const next = prev.slice();
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const removeQueueItem = (id: string) => {
    setQueuedFiles((prev) => {
      const target = prev.find((q) => q.id === id);
      if (target) revokePreview(target);
      return prev.filter((q) => q.id !== id);
    });
  };

  const handleDownloadQP = async (e: React.MouseEvent, assgn: DAAssignment) => {
    e.stopPropagation();
    if (!activeCourse || !assgn.code) return;
    try {
      setDownloadingQP(assgn.code);
      await network.downloadQP(
        activeCourse.classId,
        assgn.code,
        `${activeCourse.code}_${assgn.code}_QP.pdf`,
      );
    } catch (error) {
      showAlertDialog({
        title: 'Download Failed',
        message: describeNetworkError(
          error,
          'Failed to download question paper.',
        ),
      });
    } finally {
      setDownloadingQP(null);
    }
  };

  const handleDownloadStudentDA = async (
    e: React.MouseEvent,
    assgn: DAAssignment,
  ) => {
    e.stopPropagation();
    if (!activeCourse || !assgn.code) return;
    try {
      setDownloadingDA(assgn.code);
      await network.downloadStudentDA(
        activeCourse.classId,
        assgn.code,
        `${activeCourse.code}_${assgn.code}_Submission.pdf`,
      );
    } catch (error) {
      showAlertDialog({
        title: 'Download Failed',
        message: describeNetworkError(
          error,
          'Failed to download assignment submission.',
        ),
      });
    } finally {
      setDownloadingDA(null);
    }
  };

  // Close upload modal on Escape (guarded when files/OTP are active).
  useEffect(() => {
    if (!activeUploadAssgn) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        void handleDismissUpload();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeUploadAssgn,
    otpState,
    isUploading,
    isProcessing,
    queuedFiles.length,
  ]);

  const handleOpenUploadForAssgn = (assgn: DAAssignment) => {
    if (!activeCourse || !assgn.canUpload || !assgn.code) return;
    const switching =
      activeUploadAssgn?.classId !== activeCourse.classId ||
      activeUploadAssgn?.code !== assgn.code;
    setActiveUploadAssgn({
      classId: activeCourse.classId,
      code: assgn.code,
      title: assgn.title,
      opt: assgn.opt || assgn.title,
    });
    if (switching) {
      setOtpState(null);
      setStatusMsg(null);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (fileInputRef.current) fileInputRef.current.value = '';
    appendFiles(files);
  };

  const handleExecuteUpload = async () => {
    if (queuedFiles.length === 0 || !activeUploadAssgn || !activeCourse) return;

    setStatusMsg(null);
    let fileToUpload: File;

    try {
      if (queueHasOffice) {
        const office = queuedFiles[0].file;
        if (office.size > DA_UPLOAD_MAX_BYTES) {
          setStatusMsg({
            type: 'error',
            text: `File exceeds ${formatFileSize(DA_UPLOAD_MAX_BYTES)}. Convert to PDF to compress.`,
          });
          return;
        }
        fileToUpload = office;
      } else if (queueNeedsBundle) {
        setIsProcessing(true);
        setStatusMsg({
          type: 'progress',
          text:
            queuedFiles.length > 1
              ? `Merging ${queuedFiles.length} files…`
              : 'Compressing PDF under 3.9 MB…',
        });
        const bundled = await bundleAndCompressToPdf(
          queuedFiles.map((q) => q.file),
          {
            maxBytes: DA_UPLOAD_MAX_BYTES,
            outputName: activeUploadAssgn.title,
            onProgress: (info) =>
              setStatusMsg({ type: 'progress', text: info.message }),
          },
        );
        fileToUpload = bundled.file;
        setStatusMsg({
          type: 'progress',
          text: `Ready (${formatFileSize(bundled.compressedSize)} · ${bundled.pageCount} ${bundled.pageCount === 1 ? 'page' : 'pages'}). Uploading…`,
        });
        setIsProcessing(false);
      } else {
        fileToUpload = queuedFiles[0].file;
      }

      setIsUploading(true);
      if (!queueNeedsBundle) {
        setStatusMsg({ type: 'progress', text: 'Uploading to VTOP…' });
      }

      // Open the upload view first so VTOP refreshes the CSRF token.
      await network.getDAUploadView(
        activeUploadAssgn.classId,
        activeUploadAssgn.code,
        true,
      );
      const responseHtml = await network.uploadStudentDA(
        activeUploadAssgn.classId,
        activeUploadAssgn.code,
        activeUploadAssgn.opt,
        fileToUpload,
      );

      const checkResult = checkDAUploadResponse(responseHtml);
      if (checkResult.requiresOtp) {
        setOtpState({
          requiresOtp: true,
          emailHint: checkResult.emailHint || '',
          otpPrefix: checkResult.otpPrefix || 'SDA -',
          otpVal: '',
        });
        setStatusMsg(null);
      } else if (checkResult.success) {
        setStatusMsg({
          type: 'success',
          text: `Uploaded ${formatFileSize(fileToUpload.size)} successfully!`,
        });
        setTimeout(() => {
          fetchDAAssignments(network, activeUploadAssgn.classId, true);
          clearQueue();
          setActiveUploadAssgn(null);
          setStatusMsg(null);
          setOtpState(null);
        }, 1200);
      } else {
        setStatusMsg({
          type: 'error',
          text: checkResult.error || 'Upload failed. Please try again.',
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to prepare or upload file.',
      });
    } finally {
      setIsProcessing(false);
      setIsUploading(false);
    }
  };

  const handleOtpSubmit = async () => {
    if (!otpState || !otpState.otpVal.trim() || !activeUploadAssgn) return;

    setIsUploading(true);
    setStatusMsg({ type: 'progress', text: 'Verifying OTP with VTOP…' });

    try {
      const responseHtml = await network.submitDAUploadOtp(
        otpState.otpVal.trim(),
      );
      const checkResult = checkDAUploadResponse(responseHtml);

      if (checkResult.success) {
        setStatusMsg({
          type: 'success',
          text: 'Verified & uploaded successfully!',
        });
        setTimeout(() => {
          fetchDAAssignments(network, activeUploadAssgn.classId, true);
          clearQueue();
          setActiveUploadAssgn(null);
          setStatusMsg(null);
          setOtpState(null);
        }, 1200);
      } else {
        setStatusMsg({
          type: 'error',
          text:
            checkResult.error ||
            (checkResult.requiresOtp
              ? 'That code was not accepted. Use the latest code from your email.'
              : 'OTP verification failed. Please check the code.'),
        });
      }
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'Failed to verify OTP.',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const selectCourse = (classId: string) => {
    setSelectedClassId(classId);
    if (isMobile) setMobileShowDetail(true);
  };

  const renderCourseGroup = (label: string | null, items: DACourse[]) => {
    if (items.length === 0) return null;
    return (
      <div className="flex flex-col gap-1.5 w-full">
        {label && (
          <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) px-1">
            {label}
          </span>
        )}
        <div className="flex flex-col gap-[2px] w-full">
          {items.map((course, idx) => {
            const isSelected =
              !isMobile && course.classId === activeCourse?.classId;
            const assgns = daAssignments[course.classId] || [];
            const unsubmitted = assgns.filter((a) => !isAssignmentSubmitted(a));
            const missedCount = unsubmitted.filter((a) =>
              isAssignmentOverdue(a, nowMs),
            ).length;
            const upcomingSorted = unsubmitted
              .filter((a) => !isAssignmentOverdue(a, nowMs))
              .sort(
                (a, b) => (getDueMs(a) ?? Infinity) - (getDueMs(b) ?? Infinity),
              );
            const earliest = upcomingSorted[0];
            const allDone = assgns.length > 0 && unsubmitted.length === 0;
            const shape =
              items.length === 1
                ? 'rounded-[18px]'
                : idx === 0
                  ? 'rounded-t-[18px] rounded-b-[4px]'
                  : idx === items.length - 1
                    ? 'rounded-t-[4px] rounded-b-[18px]'
                    : 'rounded-[4px]';

            return (
              <button
                key={course.classId}
                type="button"
                onClick={() => selectCourse(course.classId)}
                className={`w-full px-4 py-3.5 text-left border-0 transition-colors cursor-pointer flex flex-col gap-1.5 ${shape} ${
                  isSelected
                    ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                    : 'bg-(--mtrl-sys-color-surface-container) hover:bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5 w-full">
                  <span className="text-[15px] font-bold leading-snug line-clamp-2 flex-1 min-w-0">
                    {course.title}
                  </span>
                  {missedCount > 0 ? (
                    <Badge tone="error">
                      {missedCount > 1 ? `${missedCount} missed` : 'Missed'}
                    </Badge>
                  ) : earliest ? (
                    <Badge
                      tone={
                        formatRelativeDue(
                          earliest.dueDate,
                          getDueMs(earliest),
                          nowMs,
                        ).urgent
                          ? 'error'
                          : 'tertiary'
                      }
                    >
                      {formatDueShort(earliest.dueDate, getDueMs(earliest))}
                    </Badge>
                  ) : allDone ? (
                    <MtrlIcon
                      name="check"
                      className="text-[18px] text-(--mtrl-sys-color-primary) shrink-0"
                    />
                  ) : null}
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`text-[11px] font-medium truncate ${
                      isSelected
                        ? 'text-(--mtrl-sys-color-on-secondary-container)/80'
                        : 'text-(--mtrl-sys-color-on-surface-variant)'
                    }`}
                  >
                    {course.code}
                  </span>
                  <CourseTypeBadge type={course.type} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const renderUploadModal = () => {
    if (!activeUploadAssgn || typeof document === 'undefined') return null;
    const busy = isProcessing || isUploading;

    return createPortal(
      <div
        className={`fixed inset-0 z-[9500] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[2px] ${FADE_IN_150}`}
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !busy) {
            void handleDismissUpload();
          }
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Upload ${activeUploadAssgn.title}`}
          onDragOver={(e) => {
            if (!busy) {
              e.preventDefault();
              setIsDraggingOverWindow(true);
            }
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDraggingOverWindow(false);
          }}
          onDrop={(e) => {
            if (busy || draggingId) return;
            e.preventDefault();
            setIsDraggingOverWindow(false);
            const dropped = Array.from(e.dataTransfer.files || []);
            if (dropped.length > 0) appendFiles(dropped);
          }}
          className={`relative z-[9501] w-full max-w-[520px] max-h-[85vh] flex flex-col rounded-[28px] bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) border transition-colors shadow-2xl overflow-hidden ${
            isDraggingOverWindow
              ? 'border-(--mtrl-sys-color-primary) ring-2 ring-(--mtrl-sys-color-primary)/40'
              : 'border-(--mtrl-sys-color-outline-variant)/40'
          } ${POPUP_OPEN}`}
        >
          {/* Window Header */}
          <div className="px-6 pt-5 pb-3.5 flex items-start justify-between gap-3 border-b border-(--mtrl-sys-color-outline-variant)/30 shrink-0">
            <div className="min-w-0 flex flex-col gap-0.5">
              <h3 className="text-lg font-bold font-expanded leading-snug truncate">
                {activeUploadAssgn.title}
              </h3>
              <span className="text-xs text-(--mtrl-sys-color-on-surface-variant) truncate">
                {activeCourse
                  ? `${activeCourse.title} · ${activeCourse.code}`
                  : 'Upload assignment'}
              </span>
            </div>
            <MtrlIconButton
              icon="close"
              size="s"
              variant="standard"
              disabled={busy}
              ariaLabel="Close upload window"
              onClick={handleDismissUpload}
            />
          </div>

          {/* Window Body */}
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar px-6 py-4 flex flex-col gap-3.5">
            {queuedFiles.length === 0 && !otpState ? (
              <div className="rounded-2xl border border-dashed border-(--mtrl-sys-color-outline-variant) bg-(--mtrl-sys-color-surface-container-low) px-5 py-9 flex flex-col items-center justify-center text-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container) flex items-center justify-center">
                  <MtrlIcon name="upload_file" className="text-[26px]" />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-semibold text-(--mtrl-sys-color-on-surface)">
                    Drop PDFs or images here
                  </span>
                  <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                    Add multiple PDFs or images, order them, and auto-compress
                    into one PDF under 3.9 MB.
                  </span>
                </div>
                <MtrlButton
                  variant="tonal"
                  size="s"
                  icon="attach_file"
                  text="Add files"
                  onClick={() => fileInputRef.current?.click()}
                />
              </div>
            ) : (
              <>
                {queuedFiles.length > 0 && (
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-bold text-(--mtrl-sys-color-on-surface)">
                      {queuedFiles.length}{' '}
                      {queuedFiles.length === 1 ? 'file' : 'files'} ·{' '}
                      {formatFileSize(queueTotalBytes)}
                    </span>
                    {queueNeedsBundle && (
                      <Badge tone="tertiary">
                        Merge &amp; compress ≤ 3.9 MB
                      </Badge>
                    )}
                  </div>
                )}

                {queuedFiles.length > 0 && (
                  <div className="flex flex-col gap-[2px]">
                    {queuedFiles.map((item, idx) => {
                      const shape =
                        queuedFiles.length === 1
                          ? 'rounded-[16px]'
                          : idx === 0
                            ? 'rounded-t-[16px] rounded-b-[4px]'
                            : idx === queuedFiles.length - 1
                              ? 'rounded-t-[4px] rounded-b-[16px]'
                              : 'rounded-[4px]';
                      const isOver =
                        dragOverId === item.id && draggingId !== item.id;
                      const ext = getFileExtension(item.file.name);
                      return (
                        <div
                          key={item.id}
                          draggable={!busy && queuedFiles.length > 1}
                          onDragStart={() => setDraggingId(item.id)}
                          onDragEnd={() => {
                            setDraggingId(null);
                            setDragOverId(null);
                          }}
                          onDragOver={(e) => {
                            if (!busy && draggingId && draggingId !== item.id) {
                              e.preventDefault();
                              setDragOverId(item.id);
                            }
                          }}
                          onDragLeave={() => {
                            if (dragOverId === item.id) setDragOverId(null);
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            const fromIdx = queuedFiles.findIndex(
                              (q) => q.id === draggingId,
                            );
                            moveQueueItem(fromIdx, idx);
                            setDraggingId(null);
                            setDragOverId(null);
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2.5 bg-(--mtrl-sys-color-surface-container-high) ${shape} transition-all ${
                            isOver
                              ? 'ring-2 ring-(--mtrl-sys-color-primary)'
                              : ''
                          } ${draggingId === item.id ? 'opacity-60' : ''}`}
                        >
                          {queuedFiles.length > 1 && (
                            <span className="w-5 h-5 rounded-full bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface-variant) text-[10px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                          )}
                          {item.previewUrl ? (
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="w-9 h-9 rounded-lg object-cover shrink-0 bg-(--mtrl-sys-color-surface)"
                            />
                          ) : (
                            <span className="w-9 h-9 rounded-lg bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container) text-[10px] font-bold flex items-center justify-center shrink-0">
                              {ext.slice(0, 4)}
                            </span>
                          )}
                          <div className="min-w-0 flex-1 flex flex-col">
                            <span
                              className="text-xs font-semibold text-(--mtrl-sys-color-on-surface) truncate"
                              title={item.file.name}
                            >
                              {item.file.name}
                            </span>
                            <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
                              {formatFileSize(item.file.size)}
                            </span>
                          </div>
                          {!busy && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              {queuedFiles.length > 1 && (
                                <>
                                  <MtrlIconButton
                                    icon="arrow_upward"
                                    size="xs"
                                    variant="standard"
                                    disabled={idx === 0}
                                    ariaLabel={`Move ${item.file.name} up`}
                                    onClick={() => moveQueueItem(idx, idx - 1)}
                                  />
                                  <MtrlIconButton
                                    icon="arrow_downward"
                                    size="xs"
                                    variant="standard"
                                    disabled={idx === queuedFiles.length - 1}
                                    ariaLabel={`Move ${item.file.name} down`}
                                    onClick={() => moveQueueItem(idx, idx + 1)}
                                  />
                                </>
                              )}
                              <MtrlIconButton
                                icon="close"
                                size="xs"
                                variant="standard"
                                ariaLabel={`Remove ${item.file.name}`}
                                onClick={() => removeQueueItem(item.id)}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {queuedFiles.length > 1 && !busy && (
                  <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant) px-1">
                    Drag rows or use arrows to set page order.
                  </span>
                )}
              </>
            )}

            {/* OTP Verification Prompt */}
            {otpState && (
              <div className="flex flex-col gap-2.5 p-3.5 rounded-2xl bg-(--mtrl-sys-color-tertiary-container)/35 border border-(--mtrl-sys-color-tertiary)/40">
                <div className="flex items-center gap-2 text-xs font-bold text-(--mtrl-sys-color-tertiary)">
                  <MtrlIcon name="lock" className="text-[16px]" />
                  <span>OTP Verification Required</span>
                </div>
                <p className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                  Enter the code sent to{' '}
                  {otpState.emailHint || 'your registered email'}:
                </p>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-2 rounded-xl bg-(--mtrl-sys-color-surface-container-highest) font-mono font-bold text-xs text-(--mtrl-sys-color-on-surface-variant)">
                    {otpState.otpPrefix}
                  </span>
                  <input
                    type="text"
                    maxLength={6}
                    autoFocus
                    value={otpState.otpVal}
                    onChange={(e) =>
                      setOtpState({
                        ...otpState,
                        otpVal: e.target.value.replace(/[^0-9]/g, ''),
                      })
                    }
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (
                        e.nativeEvent.isComposing ||
                        e.nativeEvent.keyCode === 229
                      ) {
                        return;
                      }
                      if (
                        e.key === 'Enter' &&
                        otpState.otpVal.length >= 4 &&
                        !busy
                      ) {
                        e.preventDefault();
                        handleOtpSubmit();
                      }
                    }}
                    placeholder="123456"
                    className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-(--mtrl-sys-color-surface) border border-(--mtrl-sys-color-outline-variant) font-mono font-bold text-sm tracking-widest text-(--mtrl-sys-color-on-surface) outline-none focus:border-(--mtrl-sys-color-primary)"
                  />
                  <MtrlButton
                    variant="filled"
                    size="s"
                    text={busy ? 'Verifying…' : 'Confirm OTP'}
                    disabled={busy || otpState.otpVal.length < 4}
                    onClick={handleOtpSubmit}
                  />
                </div>
              </div>
            )}

            {/* Progress / Status Banner */}
            {statusMsg && (
              <div
                role={statusMsg.type === 'error' ? 'alert' : 'status'}
                className={`px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                  statusMsg.type === 'error'
                    ? 'bg-(--mtrl-sys-color-error-container) text-(--mtrl-sys-color-on-error-container)'
                    : statusMsg.type === 'success'
                      ? 'bg-(--att-safe-container) text-(--att-safe)'
                      : 'bg-(--mtrl-sys-color-surface-container-high) text-(--mtrl-sys-color-on-surface)'
                }`}
              >
                {statusMsg.type === 'progress' ? (
                  <MtrlLoadingIndicator size={24} />
                ) : (
                  <MtrlIcon
                    name={
                      statusMsg.type === 'success' ? 'check_circle' : 'error'
                    }
                    className="text-[16px] shrink-0"
                  />
                )}
                <span>{statusMsg.text}</span>
              </div>
            )}
          </div>

          {/* Window Footer */}
          {!otpState && (
            <div className="px-6 py-3.5 border-t border-(--mtrl-sys-color-outline-variant)/30 flex flex-wrap items-center justify-between gap-2 shrink-0 bg-(--mtrl-sys-color-surface-container)">
              <div className="flex items-center gap-2">
                {queuedFiles.length > 0 && !queueHasOffice && !busy && (
                  <MtrlButton
                    variant="tonal"
                    size="xs"
                    icon="attach_file"
                    text="Add files"
                    onClick={() => fileInputRef.current?.click()}
                  />
                )}
                <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
                  pdf, images, doc, xls ≤ 3.9 MB
                </span>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <MtrlButton
                  variant="text"
                  size="s"
                  text="Cancel"
                  disabled={busy}
                  onClick={handleDismissUpload}
                />
                <MtrlButton
                  variant="filled"
                  size="s"
                  icon="cloud_upload"
                  text={
                    isProcessing
                      ? 'Compressing…'
                      : isUploading
                        ? 'Uploading…'
                        : queueNeedsBundle
                          ? 'Compress & Upload'
                          : 'Submit'
                  }
                  disabled={busy || queuedFiles.length === 0}
                  onClick={handleExecuteUpload}
                />
              </div>
            </div>
          )}
        </div>
      </div>,
      getPortalRoot(),
    );
  };

  if (status === 'Offline - Not Synced') {
    return <OfflineNotSynced pageName="Digital Assignments" />;
  }

  const showOverview = !isMobile || !mobileShowDetail;
  const showDetail = !isMobile || mobileShowDetail;

  const activeDoneCount = currentAssignments.filter(
    isAssignmentSubmitted,
  ).length;
  const activeTotalCount = currentAssignments.length;
  const activeMissedCount = currentAssignments.filter((a) =>
    isAssignmentOverdue(a, nowMs),
  ).length;

  return (
    <div
      id="retop-da-page"
      className="h-full w-full bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface) overflow-y-auto custom-scrollbar relative z-0"
    >
      {daError && (
        <div className="mx-4 sm:mx-6 md:mx-8 mt-4 flex items-center justify-between gap-3 rounded-2xl border border-(--att-danger)/40 bg-(--att-danger-container) px-4 py-3 text-xs font-bold text-(--att-danger)">
          <span className="min-w-0 truncate">{daError}</span>
          <MtrlButton
            variant="outlined"
            size="xs"
            text="Retry"
            onClick={() => {
              if (!daSelectedSem) {
                fetchDASemesters(network, true);
              } else {
                fetchDACourses(network, daSelectedSem, true);
                if (selectedClassId) {
                  fetchDAAssignments(network, selectedClassId, true);
                }
              }
            }}
          />
        </div>
      )}

      <div className="px-4 sm:px-6 md:px-8 lg:pr-14 pt-4 pb-24 w-full max-w-6xl mx-auto flex flex-col md:flex-row gap-6 items-start">
        {/* ================= LEFT COLUMN: COURSES OVERVIEW ================= */}
        {showOverview && (
          <div className="w-full md:w-80 lg:w-96 shrink-0 flex flex-col gap-4">
            {isMobile && upcomingMobile.length > 0 && (
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant) px-1 pb-1">
                  Upcoming
                </span>
                {upcomingMobile.map(({ course, assgn, dueMs }, idx) => {
                  const rel = formatRelativeDue(assgn.dueDate, dueMs, nowMs);
                  return (
                    <div
                      key={`${course.classId}-${assgn.code || idx}`}
                      onClick={() => selectCourse(course.classId)}
                      className={`py-2.5 px-1 flex flex-col gap-1 cursor-pointer ${
                        idx < upcomingMobile.length - 1
                          ? 'border-b border-(--mtrl-sys-color-outline-variant)/40'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-(--mtrl-sys-color-on-surface-variant) truncate">
                          {course.title}
                        </span>
                        <Badge tone={rel.urgent ? 'error' : 'tertiary'}>
                          {rel.label}
                        </Badge>
                      </div>
                      <span className="text-[15px] font-bold leading-snug text-(--mtrl-sys-color-on-surface)">
                        {assgn.title}
                      </span>
                      {assgn.maxMark && (
                        <span className="text-xs text-(--mtrl-sys-color-on-surface-variant)">
                          {assgn.maxMark} marks
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                Courses
              </span>
              {daLoading && (
                <span className="text-[10px] font-semibold text-(--mtrl-sys-color-primary) animate-pulse">
                  Syncing
                </span>
              )}
            </div>

            {filteredCourses.length > 0 ? (
              theoryCourses.length > 0 && labCourses.length > 0 ? (
                <div className="flex flex-col gap-4 w-full">
                  {renderCourseGroup('Theory', theoryCourses)}
                  {renderCourseGroup('Lab', labCourses)}
                </div>
              ) : (
                renderCourseGroup(null, filteredCourses)
              )
            ) : daLoading ? (
              <div
                className="flex flex-col gap-2.5 animate-pulse"
                role="status"
                aria-busy="true"
                aria-label="Loading courses"
              >
                {[...Array(4)].map((_, i) => (
                  <div
                    key={i}
                    className="h-20 rounded-2xl bg-(--mtrl-sys-color-surface-container)"
                  />
                ))}
              </div>
            ) : (
              <div className="mtrl-card mtrl-card--filled p-6 text-center text-xs text-(--mtrl-sys-color-on-surface-variant) rounded-3xl flex flex-col items-center gap-3">
                <span>
                  No courses for this semester. Refresh the list or switch
                  semesters in the top bar.
                </span>
                <MtrlButton
                  variant="tonal"
                  size="xs"
                  text="Retry"
                  onClick={() =>
                    daSelectedSem
                      ? fetchDACourses(network, daSelectedSem, true)
                      : fetchDASemesters(network, true)
                  }
                />
              </div>
            )}
          </div>
        )}

        {/* ================= RIGHT COLUMN: COURSE DETAIL & ASSIGNMENTS ================= */}
        {showDetail && (
          <div
            key={activeCourse?.classId || 'empty'}
            className={`flex-1 min-w-0 w-full flex flex-col gap-5 ${PAGE_CROSSFADE}`}
          >
            {activeCourse ? (
              <>
                {isMobile && (
                  <div className="flex items-center -mb-2">
                    <MtrlIconButton
                      icon="arrow_back"
                      variant="tonal"
                      size="s"
                      ariaLabel="Back to courses"
                      onClick={() => setMobileShowDetail(false)}
                    />
                  </div>
                )}

                {/* Flat Course Hero matching DACourseDetailScreen */}
                <div className="px-1 flex flex-col gap-1.5">
                  <h2 className="text-xl md:text-2xl font-bold font-expanded text-(--mtrl-sys-color-on-surface) leading-tight">
                    {activeCourse.title}
                  </h2>
                  <div className="flex items-center gap-2 flex-wrap text-xs text-(--mtrl-sys-color-on-surface-variant)">
                    <span className="font-semibold">{activeCourse.code}</span>
                    <CourseTypeBadge type={activeCourse.type} />
                    {activeTotalCount > 0 &&
                      activeDoneCount < activeTotalCount && (
                        <Badge
                          tone={activeMissedCount > 0 ? 'error' : 'tertiary'}
                        >
                          {activeDoneCount} / {activeTotalCount}
                        </Badge>
                      )}
                    {activeCourse.faculty && (
                      <span className="inline-flex items-center gap-1 ml-1">
                        <MtrlIcon name="person" className="text-[14px]" />
                        {activeCourse.faculty}
                      </span>
                    )}
                  </div>
                </div>

                {/* Assignments List */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-semibold tracking-wider text-(--mtrl-sys-color-on-surface-variant) px-1">
                    Assignments
                  </span>

                  {currentAssignments.length > 0 ? (
                    <div className="flex flex-col gap-[2px] w-full">
                      {currentAssignments.map((assgn, idx) => {
                        const isSubmitted = isAssignmentSubmitted(assgn);
                        const dueMs = getDueMs(assgn);
                        const isOverdue = isAssignmentOverdue(assgn, nowMs);
                        const isFocused =
                          focusTitle !== null &&
                          assgn.title.trim().toLowerCase() ===
                            focusTitle.trim().toLowerCase();
                        const shapeClass =
                          currentAssignments.length === 1
                            ? 'rounded-[18px]'
                            : idx === 0
                              ? 'rounded-t-[18px] rounded-b-[4px]'
                              : idx === currentAssignments.length - 1
                                ? 'rounded-t-[4px] rounded-b-[18px]'
                                : 'rounded-[4px]';

                        return (
                          <div
                            key={`${activeCourse.classId}-${assgn.code || idx}`}
                            className={`p-4 ${shapeClass} bg-(--mtrl-sys-color-surface-container) transition-colors flex flex-col gap-2.5 ${
                              isFocused
                                ? 'ring-2 ring-(--mtrl-sys-color-primary)'
                                : ''
                            }`}
                          >
                            {/* Top Row: Title + Status Pill */}
                            <div className="flex items-start justify-between gap-3">
                              <h3 className="font-bold text-base text-(--mtrl-sys-color-on-surface) leading-snug min-w-0 flex-1">
                                {assgn.title}
                              </h3>
                              <Badge
                                tone={
                                  isSubmitted
                                    ? 'success'
                                    : isOverdue
                                      ? 'error'
                                      : 'warning'
                                }
                              >
                                {isSubmitted
                                  ? 'Submitted'
                                  : isOverdue
                                    ? 'Overdue'
                                    : 'Pending'}
                              </Badge>
                            </div>

                            {/* Metadata + Action Row matching DAAssignmentCard */}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-(--mtrl-sys-color-on-surface-variant)">
                                {assgn.maxMark && (
                                  <span>{assgn.maxMark} marks</span>
                                )}
                                {assgn.weightage &&
                                  (() => {
                                    const maxVal = parseFloat(
                                      assgn.maxMark || '',
                                    );
                                    const wtVal = parseFloat(assgn.weightage);
                                    const same =
                                      Number.isFinite(maxVal) &&
                                      Number.isFinite(wtVal) &&
                                      Math.abs(maxVal - wtVal) < 1e-4;
                                    return same ? null : (
                                      <span>Weightage: {assgn.weightage}</span>
                                    );
                                  })()}
                                {!isSubmitted && assgn.dueDate && (
                                  <span
                                    className={
                                      isOverdue
                                        ? 'font-semibold text-(--mtrl-sys-color-error)'
                                        : 'font-medium text-(--mtrl-sys-color-on-surface)'
                                    }
                                  >
                                    Due {formatDueShort(assgn.dueDate, dueMs)}
                                  </span>
                                )}
                                {isSubmitted && assgn.lastUpdated && (
                                  <span className="font-medium text-(--mtrl-sys-color-primary)">
                                    Uploaded {assgn.lastUpdated}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2 flex-wrap ml-auto">
                                {assgn.hasQP && assgn.code && (
                                  <MtrlButton
                                    variant="tonal"
                                    size="xs"
                                    icon="description"
                                    text={
                                      downloadingQP === assgn.code
                                        ? 'Downloading…'
                                        : 'QP'
                                    }
                                    disabled={downloadingQP === assgn.code}
                                    title="Download Question paper"
                                    onClick={(e) =>
                                      handleDownloadQP(e as any, assgn)
                                    }
                                  />
                                )}
                                {isSubmitted && assgn.code && (
                                  <MtrlButton
                                    variant="tonal"
                                    size="xs"
                                    icon="download"
                                    text={
                                      downloadingDA === assgn.code
                                        ? 'Downloading…'
                                        : 'Download'
                                    }
                                    disabled={downloadingDA === assgn.code}
                                    title="Download Your Submitted File"
                                    onClick={(e) =>
                                      handleDownloadStudentDA(e as any, assgn)
                                    }
                                  />
                                )}
                                {assgn.canUpload && (
                                  <MtrlButton
                                    variant={isSubmitted ? 'tonal' : 'filled'}
                                    size="xs"
                                    icon="cloud_upload"
                                    text={isSubmitted ? 'Re-upload' : 'Upload'}
                                    onClick={() =>
                                      handleOpenUploadForAssgn(assgn)
                                    }
                                  />
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="p-8 rounded-3xl bg-(--mtrl-sys-color-surface-container) text-center flex flex-col items-center justify-center gap-2">
                      <MtrlIcon
                        name="description"
                        className="text-[32px] text-(--mtrl-sys-color-on-surface-variant)/60"
                      />
                      <span className="text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
                        No digital assignments found for this course.
                      </span>
                    </div>
                  )}
                </div>
              </>
            ) : filteredCourses.length > 0 ? (
              <EmptyState
                icon={() => (
                  <MtrlIcon name="assignment" className="text-[40px]" />
                )}
                msg="No course selected"
                subMsg="Select a course from the left menu to view and submit digital assignments."
              />
            ) : null}
          </div>
        )}
      </div>

      {/* Separate Upload & PDF Merge/Compress Modal Window */}
      {renderUploadModal()}

      {/* Hidden multi-file picker (no capture/scanning) */}
      <input
        type="file"
        ref={fileInputRef}
        multiple
        style={{ display: 'none' }}
        accept={DA_FILE_ACCEPT}
        onChange={handleFileInputChange}
      />
    </div>
  );
}
