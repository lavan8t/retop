import React, { Suspense, lazy } from 'react';
import { ErrorBoundary } from '../common/ErrorBoundary';
import { HomeView } from '../../pages/home';
import { MtrlLoadingIndicator } from '../mtrl';
import { useAppStore } from '../../store/appStore';
import { useDataStore } from '../../store/dataStore';

const TimetableContentView = lazy(() =>
  import('../../pages/timetable').then((m) => ({
    default: m.TimetableContentView,
  })),
);
const CurriculumPage = lazy(() =>
  import('../../pages/curriculum').then((m) => ({ default: m.CurriculumPage })),
);
const MarksPage = lazy(() =>
  import('../../pages/marks').then((m) => ({ default: m.MarksPage })),
);
const GradesPage = lazy(() =>
  import('../../pages/grades').then((m) => ({ default: m.GradesPage })),
);
const ProfilePage = lazy(() =>
  import('../../pages/profile').then((m) => ({ default: m.ProfilePage })),
);
const SettingsPage = lazy(() =>
  import('../../pages/settings').then((m) => ({ default: m.SettingsPage })),
);
const CoursePage = lazy(() =>
  import('../../pages/course-page').then((m) => ({ default: m.CoursePage })),
);
const CalendarPage = lazy(() =>
  import('../../pages/calendar').then((m) => ({ default: m.CalendarPage })),
);
const AttendancePage = lazy(() =>
  import('../../pages/attendance').then((m) => ({ default: m.AttendancePage })),
);
const DigitalAssignments = lazy(
  () => import('../../pages/digital-assignments'),
);
const ExamSchedulePage = lazy(() =>
  import('../../pages/exam-schedule').then((m) => ({
    default: m.ExamSchedulePage,
  })),
);
const LateHourPage = lazy(() =>
  import('../../pages/late-hour').then((m) => ({ default: m.LateHourPage })),
);
const BiometricPage = lazy(() =>
  import('../../pages/biometric').then((m) => ({ default: m.BiometricPage })),
);
const LeaveRequestPage = lazy(() =>
  import('../../pages/leave-request').then((m) => ({
    default: m.LeaveRequestPage,
  })),
);
const ReceiptsPage = lazy(() =>
  import('../../pages/receipts').then((m) => ({ default: m.ReceiptsPage })),
);
const FacultyPage = lazy(() =>
  import('../../pages/faculty').then((m) => ({ default: m.FacultyPage })),
);
const EventsPage = lazy(() =>
  import('../../pages/events').then((m) => ({ default: m.EventsPage })),
);

const RouteFallback = () => (
  <div className="flex h-full w-full items-center justify-center">
    <MtrlLoadingIndicator size={36} ariaLabel="Loading view" />
  </div>
);

export const ContentRouter = ({
  currentView,
  networkRef,
  settings,
  updateSetting,
  menu,
  handleLinkClick,
  events,
  pinnedLinks,
  handleTogglePin,
  spotlightCategories,
  onSync,
}: any) => {
  const appState = useAppStore();
  const dataState = useDataStore();

  if (!networkRef.current) return null;

  const renderContent = () => {
    switch (currentView) {
      case 'dashboard':
        return (
          <HomeView
            settings={settings}
            stats={dataState.stats}
            attendance={dataState.attendance}
            assignments={dataState.assignments}
            events={events}
            upcoming={dataState.upcoming}
            dayName={'Today'}
            menuCategories={menu}
            onNavigate={handleLinkClick}
            ttCourses={dataState.ttCourses}
            use24HourTime={settings.timeFormat ?? '12h'}
            calSemesters={
              dataState.calSemesters?.length
                ? dataState.calSemesters
                : dataState.ttSemesters
            }
            calSelectedSem={dataState.calSelectedSem || dataState.ttSelectedSem}
            pinnedLinks={pinnedLinks}
            handleTogglePin={handleTogglePin}
            spotlightCategories={spotlightCategories}
            network={networkRef.current}
            onSync={onSync}
          />
        );
      case 'timetable':
        return (
          <TimetableContentView
            courses={dataState.ttCourses}
            loading={dataState.ttLoading}
            viewMode={appState.ttViewMode}
            setViewMode={appState.setTtViewMode}
            attendance={dataState.attendance}
            use24HourTime={settings.timeFormat ?? '12h'}
          />
        );
      case 'curriculum':
        return (
          <CurriculumPage onBack={() => {}} network={networkRef.current} />
        );
      case 'marks':
        return (
          <MarksPage
            network={networkRef.current}
            semesters={appState.marksSemesters}
            setSemesters={appState.setMarksSemesters}
            selectedSem={appState.marksSelectedSem}
            setSelectedSem={appState.setMarksSelectedSem}
            searchQuery={appState.marksSearchQuery}
            onNavigate={handleLinkClick}
          />
        );
      case 'grades':
        return (
          <GradesPage
            network={networkRef.current}
            semesters={appState.gradesSemesters}
            setSemesters={appState.setGradesSemesters}
            selectedSem={appState.gradesSelectedSem}
            setSelectedSem={appState.setGradesSelectedSem}
          />
        );
      case 'profile':
        return <ProfilePage network={networkRef.current} />;
      case 'settings':
        return (
          <SettingsPage
            settings={settings}
            updateSetting={updateSetting}
            network={networkRef.current}
          />
        );

      case 'coursePage':
        return (
          <CoursePage
            network={networkRef.current}
            menu={menu}
            cpOptions={appState.cpOptions}
            setCpOptions={appState.setCpOptions}
            cpSemesters={dataState.cpSemesters}
            setCpSemesters={dataState.setCpSemesters}
            selectedSem={dataState.cpSelectedSem}
            setSelectedSem={dataState.setCpSelectedSem}
            selectedOptionId={appState.cpSelectedCourseId}
            setSelectedOptionId={appState.setCpSelectedCourseId}
            searchTerm={appState.cpSearchTerm}
          />
        );

      case 'calendar':
        return <CalendarPage network={networkRef.current!} />;

      case 'attendance':
        return <AttendancePage network={networkRef.current!} />;

      case 'digitalAssignments':
        return <DigitalAssignments network={networkRef.current} />;

      case 'examSchedule':
        return <ExamSchedulePage network={networkRef.current} />;

      case 'lateHour':
        return <LateHourPage network={networkRef.current} />;

      case 'biometric':
        return <BiometricPage network={networkRef.current} />;

      case 'leaveRequest':
        return <LeaveRequestPage network={networkRef.current} />;

      case 'receipts':
        return <ReceiptsPage network={networkRef.current} />;

      case 'faculty':
        return <FacultyPage network={networkRef.current} />;

      case 'events':
        return <EventsPage network={networkRef.current} />;

      case 'content':
        return (
          <div className="flex flex-col items-center justify-center h-full text-(--text-muted) pointer-events-auto">
            <span className="text-sm font-bold font-expanded tracking-wider animate-pulse text-(--text-muted)">
              LAUNCHING LEGACY SYSTEM...
            </span>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    // "fullscreen" so a crashed view hands VTOP back instead of leaving a dead
    // card on screen. On the standalone PWA the boundary still shows its own
    // error UI, because there is no VTOP to hand back to.
    <ErrorBoundary
      variant="fullscreen"
      name={currentView || 'View'}
      resetKey={currentView}
    >
      <Suspense fallback={<RouteFallback />}>{renderContent()}</Suspense>
    </ErrorBoundary>
  );
};
