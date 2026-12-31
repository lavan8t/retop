import React, { useEffect, useMemo, useState } from 'react';
import { VTOPNetwork } from '../utils/network';
import {
  CourseMaterial,
  CoursePageOption,
  MenuCategory,
  Semester,
  SyllabusModule,
} from '../types/vtop';
import { useCoursePageData } from '../hooks/useCoursePage';
import { useCourseCurriculum } from '../hooks/useCourseCurriculum';
import { isSameSemester } from '../utils/semesterIdentity';
import { isDownloadableMaterial } from '../utils/courseDownloads';
import { M3eIconAction } from '../components/attendance/M3eIconAction';
import { Badge, CourseTypeBadge } from '../components/ui/Badge';
import {
  MtrlButton,
  MtrlButtonGroup,
  MtrlCheckbox,
  MtrlIcon,
  MtrlIconButton,
  MtrlSelect,
} from '../components/mtrl';

type CourseTab = 'materials' | 'books';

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
  <div className="mtrl-card mtrl-card--filled rounded-[18px] w-full text-left">
    <div className="flex flex-col gap-0.5 px-3.5 py-2.5">
      <span className="text-[11px] font-semibold text-(--mtrl-sys-color-on-surface-variant)">
        {label}
      </span>
      <span
        className={`text-sm md:text-[15px] font-bold truncate text-(--mtrl-sys-color-on-surface) ${className}`}
        title={title}
      >
        {value}
      </span>
    </div>
  </div>
);

function extractCleanTopics(rawTopics?: string): string[] {
  if (!rawTopics || !rawTopics.trim()) return [];
  const rawLines = rawTopics.includes('\n')
    ? rawTopics.split(/\n+/)
    : rawTopics.split(/(?=\b\d+\s*[-–.)]\s*)/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawLines) {
    let cleaned = raw.trim();
    let changed = true;
    while (changed) {
      const next = cleaned
        .replace(/^\s*\d+\s*[-–.:)]\s*/, '')
        .replace(/^\s*[-\u2022*]\s*/, '')
        .trim();
      changed = next !== cleaned;
      cleaned = next;
    }
    const key = cleaned.toLowerCase();
    if (cleaned && !seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function buildModuleTitleMap(
  syllabus: SyllabusModule[] = [],
): Map<number, string> {
  const map = new Map<number, string>();
  syllabus.forEach((mod, idx) => {
    const numMatch = (mod.number || '').match(/\d+/);
    const num = numMatch ? Number.parseInt(numMatch[0], 10) : idx + 1;
    const cleaned = (mod.title || '')
      .trim()
      .replace(/^module\s*\d*\s*[:\-.]?\s*/i, '')
      .trim();
    if (num > 0 && cleaned && !map.has(num)) {
      map.set(num, cleaned);
    }
  });
  return map;
}

function topicStorageKey(courseKey: string): string {
  return `retop_cp_done_${courseKey}`;
}

function loadCompletedTopics(courseKey: string): Set<string> {
  if (!courseKey) return new Set();
  try {
    const raw = localStorage.getItem(topicStorageKey(courseKey));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function saveCompletedTopics(courseKey: string, ids: Set<string>) {
  if (!courseKey) return;
  try {
    localStorage.setItem(topicStorageKey(courseKey), JSON.stringify([...ids]));
  } catch {}
}

function makeTopicId(courseKey: string, modNum: number, topic: string): string {
  let hash = 0;
  for (let i = 0; i < topic.length; i++) {
    hash = (hash * 31 + topic.charCodeAt(i)) | 0;
  }
  return `${courseKey}_m${modNum}_${hash}`;
}

function shouldShowCategoryPill(category?: string): boolean {
  const c = (category || '').trim().toLowerCase();
  return Boolean(c) && c !== 'document' && c !== 'web link';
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
  const [materialSort, setMaterialSort] = useState<'date' | 'module'>('module');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [moduleWise, setModuleWise] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');
  const [activeTab, setActiveTab] = useState<CourseTab>('materials');
  const [expandedFacultyKeys, setExpandedFacultyKeys] = useState<Set<string>>(
    () => new Set(),
  );
  const activeSearchTerm = searchTerm;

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

  const courseKey = currentOption?.code || currentOption?.classId || '';
  const [completedTopics, setCompletedTopics] = useState<Set<string>>(() =>
    loadCompletedTopics(courseKey),
  );

  useEffect(() => {
    setCompletedTopics(loadCompletedTopics(courseKey));
    setSelectedIds(new Set());
    setDownloadStatus('');
    setActiveTab('materials');
  }, [courseKey, selectedOptionId]);

  // Expand the assigned faculty (or first group if none match) when groups load.
  useEffect(() => {
    if (materialGroups.length === 0) return;
    const assigned = materialGroups
      .filter((g) => g.isAssigned)
      .map((g) => g.key);
    setExpandedFacultyKeys(
      new Set(assigned.length > 0 ? assigned : [materialGroups[0].key]),
    );
  }, [currentOption?.classId, materialGroups.length]);

  const moduleTitles = useMemo(
    () => buildModuleTitleMap(data?.syllabus),
    [data?.syllabus],
  );

  const syllabusModules = useMemo(
    () =>
      (data?.syllabus || []).map((mod, idx) => {
        const numMatch = (mod.number || '').match(/\d+/);
        const modNum = numMatch ? Number.parseInt(numMatch[0], 10) : idx + 1;
        const topics = extractCleanTopics(mod.topics).map((text) => ({
          id: makeTopicId(courseKey, modNum, text),
          text,
        }));
        return { ...mod, modNum, topics };
      }),
    [data?.syllabus, courseKey],
  );

  const allTopicIds = useMemo(
    () => syllabusModules.flatMap((m) => m.topics.map((t) => t.id)),
    [syllabusModules],
  );
  const completedCount = useMemo(
    () => allTopicIds.filter((id) => completedTopics.has(id)).length,
    [allTopicIds, completedTopics],
  );
  const allTopicsDone =
    allTopicIds.length > 0 && completedCount === allTopicIds.length;

  const hasBooksTab = (data?.books?.length || 0) > 0;

  const tabOptions = useMemo(() => {
    const opts: { value: CourseTab; label: string; text: string }[] = [
      { value: 'materials', label: 'Materials', text: 'Materials' },
    ];
    if (hasBooksTab) {
      opts.push({ value: 'books', label: 'Books', text: 'Books' });
    }
    return opts;
  }, [hasBooksTab]);

  useEffect(() => {
    if (!tabOptions.some((t) => t.value === activeTab)) {
      setActiveTab('materials');
    }
  }, [tabOptions, activeTab]);

  const toggleTopic = (topicId: string, nextChecked: boolean) => {
    setCompletedTopics((prev) => {
      const next = new Set(prev);
      if (nextChecked) next.add(topicId);
      else next.delete(topicId);
      saveCompletedTopics(courseKey, next);
      return next;
    });
  };

  const toggleAllTopics = () => {
    setCompletedTopics(() => {
      const next = allTopicsDone ? new Set<string>() : new Set(allTopicIds);
      saveCompletedTopics(courseKey, next);
      return next;
    });
  };

  const toggleFaculty = (key: string) => {
    setExpandedFacultyKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const runDownloads = async (
    selections: { material: CourseMaterial; faculty: string }[],
  ) => {
    if (selections.length === 0) return;
    setDownloadStatus('Downloading…');
    const result = await downloadMaterials(selections, moduleWise);
    setDownloadStatus(
      `${result.downloaded} downloaded${result.skipped ? `, ${result.skipped} skipped` : ''}`,
    );
  };

  const openMaterial = (
    mat: CourseMaterial,
    facultyName: string,
    isWebLink: boolean,
  ) => {
    if (isWebLink && /^https?:\/\//i.test(mat.downloadId || '')) {
      window.open(mat.downloadId, '_blank', 'noopener,noreferrer');
      return;
    }
    const courseName =
      [currentOption?.code, currentOption?.title].filter(Boolean).join(' - ') ||
      'Course';
    handleDownload(mat, facultyName, courseName, moduleWise);
  };

  const courseOptions = cpOptions
    .filter((o) => isSameSemester(o.semester, selectedSem))
    .map((opt) => ({
      id: String(opt.classId),
      text: `${opt.code}, ${opt.title}`,
    }));

  const allSelected =
    downloadableSelections.length > 0 &&
    downloadableSelections.every((s) => selectedIds.has(s.material.id));

  return (
    <div className="absolute inset-0 w-full h-full transition-colors bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface)">
      <div className="h-full flex flex-col min-h-0">
        {!selectedOptionId ? (
          <div className="h-full flex flex-col items-center justify-center">
            <span className="font-semibold text-sm text-(--mtrl-sys-color-on-surface-variant)">
              No courses found for this semester
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-10 gap-8 flex-1 min-h-0 overflow-hidden px-6 lg:px-10 pt-4">
            {/* === STATIC LEFT PANEL === */}
            <div className="lg:col-span-4 h-full flex flex-col overflow-y-auto custom-scrollbar pb-16 pr-2 gap-5">
              {currentOption && (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-col gap-3">
                    <h2 className="text-3xl font-black font-expanded leading-tight text-(--mtrl-sys-color-on-surface) wrap-break-word">
                      {currentOption.title}
                    </h2>
                    <div className="max-w-md w-full">
                      <MtrlSelect
                        variant="outlined"
                        density="compact"
                        label="Choose course"
                        value={selectedOptionId}
                        options={courseOptions}
                        onChange={(val) => setSelectedOptionId(val)}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone="on-surface">{currentOption.code}</Badge>
                      <CourseTypeBadge
                        type={currentOption.type}
                        tone="on-surface"
                      />
                      <Badge tone="on-surface">
                        {currentOption.credits} credits
                      </Badge>
                      <Badge tone="on-surface">
                        Class {currentOption.classId}
                      </Badge>
                    </div>
                  </div>

                  {(courseTimetable ||
                    courseAttendance ||
                    courseAssignments.length > 0 ||
                    courseGrade) && (
                    <div className="grid grid-cols-2 gap-2.5">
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
                              ? 'text-(--att-danger)'
                              : 'text-(--att-safe)'
                          }
                          value={
                            <>
                              {courseAttendance.attendance}%
                              {courseAttendance.attended != null &&
                                courseAttendance.total != null && (
                                  <>
                                    {' '}
                                    <span className="font-semibold opacity-70 text-(--mtrl-sys-color-on-surface-variant)">
                                      ({courseAttendance.attended}/
                                      {courseAttendance.total})
                                    </span>
                                  </>
                                )}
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
                              <span className="font-semibold opacity-70">
                                pending
                              </span>
                            </>
                          }
                        />
                      )}
                      {courseGrade && (
                        <StatCard
                          label="Final grade"
                          value={courseGrade.grade}
                        />
                      )}
                    </div>
                  )}

                  {courseMarks &&
                    courseMarks.assessments &&
                    courseMarks.assessments.length > 0 && (
                      <div className="mtrl-card mtrl-card--filled rounded-[18px] w-full text-left overflow-hidden">
                        <div className="px-4 pt-3 pb-1.5">
                          <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                            Assessments
                          </span>
                        </div>
                        <div className="px-2 pb-2 flex flex-col gap-[2px]">
                          {courseMarks.assessments.map(
                            (a: any, idx: number) => {
                              const isFirst = idx === 0;
                              const isLast =
                                idx === courseMarks.assessments.length - 1;
                              return (
                                <div
                                  key={idx}
                                  className={`flex items-center justify-between gap-3 px-3 py-2 bg-(--mtrl-sys-color-surface-container-high) ${
                                    isFirst
                                      ? 'rounded-t-[14px]'
                                      : 'rounded-t-[4px]'
                                  } ${
                                    isLast
                                      ? 'rounded-b-[14px]'
                                      : 'rounded-b-[4px]'
                                  }`}
                                >
                                  <span className="text-[13px] font-semibold text-(--mtrl-sys-color-on-surface)">
                                    {a.title}
                                  </span>
                                  <span className="shrink-0 text-right">
                                    <span className="text-[13px] font-bold text-(--mtrl-sys-color-primary)">
                                      {a.scoredMark}{' '}
                                      <span className="opacity-65 text-(--mtrl-sys-color-on-surface-variant)">
                                        / {a.maxMark}
                                      </span>
                                    </span>
                                    {a.weightage &&
                                      a.weightage !== '-' &&
                                      a.weightage !== '0' && (
                                        <span className="block text-[10px] font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                                          {a.scoredPercentage} / {a.weightage}
                                        </span>
                                      )}
                                  </span>
                                </div>
                              );
                            },
                          )}
                        </div>
                      </div>
                    )}

                  {upcomingClasses !== null && upcomingClasses.length > 0 && (
                    <div className="mtrl-card mtrl-card--filled rounded-[18px] w-full text-left overflow-hidden">
                      <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-1.5">
                        <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                          Upcoming classes
                        </span>
                        <Badge tone="primary">
                          {upcomingClasses.reduce(
                            (acc, curr) => acc + curr.slots.length,
                            0,
                          )}{' '}
                          slots left
                        </Badge>
                      </div>
                      <div className="px-2 pb-2 flex flex-col gap-[2px] max-h-48 overflow-y-auto custom-scrollbar">
                        {upcomingClasses.slice(0, 15).map((uc, i) => (
                          <div
                            key={i}
                            className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-(--mtrl-sys-color-surface-container-high)"
                          >
                            <span className="text-[13px] font-semibold text-(--mtrl-sys-color-on-surface)">
                              {uc.date.toLocaleDateString('en-US', {
                                weekday: 'short',
                                month: 'short',
                                day: 'numeric',
                              })}
                            </span>
                            <span className="flex shrink-0 flex-col items-end gap-0.5">
                              {uc.slots.map((s, idx) => (
                                <span
                                  key={idx}
                                  className="text-xs font-semibold text-(--mtrl-sys-color-primary)"
                                >
                                  {s.start} - {s.end}
                                </span>
                              ))}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(syllabusModules.length > 0 ||
                    (data?.outcomes?.length || 0) > 0) && (
                    <div className="flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap px-1">
                        <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                          Syllabus
                        </span>
                        {allTopicIds.length > 0 && (
                          <span className="text-[11px] font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                            {completedCount} / {allTopicIds.length} done
                          </span>
                        )}
                      </div>
                      {allTopicIds.length > 0 && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <MtrlButton
                            variant="outlined"
                            size="xs"
                            icon="checklist"
                            text={allTopicsDone ? 'Clear all' : 'Select all'}
                            onClick={toggleAllTopics}
                          />
                          {currentOption?.code && (
                            <MtrlButton
                              variant="tonal"
                              size="xs"
                              icon="download"
                              text="Syllabus PDF"
                              onClick={() =>
                                network.downloadSyllabus(currentOption.code)
                              }
                            />
                          )}
                        </div>
                      )}

                      {syllabusModules.map((mod, idx) => (
                        <div
                          key={`${mod.number}-${idx}`}
                          className="flex flex-col gap-1.5"
                        >
                          <div className="flex items-center gap-2 flex-wrap px-1">
                            <span className="text-lg font-black text-(--mtrl-sys-color-primary) leading-none">
                              {mod.modNum}
                            </span>
                            <h3 className="text-[13px] font-bold text-(--mtrl-sys-color-on-surface)">
                              {mod.title}
                            </h3>
                            {mod.blooms && (
                              <Badge tone="on-surface">{mod.blooms}</Badge>
                            )}
                          </div>
                          {mod.topics.length > 0 && (
                            <div className="flex flex-col gap-[2px]">
                              {mod.topics.map((topic, tIdx) => {
                                const isChecked = completedTopics.has(topic.id);
                                return (
                                  <label
                                    key={topic.id}
                                    className={`flex items-center gap-2 px-2.5 py-1.5 cursor-pointer transition-colors ${
                                      isChecked
                                        ? 'bg-(--mtrl-sys-color-primary-container)/35 text-(--mtrl-sys-color-primary)'
                                        : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-high)'
                                    } ${
                                      tIdx === 0
                                        ? 'rounded-t-[14px]'
                                        : 'rounded-t-[4px]'
                                    } ${
                                      tIdx === mod.topics.length - 1
                                        ? 'rounded-b-[14px]'
                                        : 'rounded-b-[4px]'
                                    }`}
                                  >
                                    <span className="shrink-0 flex items-center">
                                      <MtrlCheckbox
                                        checked={isChecked}
                                        onChange={(checked) =>
                                          toggleTopic(topic.id, checked)
                                        }
                                      />
                                    </span>
                                    <span className="text-[13px] font-medium leading-snug">
                                      {topic.text}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ))}

                      {data?.outcomes && data.outcomes.length > 0 && (
                        <div className="flex flex-col gap-1.5 pt-1">
                          <span className="px-1 text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                            Course outcomes
                          </span>
                          <div className="flex flex-col gap-[2px]">
                            {data.outcomes.map((oc, i) => (
                              <div
                                key={i}
                                className={`flex items-start gap-2.5 px-3 py-2 bg-(--mtrl-sys-color-surface-container) ${
                                  i === 0
                                    ? 'rounded-t-[14px]'
                                    : 'rounded-t-[4px]'
                                } ${
                                  i === data.outcomes!.length - 1
                                    ? 'rounded-b-[14px]'
                                    : 'rounded-b-[4px]'
                                }`}
                              >
                                <Badge tone="primary" className="mt-0.5">
                                  {oc.number || `CO${i + 1}`}
                                </Badge>
                                <span className="text-[13px] leading-snug text-(--mtrl-sys-color-on-surface)">
                                  {oc.description}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {curriculumCourses.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <span className="px-1 text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                        Curriculum syllabus
                      </span>
                      <div className="flex flex-col gap-[2px]">
                        {curriculumCourses.map((course, i) => (
                          <div
                            key={`${course.code}-${i}`}
                            className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-2xl bg-(--mtrl-sys-color-surface-container)"
                          >
                            <span className="flex min-w-0 flex-col">
                              <span className="text-[11px] font-bold text-(--mtrl-sys-color-primary)">
                                {course.code}
                              </span>
                              <span className="text-sm font-medium wrap-break-word text-(--mtrl-sys-color-on-surface)">
                                {course.title}
                              </span>
                              <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
                                {course.type} · {course.credits} credits
                              </span>
                            </span>
                            <M3eIconAction
                              icon="download"
                              label={`Download syllabus for ${course.code}`}
                              onClick={() =>
                                network.downloadSyllabus(course.code)
                              }
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* === SCROLLABLE RIGHT PANEL (TABBED) === */}
            <div className="lg:col-span-6 h-full flex flex-col overflow-y-auto custom-scrollbar pb-16 pr-2 gap-4">
              {tabOptions.length > 1 && (
                <div className="shrink-0">
                  <MtrlButtonGroup
                    ariaLabel="Course page sections"
                    size="s"
                    variant="tonal"
                    options={tabOptions}
                    value={activeTab}
                    onChange={setActiveTab}
                  />
                </div>
              )}

              {activeTab === 'materials' && (
                <>
                  {/* Bulk Actions & Sort Bar (search moved to top bar) */}
                  <div className="flex items-center gap-2 flex-wrap text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
                    <MtrlButton
                      variant="outlined"
                      size="xs"
                      text={allSelected ? 'Clear selection' : 'Select all'}
                      disabled={downloadableSelections.length === 0}
                      onClick={() =>
                        setSelectedIds(
                          allSelected
                            ? new Set()
                            : new Set(
                                downloadableSelections.map(
                                  (s) => s.material.id,
                                ),
                              ),
                        )
                      }
                    />
                    <MtrlButton
                      variant="filled"
                      size="xs"
                      icon="download"
                      text="Download all"
                      disabled={downloadableSelections.length === 0}
                      onClick={() => runDownloads(downloadableSelections)}
                    />
                    <MtrlButton
                      variant="tonal"
                      size="xs"
                      text={
                        selectedIds.size > 0
                          ? `Download selected (${selectedIds.size})`
                          : 'Download selected'
                      }
                      disabled={selectedIds.size === 0}
                      onClick={() =>
                        runDownloads(
                          downloadableSelections.filter((s) =>
                            selectedIds.has(s.material.id),
                          ),
                        )
                      }
                    />
                    <label className="inline-flex items-center gap-1 cursor-pointer select-none ml-1 text-(--mtrl-sys-color-on-surface)">
                      <MtrlCheckbox
                        checked={moduleWise}
                        onChange={(checked) => setModuleWise(checked)}
                      />
                      <span>Module-wise</span>
                    </label>
                    {downloadStatus && (
                      <span className="text-(--mtrl-sys-color-primary) font-semibold">
                        {downloadStatus}
                      </span>
                    )}
                    <div className="ml-auto shrink-0">
                      <MtrlButton
                        variant="outlined"
                        size="xs"
                        icon="swap_vert"
                        text={materialSort === 'date' ? 'Date' : 'Module'}
                        onClick={() =>
                          setMaterialSort((s) =>
                            s === 'date' ? 'module' : 'date',
                          )
                        }
                      />
                    </div>
                  </div>

                  {loading && !data ? (
                    <div className="flex flex-col gap-2 animate-pulse py-4">
                      {[...Array(5)].map((_, i) => (
                        <div
                          key={i}
                          className="h-14 rounded-2xl bg-(--mtrl-sys-color-surface-container)"
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {materialGroups.map((group) => {
                        const isExpanded =
                          Boolean(activeSearchTerm.trim()) ||
                          expandedFacultyKeys.has(group.key);
                        const facDownloadables = group.materials
                          .filter(
                            ({ material, isWebLink }) =>
                              !isWebLink &&
                              isDownloadableMaterial(material.category),
                          )
                          .map(({ material }) => ({
                            material,
                            faculty: group.key,
                          }));
                        const countLabel =
                          group.materials.length === 1
                            ? '1 material'
                            : `${group.materials.length} materials`;

                        // Partition into module sections when sorting by module.
                        const sections: {
                          moduleNum: number | null;
                          title?: string;
                          items: typeof group.materials;
                        }[] = [];
                        if (materialSort === 'module') {
                          const byMod = new Map<
                            number,
                            typeof group.materials
                          >();
                          const ungrouped: typeof group.materials = [];
                          for (const item of group.materials) {
                            const mMatch = (item.material.module || '').match(
                              /\d+/,
                            );
                            const mNum = mMatch
                              ? Number.parseInt(mMatch[0], 10)
                              : 0;
                            if (mNum > 0) {
                              const arr = byMod.get(mNum) || [];
                              arr.push(item);
                              byMod.set(mNum, arr);
                            } else {
                              ungrouped.push(item);
                            }
                          }
                          [...byMod.keys()]
                            .sort((a, b) => a - b)
                            .forEach((mNum) => {
                              sections.push({
                                moduleNum: mNum,
                                title: moduleTitles.get(mNum),
                                items: byMod.get(mNum) || [],
                              });
                            });
                          if (ungrouped.length > 0) {
                            sections.push({
                              moduleNum: null,
                              items: ungrouped,
                            });
                          }
                        } else {
                          sections.push({
                            moduleNum: null,
                            items: group.materials,
                          });
                        }

                        return (
                          <div
                            key={group.key}
                            className="flex flex-col gap-1.5"
                          >
                            <div className="flex items-center justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-(--mtrl-sys-color-surface-container)/70 transition-colors">
                              <button
                                type="button"
                                aria-expanded={isExpanded}
                                onClick={() => toggleFaculty(group.key)}
                                className="flex-1 min-w-0 text-left flex flex-col gap-0.5 bg-transparent border-0 cursor-pointer outline-none"
                              >
                                <span className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[15px] font-bold text-(--mtrl-sys-color-on-surface) truncate">
                                    {group.faculty.name}
                                  </span>
                                  {group.isAssigned && (
                                    <Badge tone="primary">Assigned</Badge>
                                  )}
                                </span>
                                <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant) flex items-center gap-1.5 flex-wrap">
                                  <span>{countLabel}</span>
                                  {group.faculty.subs
                                    .slice(0, 2)
                                    .map((s, i) => (
                                      <span key={i}>· {s}</span>
                                    ))}
                                </span>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                {facDownloadables.length > 0 && (
                                  <MtrlIconButton
                                    icon="download"
                                    variant="tonal"
                                    size="xs"
                                    ariaLabel={`Download all materials for ${group.faculty.name}`}
                                    title={`Download all (${facDownloadables.length})`}
                                    onClick={() =>
                                      runDownloads(facDownloadables)
                                    }
                                  />
                                )}
                                <MtrlIconButton
                                  icon="expand_more"
                                  variant="standard"
                                  size="xs"
                                  ariaLabel={
                                    isExpanded
                                      ? `Collapse ${group.faculty.name}`
                                      : `Expand ${group.faculty.name}`
                                  }
                                  className={`transition-transform duration-200 ${
                                    isExpanded ? 'rotate-180' : 'rotate-0'
                                  }`}
                                  onClick={() => toggleFaculty(group.key)}
                                />
                              </div>
                            </div>

                            <div
                              aria-hidden={!isExpanded}
                              className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
                                isExpanded
                                  ? 'grid-rows-[1fr] opacity-100'
                                  : 'grid-rows-[0fr] opacity-0'
                              }`}
                            >
                              <div className="overflow-hidden flex flex-col gap-3">
                                {sections.map((section, sIdx) => (
                                  <div
                                    key={section.moduleNum ?? `u-${sIdx}`}
                                    className="flex flex-col gap-[2px]"
                                  >
                                    {section.moduleNum !== null && (
                                      <div className="flex items-baseline gap-2.5 px-2 pt-1.5 pb-1">
                                        <span className="text-xl font-black text-(--mtrl-sys-color-primary) leading-none">
                                          {section.moduleNum}
                                        </span>
                                        {section.title && (
                                          <span className="text-sm font-bold text-(--mtrl-sys-color-on-surface) leading-snug">
                                            {section.title}
                                          </span>
                                        )}
                                      </div>
                                    )}
                                    {section.items.map(
                                      ({ material: mat, isWebLink }, idx) => {
                                        const isFirst = idx === 0;
                                        const isLast =
                                          idx === section.items.length - 1;
                                        const isSelected = selectedIds.has(
                                          mat.id,
                                        );
                                        return (
                                          <div
                                            key={mat.id}
                                            className={`flex items-center gap-2.5 px-3 py-2.5 transition-colors ${
                                              isSelected
                                                ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                                                : 'bg-(--mtrl-sys-color-surface-container) hover:bg-(--mtrl-sys-color-surface-container-high)'
                                            } ${
                                              isFirst
                                                ? 'rounded-t-[18px]'
                                                : 'rounded-t-[4px]'
                                            } ${
                                              isLast
                                                ? 'rounded-b-[18px]'
                                                : 'rounded-b-[4px]'
                                            }`}
                                          >
                                            <span className="shrink-0 flex items-center">
                                              <MtrlCheckbox
                                                checked={isSelected}
                                                onChange={(checked) =>
                                                  setSelectedIds((prev) => {
                                                    const next = new Set(prev);
                                                    if (checked)
                                                      next.add(mat.id);
                                                    else next.delete(mat.id);
                                                    return next;
                                                  })
                                                }
                                              />
                                            </span>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                openMaterial(
                                                  mat,
                                                  group.key,
                                                  isWebLink,
                                                )
                                              }
                                              className="flex-1 min-w-0 text-left flex flex-col gap-0.5 bg-transparent border-0 cursor-pointer outline-none"
                                            >
                                              <span className="flex items-center gap-1.5 min-w-0">
                                                {shouldShowCategoryPill(
                                                  mat.category,
                                                ) && (
                                                  <Badge>{mat.category}</Badge>
                                                )}
                                                <span className="truncate text-sm font-medium text-(--mtrl-sys-color-on-surface)">
                                                  {mat.title}
                                                </span>
                                              </span>
                                              <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
                                                {mat.uploadDate}
                                                {mat.module &&
                                                materialSort === 'date'
                                                  ? ` · Mod ${mat.module}`
                                                  : ''}
                                              </span>
                                            </button>
                                            <MtrlIconButton
                                              icon={
                                                isWebLink ? 'link' : 'download'
                                              }
                                              variant="standard"
                                              size="xs"
                                              ariaLabel={
                                                isWebLink
                                                  ? `Open ${mat.title}`
                                                  : `Download ${mat.title}`
                                              }
                                              onClick={() =>
                                                openMaterial(
                                                  mat,
                                                  group.key,
                                                  isWebLink,
                                                )
                                              }
                                            />
                                          </div>
                                        );
                                      },
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {filteredMaterials.length === 0 && data && (
                        <div className="py-12 flex justify-center text-(--mtrl-sys-color-on-surface-variant)">
                          <span className="font-medium text-sm">
                            No matching materials
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              {activeTab === 'books' && (
                <div className="flex flex-col gap-[2px]">
                  {(data?.books || []).map((book, i, arr) => (
                    <div
                      key={i}
                      className={`flex items-start gap-3 px-4 py-3 bg-(--mtrl-sys-color-surface-container) ${
                        i === 0 ? 'rounded-t-[18px]' : 'rounded-t-[4px]'
                      } ${
                        i === arr.length - 1
                          ? 'rounded-b-[18px]'
                          : 'rounded-b-[4px]'
                      }`}
                    >
                      <MtrlIcon
                        name="menu_book"
                        className="text-[20px] shrink-0 text-(--mtrl-sys-color-primary) mt-0.5"
                      />
                      <span className="text-sm font-medium leading-relaxed text-(--mtrl-sys-color-on-surface)">
                        {book}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
