import React, { useEffect, useState, useId, useRef } from 'react';
import {
  Search,
  Language,
  Download,
  MenuBook,
  Layers,
  Description,
  Close,
  SwapVert,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { VTOPNetwork } from '../utils/network';
import { parseCoursePage } from '../parsers/course-page';
import {
  CoursePageData,
  CoursePageOption,
  Semester,
  MenuCategory,
  CourseMaterial,
} from '../types/vtop';
import { useCoursePageData } from '../hooks/useCoursePage';
import { useCourseCurriculum } from '../hooks/useCourseCurriculum';
import { isSameSemester } from '../utils/semesterIdentity';
import { parseStudentMarks } from '../parsers/marks';
import { parseGrades } from '../parsers/grades';
import {
  getGridPositions,
  getCorrectDayName,
  CAMPUS_SLOT_TIMINGS,
} from '../utils/timetable-slots';
import { M3eIconAction } from '../components/attendance/M3eIconAction';
import {
  M3eBadge,
  M3eButton,
  M3eButtonGroup,
  M3eCard,
  M3eCheckbox,
  M3eChip,
  M3eFormField,
  M3eIconButton,
  M3eList,
  M3eListItem,
  M3eOption,
  M3eSelect,
  M3eTooltip,
} from '../components/attendance/m3eTags';

const CARD_STYLE = {
  '--m3e-card-padding': '0px',
  '--m3e-card-shape': '20px',
  '--m3e-filled-card-container-color': 'var(--md-sys-color-surface-container)',
} as React.CSSProperties;

const LIST_STYLE = {
  '--m3e-list-item-padding-block': '0.5rem',
  '--m3e-list-item-padding-inline': '0.75rem',
  '--m3e-list-item-between-space': '0.25rem',
  '--m3e-list-item-label-text-color': 'var(--md-sys-color-on-surface)',
  '--m3e-list-item-supporting-text-color':
    'var(--md-sys-color-on-surface-variant)',
  '--m3e-list-item-trailing-color': 'var(--md-sys-color-primary)',
} as React.CSSProperties;

const CHIP_STYLE = {
  '--m3e-chip-container-height': '24px',
  '--m3e-chip-container-shape': '9999px',
  '--m3e-chip-label-text-font-size': '11px',
  '--m3e-chip-label-text-font-weight': '700',
} as React.CSSProperties;

const ACCENT_CHIP_STYLE = {
  ...CHIP_STYLE,
  '--m3e-elevated-chip-container-color': 'var(--md-sys-color-primary)',
  '--m3e-chip-label-text-color': 'var(--md-sys-color-on-primary)',
} as React.CSSProperties;

const BADGE_STYLE = {
  '--m3e-badge-container-color': 'var(--md-sys-color-primary)',
  '--m3e-badge-color': 'var(--md-sys-color-on-primary)',
  '--m3e-badge-large-font-weight': '700',
} as React.CSSProperties;

const FIELD_STYLE = {
  '--m3e-outlined-form-field-container-shape': '9999px',
  '--m3e-form-field-container-color': 'var(--md-sys-color-surface-container)',
  '--m3e-form-field-outline-color': 'var(--md-sys-color-outline)',
  '--m3e-form-field-color': 'var(--md-sys-color-on-surface)',
  '--m3e-form-field-width': '100%',
} as React.CSSProperties;

const StatCard = ({
  label,
  value,
  title,
  className = '',
}: {
  label: string;
  value: React.ReactNode;
  title?: string;
  className?: string;
}) => (
  <M3eCard variant="filled" style={CARD_STYLE} className="w-full text-left">
    <div slot="content" className="flex flex-col gap-1 p-3">
      <span className="text-xs font-bold uppercase tracking-widest text-(--md-sys-color-on-surface-variant)">
        {label}
      </span>
      <span
        className={`text-sm md:text-base font-bold truncate text-(--md-sys-color-on-surface) ${className}`}
        title={title}
      >
        {value}
      </span>
    </div>
  </M3eCard>
);

interface UpcomingClassDetail {
  date: Date;
  slots: { start: string; end: string }[];
}

interface CoursePageProps {
  network: VTOPNetwork;
  menu: MenuCategory[];
  cpOptions: CoursePageOption[];
  setCpOptions: (opts: CoursePageOption[]) => void;
  cpSemesters: Semester[];
  setCpSemesters: (sems: Semester[]) => void;
  selectedSem: string;
  setSelectedSem: (sem: string) => void;
  selectedOptionId: string;
  setSelectedOptionId: (id: string) => void;
  searchTerm: string;
}

export const CoursePage = ({
  network,
  cpOptions,
  setCpOptions,
  selectedSem,
  selectedOptionId,
  setSelectedOptionId,
  searchTerm,
}: CoursePageProps) => {
  const [materialSort, setMaterialSort] = useState<'date' | 'module'>('date');
  const [localSearchTerm, setLocalSearchTerm] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [moduleWise, setModuleWise] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');
  const uid = useId();
  const searchInputId = `${uid}-search`;
  const clearSearchId = `${uid}-clear-search`;

  const courseSelectRef = useRef<any>(null);
  const setSelectedOptionIdRef = useRef(setSelectedOptionId);
  setSelectedOptionIdRef.current = setSelectedOptionId;

  // M3E upgrades tags in the main world while React runs in the isolated world,
  // so a native change event can bypass React's synthetic onChange entirely.
  useEffect(() => {
    const host = courseSelectRef.current;
    if (!host) return;
    const handleNativeChange = (e: Event) => {
      const raw = (e.target as any)?.value ?? (host as any).value;
      const next = String(Array.isArray(raw) ? raw[0] : raw);
      if (next) setSelectedOptionIdRef.current(next);
    };
    host.addEventListener('change', handleNativeChange, true);
    return () => host.removeEventListener('change', handleNativeChange, true);
  }, [selectedOptionId]);

  const activeSearchTerm = localSearchTerm || searchTerm;

  const {
    loading,
    data,
    courseMarks,
    courseGrade,
    upcomingClasses,
    currentOption,
    materialGroups,
    filteredMaterials,
    downloadableSelections,
    courseTimetable,
    courseAttendance,
    courseAssignments,
    handleDownload,
    downloadMaterials,
  } = useCoursePageData(
    network,
    cpOptions,
    setCpOptions,
    selectedSem,
    selectedOptionId,
    setSelectedOptionId,
    activeSearchTerm,
    materialSort,
  );

  const { courses: curriculumCourses } = useCourseCurriculum(
    network,
    currentOption?.code || '',
  );

  const runDownloads = async (
    selections: { material: CourseMaterial; faculty: string }[],
  ) => {
    setDownloadStatus('Downloading...');
    const result = await downloadMaterials(selections, moduleWise);
    setDownloadStatus(
      `${result.downloaded} downloaded${result.skipped ? `, ${result.skipped} skipped` : ''}`,
    );
  };

  return (
    <div className="absolute inset-0 w-full h-full transition-colors bg-transparent text-(--md-sys-color-on-surface)">
      <div className="h-full flex flex-col min-h-0">
        {!selectedOptionId ? (
          <div className="h-full flex flex-col items-center justify-center">
            <span className="font-bold uppercase text-xs text-(--md-sys-color-on-surface-variant)">
              No courses found for this semester
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-10 gap-8 flex-1 min-h-0 overflow-hidden pl-4 md:pl-8 lg:pl-12 pr-4 md:pr-8 lg:pr-12">
            {/* === STATIC LEFT PANEL === */}
            <div className="lg:col-span-4 xl:col-span-4 h-full flex flex-col overflow-y-auto custom-scrollbar pb-24 pr-4">
              {/* Aggregated Info */}
              {currentOption && (
                <div className="flex flex-col gap-6 mb-16">
                  <div className="flex flex-col gap-2">
                    <h2 className="text-3xl md:text-4xl font-black font-expanded leading-none text-(--md-sys-color-on-surface) wrap-break-word">
                      {currentOption.title}
                    </h2>
                    <M3eFormField style={FIELD_STYLE} className="max-w-md">
                      <label slot="label" htmlFor="course-selector">
                        Choose course
                      </label>
                      <M3eSelect
                        ref={courseSelectRef}
                        id="course-selector"
                        aria-label="Courses"
                        style={
                          {
                            '--m3e-select-container-shape': '9999px',
                          } as React.CSSProperties
                        }
                        value={selectedOptionId}
                        onChange={(e: any) =>
                          setSelectedOptionId(String(e.target.value))
                        }
                      >
                        {cpOptions
                          .filter((o) =>
                            isSameSemester(o.semester, selectedSem),
                          )
                          .map((opt) => (
                            <M3eOption
                              key={opt.classId}
                              value={String(opt.classId)}
                            >
                              {opt.code}, {opt.title}
                            </M3eOption>
                          ))}
                      </M3eSelect>
                    </M3eFormField>

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <M3eChip variant="elevated" style={ACCENT_CHIP_STYLE}>
                        {currentOption.code}
                      </M3eChip>
                      <M3eChip variant="elevated" style={CHIP_STYLE}>
                        {currentOption.type}
                      </M3eChip>
                      <M3eChip variant="elevated" style={CHIP_STYLE}>
                        {currentOption.credits} Credits
                      </M3eChip>
                      <M3eChip variant="elevated" style={CHIP_STYLE}>
                        Class {currentOption.classId}
                      </M3eChip>
                    </div>
                  </div>

                  {(courseTimetable ||
                    courseAttendance ||
                    courseAssignments.length > 0 ||
                    courseMarks ||
                    courseGrade) && (
                    <div className="grid grid-cols-2 gap-4 mt-2">
                      {courseTimetable && (
                        <>
                          <StatCard
                            label="Faculty"
                            title={courseTimetable.faculty}
                            value={courseTimetable.faculty}
                          />
                          <StatCard
                            label="Schedule"
                            title={`${courseTimetable.slot} • ${courseTimetable.venue}`}
                            value={`${courseTimetable.slot} • ${courseTimetable.venue}`}
                          />
                        </>
                      )}
                      {courseAttendance && (
                        <StatCard
                          label="Attendance"
                          className={
                            parseFloat(courseAttendance.attendance) < 75
                              ? 'text-(--md-sys-color-error)'
                              : ''
                          }
                          value={
                            <>
                              {courseAttendance.attendance}%{' '}
                              <span className="font-bold opacity-50">
                                ({courseAttendance.attended}/
                                {courseAttendance.total})
                              </span>
                            </>
                          }
                        />
                      )}
                      {courseAssignments.length > 0 && (
                        <StatCard
                          label="Assignments"
                          value={
                            <>
                              {
                                courseAssignments.filter(
                                  (a) =>
                                    (a.status || '').toLowerCase() !==
                                    'submitted',
                                ).length
                              }{' '}
                              <span className="font-bold opacity-50">
                                Pending
                              </span>
                            </>
                          }
                        />
                      )}

                      {courseGrade && (
                        <StatCard
                          label="Final Grade"
                          value={courseGrade.grade}
                        />
                      )}
                    </div>
                  )}

                  {courseMarks &&
                    courseMarks.assessments &&
                    courseMarks.assessments.length > 0 && (
                      <M3eCard
                        variant="filled"
                        style={CARD_STYLE}
                        className="w-full mt-2 text-left"
                      >
                        <div slot="header" className="px-4 pt-3">
                          <span className="text-xs font-bold uppercase tracking-widest text-(--md-sys-color-on-surface-variant)">
                            Assessments
                          </span>
                        </div>
                        <div slot="content" className="px-2 pb-3 pt-1">
                          <M3eList variant="segmented" style={LIST_STYLE}>
                            {courseMarks.assessments.map(
                              (a: any, idx: number) => (
                                <M3eListItem key={idx}>
                                  <span className="text-sm font-bold text-(--md-sys-color-on-surface)">
                                    {a.title}
                                  </span>
                                  <span
                                    slot="trailing"
                                    className="shrink-0 text-right"
                                  >
                                    <span className="text-sm font-black text-(--md-sys-color-primary)">
                                      {a.scoredMark}{' '}
                                      <span className="opacity-60 text-(--md-sys-color-on-surface-variant)">
                                        / {a.maxMark}
                                      </span>
                                    </span>
                                    {a.weightage &&
                                      a.weightage !== '-' &&
                                      a.weightage !== '0' && (
                                        <span className="block text-[10px] font-bold uppercase text-(--md-sys-color-on-surface-variant)">
                                          {a.scoredPercentage} / {a.weightage}{' '}
                                          WGT
                                        </span>
                                      )}
                                  </span>
                                </M3eListItem>
                              ),
                            )}
                          </M3eList>
                        </div>
                      </M3eCard>
                    )}

                  {upcomingClasses !== null && upcomingClasses.length > 0 && (
                    <M3eCard
                      variant="filled"
                      style={CARD_STYLE}
                      className="w-full mt-2 text-left"
                    >
                      <div
                        slot="header"
                        className="flex items-center justify-between gap-3 px-4 pt-3"
                      >
                        <span className="text-xs font-bold uppercase tracking-widest text-(--md-sys-color-on-surface-variant)">
                          Upcoming Classes
                        </span>
                        <M3eBadge size="large" style={BADGE_STYLE}>
                          {upcomingClasses.reduce(
                            (acc, curr) => acc + curr.slots.length,
                            0,
                          )}{' '}
                          Total Slots Left
                        </M3eBadge>
                      </div>
                      <div slot="content" className="px-2 pb-3 pt-1">
                        <M3eList
                          variant="segmented"
                          style={LIST_STYLE}
                          className="max-h-48 overflow-y-auto custom-scrollbar"
                        >
                          {upcomingClasses.slice(0, 15).map((uc, i) => (
                            <M3eListItem key={i}>
                              <span className="text-sm font-bold text-(--md-sys-color-on-surface)">
                                {uc.date.toLocaleDateString('en-US', {
                                  weekday: 'short',
                                  month: 'short',
                                  day: 'numeric',
                                })}
                              </span>
                              <span
                                slot="trailing"
                                className="flex shrink-0 flex-col items-end gap-1"
                              >
                                {uc.slots.map((s, idx) => (
                                  <span
                                    key={idx}
                                    className="text-xs font-bold text-(--md-sys-color-primary)"
                                  >
                                    {s.start} - {s.end}
                                  </span>
                                ))}
                              </span>
                            </M3eListItem>
                          ))}
                        </M3eList>
                        {upcomingClasses.length > 15 && (
                          <span className="block p-2 text-center text-xs font-bold uppercase text-(--md-sys-color-on-surface-variant)">
                            + {upcomingClasses.length - 15} more classes
                          </span>
                        )}
                      </div>
                    </M3eCard>
                  )}
                </div>
              )}

              {/* Curriculum entry for this course, with its syllabus PDF */}
              {curriculumCourses.length > 0 && (
                <div className="flex flex-col mb-16">
                  <h3 className="font-black font-expanded mb-6 uppercase tracking-widest text-sm text-left text-(--md-sys-color-on-surface-variant)">
                    Curriculum
                  </h3>
                  <M3eList variant="segmented" style={LIST_STYLE}>
                    {curriculumCourses.map((course, i) => (
                      <M3eListItem key={`${course.code}-${i}`}>
                        <span className="flex min-w-0 flex-col">
                          <span className="text-xs font-black uppercase text-(--md-sys-color-primary)">
                            {course.code}
                          </span>
                          <span className="text-sm font-bold wrap-break-word text-(--md-sys-color-on-surface)">
                            {course.title}
                          </span>
                          <span className="text-[10px] font-bold uppercase text-(--md-sys-color-on-surface-variant)">
                            {course.type} · {course.credits} credits
                          </span>
                        </span>
                        <span slot="trailing" className="shrink-0">
                          <M3eIconAction
                            icon={<Download className="w-5 h-5" />}
                            label={`Download syllabus for ${course.code}`}
                            onClick={() =>
                              network.downloadSyllabus(course.code)
                            }
                          />
                        </span>
                      </M3eListItem>
                    ))}
                  </M3eList>
                </div>
              )}

              {/* Outcomes */}
              {data?.outcomes && data.outcomes.length > 0 && (
                <div className="flex flex-col mb-16">
                  <h3 className="font-black font-expanded mb-6 uppercase tracking-widest text-sm text-left text-(--md-sys-color-on-surface-variant)">
                    Course Outcomes
                  </h3>
                  <M3eList style={LIST_STYLE}>
                    {data.outcomes.map((oc, i) => (
                      <M3eListItem key={i}>
                        <span className="font-black text-xl select-none font-expanded text-(--md-sys-color-primary)">
                          #{oc.number || i + 1}
                        </span>
                        <span className="text-sm md:text-base font-medium leading-relaxed text-(--md-sys-color-on-surface)">
                          {oc.description}
                        </span>
                      </M3eListItem>
                    ))}
                  </M3eList>
                </div>
              )}

              {/* Syllabus */}
              {data?.syllabus && data.syllabus.length > 0 && (
                <div className="flex flex-col mb-16">
                  <h3 className="font-black font-expanded mb-6 uppercase tracking-widest text-sm text-left text-(--md-sys-color-on-surface-variant)">
                    Modules / Syllabus
                  </h3>
                  <div className="flex flex-col gap-8">
                    {data.syllabus.map((mod, i) => {
                      const rawTopics = mod.topics || '';
                      const renderTopics = rawTopics
                        .split(/\n+|(?=\d+\s*[-–])/)
                        .map((l) => l.replace(/^\d+\s*[-–]\s*/, '').trim())
                        .filter(Boolean);

                      return (
                        <div key={i} className="flex flex-col gap-5">
                          <div className="flex items-center gap-4">
                            <span className="font-black text-4xl text-(--md-sys-color-primary)">
                              {mod.number.replace(/\D/g, '') || i + 1}
                            </span>
                            <h4 className="font-bold text-base md:text-lg uppercase text-(--md-sys-color-on-surface)">
                              {mod.title}
                            </h4>
                            {mod.blooms && (
                              <M3eChip variant="outlined" style={CHIP_STYLE}>
                                {mod.blooms}
                              </M3eChip>
                            )}
                          </div>
                          <M3eList variant="segmented" style={LIST_STYLE}>
                            {renderTopics.map((topic, j) => (
                              <M3eListItem key={j}>
                                <span className="text-sm md:text-base font-medium leading-relaxed text-(--md-sys-color-on-surface)">
                                  {topic}
                                </span>
                              </M3eListItem>
                            ))}
                          </M3eList>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Books */}
              {data?.books && data.books.length > 0 && (
                <div className="flex flex-col mb-16">
                  <h3 className="font-black font-expanded mb-6 uppercase tracking-widest text-sm text-left text-(--md-sys-color-on-surface-variant)">
                    Suggested Books
                  </h3>
                  <M3eList style={LIST_STYLE}>
                    {data.books.map((book, i) => (
                      <M3eListItem key={i}>
                        <MenuBook
                          slot="leading"
                          className="w-5 h-5 shrink-0 text-(--md-sys-color-primary)"
                        />
                        <span className="font-bold text-sm md:text-base leading-relaxed text-(--md-sys-color-on-surface)">
                          {book}
                        </span>
                      </M3eListItem>
                    ))}
                  </M3eList>
                </div>
              )}
            </div>

            {/* === SCROLLABLE RIGHT PANEL === */}
            <div className="lg:col-span-6 xl:col-span-6 h-full flex flex-col overflow-y-auto custom-scrollbar pb-24 pr-2 space-y-6">
              {/* Material 3 Search Bar & Sort Button at top of Right Panel */}
              <div className="sticky -top-1 z-20 pt-4 pb-3 bg-(--md-sys-color-surface) flex items-center gap-3">
                <M3eFormField style={FIELD_STYLE} className="min-w-0 flex-1">
                  <Search
                    slot="prefix"
                    aria-hidden="true"
                    className="w-5 h-5 text-(--md-sys-color-on-surface-variant)"
                  />
                  <label slot="label" htmlFor={searchInputId}>
                    Search course materials
                  </label>
                  <input
                    id={searchInputId}
                    type="text"
                    value={localSearchTerm}
                    onChange={(e) => setLocalSearchTerm(e.target.value)}
                    placeholder="Search materials, topics, modules..."
                    className="font-mono text-sm"
                  />
                  {localSearchTerm && (
                    <M3eIconButton
                      id={clearSearchId}
                      slot="suffix"
                      variant="standard"
                      aria-label="Clear search"
                      onClick={() => setLocalSearchTerm('')}
                    >
                      <Close className="w-4 h-4" />
                    </M3eIconButton>
                  )}
                </M3eFormField>
                {localSearchTerm && (
                  <M3eTooltip for={clearSearchId}>Clear search</M3eTooltip>
                )}
                <M3eButton
                  variant="outlined"
                  size="small"
                  className="shrink-0"
                  onClick={() =>
                    setMaterialSort((s) => (s === 'date' ? 'module' : 'date'))
                  }
                >
                  <SwapVert
                    slot="icon"
                    aria-hidden="true"
                    className="w-4 h-4"
                  />
                  {materialSort === 'date' ? 'Date' : 'Module'}
                </M3eButton>
              </div>

              <div className="flex items-center gap-2 flex-wrap text-xs font-mono font-bold uppercase text-(--md-sys-color-on-surface-variant)">
                <M3eButtonGroup size="small" aria-label="Material downloads">
                  <M3eButton
                    variant="outlined"
                    onClick={() =>
                      setSelectedIds(
                        new Set(
                          downloadableSelections.map((s) => s.material.id),
                        ),
                      )
                    }
                  >
                    Select all
                  </M3eButton>
                  <M3eButton
                    variant="filled"
                    onClick={() => runDownloads(downloadableSelections)}
                  >
                    Download all
                  </M3eButton>
                  <M3eButton
                    variant="outlined"
                    disabled={selectedIds.size === 0}
                    onClick={() =>
                      runDownloads(
                        downloadableSelections.filter((s) =>
                          selectedIds.has(s.material.id),
                        ),
                      )
                    }
                  >
                    Download selected ({selectedIds.size})
                  </M3eButton>
                </M3eButtonGroup>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <M3eCheckbox
                    checked={moduleWise}
                    onChange={(e: any) => setModuleWise(e.target.checked)}
                  />
                  Module-wise
                </label>
                {downloadStatus && <span>{downloadStatus}</span>}
              </div>

              {loading && !data ? (
                <div className="flex-1 flex flex-col items-center justify-center py-24 group">
                  <Layers className="w-16 h-16 text-(--md-sys-color-primary) animate-bounce mb-4" />
                  <span className="text-lg text-(--md-sys-color-on-surface-variant) font-bold font-expanded uppercase transition-all duration-fast group-hover:font-squish animate-pulse">
                    Fetching Course Materials...
                  </span>
                </div>
              ) : (
                /* Stagger Animated Materials List */
                <div
                  key={localSearchTerm + materialSort + currentOption?.classId}
                  className="flex flex-col gap-10"
                >
                  {materialGroups.map((group) => (
                    <div key={group.key} className="flex flex-col">
                      <div className="mb-4 flex flex-col gap-2 border-b border-(--md-sys-color-outline-variant) pb-4">
                        <div className="flex justify-between items-start gap-4 flex-wrap">
                          <div className="flex items-center gap-3">
                            <h3 className="text-xl md:text-2xl font-black font-expanded uppercase text-(--md-sys-color-on-surface)">
                              {group.faculty.name}
                            </h3>
                            {group.isAssigned && (
                              <M3eBadge size="large" style={BADGE_STYLE}>
                                Assigned Faculty
                              </M3eBadge>
                            )}
                          </div>
                        </div>
                        {group.faculty.subs.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-2">
                            {group.faculty.subs.map((s, idx) => (
                              <M3eChip
                                key={idx}
                                variant="outlined"
                                style={CHIP_STYLE}
                              >
                                {s}
                              </M3eChip>
                            ))}
                          </div>
                        )}
                      </div>

                      <M3eList variant="segmented" style={LIST_STYLE}>
                        {group.materials.map(({ material: mat, isWebLink }) => {
                          const Icon = isWebLink ? Language : Description;

                          return (
                            <M3eListItem
                              key={mat.id}
                              onClick={() => {
                                const courseName =
                                  [currentOption?.code, currentOption?.title]
                                    .filter(Boolean)
                                    .join(' - ') || 'Course';
                                handleDownload(
                                  mat,
                                  group.faculty.name,
                                  courseName,
                                  moduleWise,
                                );
                              }}
                            >
                              <span
                                slot="leading"
                                className="flex items-center gap-3"
                              >
                                <M3eCheckbox
                                  checked={selectedIds.has(mat.id)}
                                  onClick={(e: any) => e.stopPropagation()}
                                  onChange={() =>
                                    setSelectedIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(mat.id)) next.delete(mat.id);
                                      else next.add(mat.id);
                                      return next;
                                    })
                                  }
                                  aria-label={`Select ${mat.title}`}
                                />
                                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-(--md-sys-color-surface-container) text-(--md-sys-color-primary)">
                                  <Icon className="w-5 h-5" />
                                </span>
                              </span>
                              <span className="flex min-w-0 flex-1 flex-col">
                                <span className="flex items-center gap-2">
                                  {mat.module !== undefined &&
                                    mat.module !== '' && (
                                      <M3eChip
                                        variant="outlined"
                                        style={CHIP_STYLE}
                                      >
                                        MOD {mat.module}
                                      </M3eChip>
                                    )}
                                  <span className="truncate text-sm font-bold md:text-base text-(--md-sys-color-on-surface)">
                                    {mat.title}
                                  </span>
                                </span>
                                <span className="mt-0.5 text-[10px] font-mono font-bold uppercase text-(--md-sys-color-on-surface-variant)">
                                  {mat.uploadDate} • {mat.category}
                                </span>
                              </span>
                            </M3eListItem>
                          );
                        })}
                      </M3eList>
                    </div>
                  ))}
                  {filteredMaterials.length === 0 && data && (
                    <div className="py-12 flex justify-center text-(--md-sys-color-on-surface-variant)">
                      <span className="font-bold uppercase text-xs">
                        No matching files
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
