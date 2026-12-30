import { useEffect, useMemo, useState } from 'react';
import { MtrlButton, MtrlIcon } from '../mtrl';
import { Badge, CourseTypeBadge } from '../ui/Badge';
import { useDataStore } from '../../store/dataStore';
import type {
  AttendanceRecord,
  DetailedAttendanceCourse,
} from '../../types/vtop';
import { buildCanonicalCombinedRecords, ClassHistory } from './ClassHistory';
import {
  historyEntryIdFor,
  shouldClearOverride,
  type TileOverrideStatus,
} from './tileOverrides';
import {
  buildCalendarDayOrderMap,
  buildUpcomingAttendanceRecords,
  flattenCalendarEvents,
} from './upcomingRecords';
import { WhatIfCalculator } from './WhatIfCalculator';

export const CourseDetail = ({
  course,
  records,
  recordsLoading,
  sortOrder,
  onSortChange,
  isNinePointer,
  compact,
  onBack,
}: {
  course: DetailedAttendanceCourse;
  records: AttendanceRecord[] | null;
  recordsLoading: boolean;
  sortOrder: 'asc' | 'desc';
  onSortChange: (order: 'asc' | 'desc') => void;
  isNinePointer: boolean;
  compact: boolean;
  onBack: () => void;
}) => {
  const ttCourses = useDataStore((state) => state.ttCourses || []);
  const calGridData = useDataStore((state) => state.calGridData || []);
  const examGroups = useDataStore((state) => state.examGroups || []);

  const [tileOverrides, setTileOverrides] = useState<
    Record<string, TileOverrideStatus>
  >({});

  useEffect(() => {
    setTileOverrides({});
  }, [course.courseId, course.classType]);

  const calendarEvents = useMemo(
    () => flattenCalendarEvents(calGridData),
    [calGridData],
  );

  const calendarDayOrders = useMemo(
    () => buildCalendarDayOrderMap(calendarEvents),
    [calendarEvents],
  );

  const upcomingRecords = useMemo(
    () =>
      buildUpcomingAttendanceRecords({
        course,
        recordedRecords: records ?? [],
        ttCourses,
        calendarEvents,
        examGroups,
      }),
    [course, records, ttCourses, calendarEvents, examGroups],
  );

  // Canonical newest-first IDs shared by WhatIfCalculator and ClassHistory
  // so toggling sortOrder never shifts an override onto a different entry.
  const { recordIdsByRef, recordsByEntryId } = useMemo(() => {
    const canonical = buildCanonicalCombinedRecords(records, upcomingRecords);
    const seen = new Map<string, number>();
    const idsByRef = new Map<AttendanceRecord, string>();
    const byId = new Map<string, AttendanceRecord>();
    for (const rec of canonical) {
      const baseKey = `${rec.date}|${rec.slot}|${rec.dayTime}|${rec.status}`;
      const occ = (seen.get(baseKey) ?? 0) + 1;
      seen.set(baseKey, occ);
      const id = historyEntryIdFor(rec, occ);
      idsByRef.set(rec, id);
      byId.set(id, rec);
    }
    return { recordIdsByRef: idsByRef, recordsByEntryId: byId };
  }, [records, upcomingRecords]);

  const applyOverride = (
    entryId: string,
    status: TileOverrideStatus | null,
  ) => {
    setTileOverrides((prev) => {
      if (status === null) {
        if (!(entryId in prev)) return prev;
        const next = { ...prev };
        delete next[entryId];
        return next;
      }
      const targetRecord = recordsByEntryId.get(entryId);
      if (targetRecord && shouldClearOverride(targetRecord, status)) {
        if (!(entryId in prev)) return prev;
        const next = { ...prev };
        delete next[entryId];
        return next;
      }
      return { ...prev, [entryId]: status };
    });
  };

  return (
    <div className="flex flex-col gap-5 pt-4">
      {compact && (
        <MtrlButton
          variant="text"
          icon="arrow_back"
          text="Back to courses"
          onClick={onBack}
          className="self-start"
        />
      )}

      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone="on-surface">{course.courseCode}</Badge>
          <CourseTypeBadge type={course.classType} tone="on-surface" />
          {course.debarStatus !== '-' && (
            <Badge tone="error" ariaLabel="Debarred">
              Debarred
            </Badge>
          )}
        </div>
        <h2 className="text-2xl font-extrabold font-expanded leading-tight text-(--mtrl-sys-color-on-surface) wrap-break-word">
          {course.courseTitle}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-(--mtrl-sys-color-on-surface-variant)">
          <span className="inline-flex items-center gap-1.5">
            <MtrlIcon name="person" className="text-[16px]" />
            {course.faculty}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <MtrlIcon name="event" className="text-[16px]" />
            {course.classDetail}
          </span>
        </div>
      </header>

      <WhatIfCalculator
        course={course}
        isNinePointer={isNinePointer}
        upcomingRecords={upcomingRecords}
        recordsByEntryId={recordsByEntryId}
        tileOverrides={tileOverrides}
        calendarEvents={calendarEvents}
        examGroups={examGroups}
        onResetTileOverrides={() => setTileOverrides({})}
      />

      <ClassHistory
        records={records}
        upcomingRecords={upcomingRecords}
        recordIdsByRef={recordIdsByRef}
        calendarDayOrders={calendarDayOrders}
        tileOverrides={tileOverrides}
        onSetOverride={applyOverride}
        sortOrder={sortOrder}
        loading={recordsLoading}
        noClasses={course.total <= 0}
        onSortChange={onSortChange}
      />
    </div>
  );
};
