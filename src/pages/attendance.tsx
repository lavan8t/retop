import { refreshEventFor } from '../utils/routes';
import { useCallback, useEffect, useState } from 'react';
import { useDataStore } from '../store/dataStore';
import { VTOPNetwork } from '../utils/network';
import { OfflineNotSynced } from '../components/ui/OfflineNotSynced';
import {
  AttendanceEmpty,
  AttendanceError,
  AttendanceLoading,
} from '../components/attendance/AttendanceStates';
import {
  CourseList,
  courseKey,
  sortCoursesLowToHigh,
} from '../components/attendance/CourseList';
import { CourseDetail } from '../components/attendance/CourseDetail';
import { Overview } from '../components/attendance/Overview';

const useIsWide = (): boolean => {
  const [wide, setWide] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(min-width: 1024px)').matches,
  );
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
};

export const AttendancePage = ({ network }: { network: VTOPNetwork }) => {
  const {
    attSelectedSem,
    detailedAttendance,
    attLoading,
    attendanceRecords,
    attRecordsLoading,
    status,
    stats,
  } = useDataStore();

  const isNinePointer = parseFloat(stats?.cgpa || '0') >= 9;

  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [loadFailed, setLoadFailed] = useState(false);
  const isWide = useIsWide();

  const selectedCourseObj = detailedAttendance.find(
    (course) => courseKey(course) === selectedCourse,
  );

  const load = useCallback(
    async (forceRefresh: boolean) => {
      const state = useDataStore.getState();
      const sem = state.attSelectedSem || state.ttSelectedSem;
      if (!sem || !network) return;
      await state.fetchDetailedAttendance(network, sem, forceRefresh);
      const after = useDataStore.getState();
      setLoadFailed(
        after.detailedAttendance.length === 0 &&
          after.status !== 'Offline - Not Synced',
      );
    },
    [network],
  );

  useEffect(() => {
    if (attSelectedSem && network) void load(false);
  }, [attSelectedSem, network, load]);

  useEffect(() => {
    if (detailedAttendance.length === 0) return;
    const exists = detailedAttendance.some(
      (course) => courseKey(course) === selectedCourse,
    );
    if (!exists) {
      const first = sortCoursesLowToHigh(detailedAttendance)[0];
      const key = courseKey(first);
      setSelectedCourse(key);
      if (attSelectedSem && network) {
        useDataStore
          .getState()
          .fetchAttendanceRecords(
            network,
            attSelectedSem,
            first.courseId,
            first.classType,
          );
      }
    }
  }, [detailedAttendance, selectedCourse, attSelectedSem, network]);

  useEffect(() => {
    const handleRefresh = () => void load(true);
    const event = refreshEventFor('attendance');
    window.addEventListener(event, handleRefresh);
    return () => window.removeEventListener(event, handleRefresh);
  }, [load]);

  useEffect(() => {
    if (isWide || !selectedCourse) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedCourse(null);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isWide, selectedCourse]);

  const selectCourse = (key: string) => {
    setSelectedCourse(key);
    const course = detailedAttendance.find((item) => courseKey(item) === key);
    if (course && attSelectedSem && network) {
      useDataStore
        .getState()
        .fetchAttendanceRecords(
          network,
          attSelectedSem,
          course.courseId,
          course.classType,
        );
    }
  };

  if (attLoading && detailedAttendance.length === 0) {
    return <AttendanceLoading />;
  }

  if (status === 'Offline - Not Synced') {
    return (
      <div className="h-full pb-32 md:pb-12">
        <OfflineNotSynced pageName="Attendance" />
      </div>
    );
  }

  if (loadFailed) {
    return (
      <AttendanceError
        onRetry={() => {
          void load(true);
        }}
      />
    );
  }

  if (detailedAttendance.length === 0) {
    return <AttendanceEmpty />;
  }

  const records = selectedCourse ? attendanceRecords[selectedCourse] : null;

  const overview = (
    <Overview courses={detailedAttendance} isNinePointer={isNinePointer} />
  );

  const listPane = (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto custom-scrollbar pb-32 lg:pb-24 px-4 md:px-6 gap-2">
      {overview}
      <CourseList
        courses={detailedAttendance}
        selectedKey={selectedCourse}
        isNinePointer={isNinePointer}
        onSelect={selectCourse}
      />
    </div>
  );

  const detailPane = selectedCourseObj ? (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto custom-scrollbar pb-32 lg:pb-24 px-4 md:px-6 lg:pl-8 lg:pr-14">
      <CourseDetail
        course={selectedCourseObj}
        records={records}
        recordsLoading={attRecordsLoading}
        sortOrder={sortOrder}
        onSortChange={setSortOrder}
        isNinePointer={isNinePointer}
        compact={!isWide}
        onBack={() => setSelectedCourse(null)}
      />
    </div>
  ) : (
    <div className="flex h-full items-center justify-center px-6 text-sm text-(--mtrl-sys-color-on-surface-variant)">
      Select a course to see its details.
    </div>
  );

  return (
    <div className="h-full w-full bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface) relative z-0 overflow-hidden">
      {isWide ? (
        <div className="flex h-full w-full min-w-0">
          <div className="w-[34%] min-w-[280px] max-w-[460px] shrink-0 h-full min-h-0 overflow-hidden border-r border-(--mtrl-sys-color-outline-variant)/40">
            {listPane}
          </div>
          <div className="flex-1 min-w-0 h-full min-h-0 overflow-hidden">
            {detailPane}
          </div>
        </div>
      ) : (
        <div className="h-full w-full">
          {selectedCourseObj ? detailPane : listPane}
        </div>
      )}
    </div>
  );
};
