import React, { useEffect, useMemo, useRef, useState } from 'react';
import { VTOPNetwork } from '../utils/network';
import { Dropdown } from '../components/ui/Dropdown';
import { OfflineNotSynced } from '../components/ui/OfflineNotSynced';
import { GradeBreakdown } from '../components/grades/GradeBreakdown';
import { GradeDetailDialog } from '../components/grades/GradeDetailDialog';
import { GradeCourseRow } from '../components/grades/GradeCourseRow';
import { GradeHero } from '../components/grades/GradeHero';
import {
  GradeTrendChart,
  GradeTrendPoint,
} from '../components/grades/GradeTrendChart';
import { SemesterSection } from '../components/grades/SemesterSection';
import {
  aggregateHistorySemesters,
  formatCompactTerm,
  summarizeAggregatedCourses,
} from '../components/grades/gradeLogic';
import { useGradesData } from '../hooks/useGradesData';
import { formatSemesterShorthand } from '../utils/formatting';
import { parseGradeDetails } from '../parsers/grades';
import type { GradeCourse, GradeHistoryCourse } from '../types/vtop';
import { MtrlButtonGroup, MtrlIcon } from '../components/mtrl';

interface GradesPageProps {
  network: VTOPNetwork;
  semesters: { id: string; label: string }[];
  setSemesters: (sems: { id: string; label: string }[]) => void;
  selectedSem: string;
  setSelectedSem: (sem: string) => void;
}

const GRADE_OPTIONS = ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'N'].map((g) => ({
  id: g,
  label: g,
}));
const NGCR_OPTIONS = ['P', 'F'].map((g) => ({ id: g, label: g }));

interface PopupTarget {
  course: GradeCourse;
  sourceEl: HTMLElement | null;
  sourceRect: DOMRect | null;
  sourceRadius: string;
  isFinal: boolean;
  semId: string;
}

export const GradesPage: React.FC<GradesPageProps> = ({
  network,
  semesters,
  setSemesters,
  selectedSem,
  setSelectedSem,
}) => {
  const {
    loading,
    gradesData,
    historyData,
    allSemesterGrades,
    fetchingGrades,
    expandedCourseId,
    fetchingDetails,
    predictedGrades,
    setPredictedGrades,
    offlineMiss,
    handleToggleDetails,
    predictedGpa,
    predictedCgpa,
  } = useGradesData(
    network,
    semesters,
    setSemesters,
    selectedSem,
    setSelectedSem,
  );

  const [view, setView] = useState<'history' | 'curriculum'>('history');
  const [selectedPoint, setSelectedPoint] = useState<GradeTrendPoint | null>(
    null,
  );
  const [collapsedSemesters, setCollapsedSemesters] = useState<Set<string>>(
    () => new Set(),
  );
  const [popupTarget, setPopupTarget] = useState<PopupTarget | null>(null);
  const [popupLoading, setPopupLoading] = useState(false);
  const popupReqRef = useRef(0);
  const headerRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const isLatestSem = Boolean(
    semesters && semesters.length > 0 && semesters[0].id === selectedSem,
  );
  const currentSemGpa =
    gradesData?.gpa && gradesData.gpa !== '0.0' && gradesData.gpa !== '0'
      ? gradesData.gpa
      : isLatestSem
        ? predictedGpa
        : null;
  const hasPredictions = isLatestSem && Object.keys(predictedGrades).length > 0;
  const isPredictedGpa = hasPredictions;

  const handleResetPredictions = () => {
    setSelectedPoint(null);
    setPredictedGrades({});
    try {
      if (selectedSem) {
        localStorage.removeItem(`retop_pred_grades_${selectedSem}`);
      }
    } catch {}
  };

  /** Reset any hero selection back to overall CGPA when semester changes. */
  useEffect(() => {
    setSelectedPoint(null);
    if (selectedSem) {
      setCollapsedSemesters((prev) => {
        if (!prev.has(selectedSem)) return prev;
        const next = new Set(prev);
        next.delete(selectedSem);
        return next;
      });
    }
  }, [selectedSem]);

  const currentTerm =
    formatCompactTerm(
      semesters.find((s) => s.id === selectedSem)?.label || '',
      selectedSem,
    ) ||
    formatSemesterShorthand(
      semesters.find((s) => s.id === selectedSem)?.label || '',
    ) ||
    selectedSem;

  const selectedCourseCodes = useMemo(
    () =>
      new Set(
        (gradesData?.courses ?? []).map((c) =>
          (c.code || '').trim().toUpperCase(),
        ),
      ),
    [gradesData?.courses],
  );

  const mergedAllSemesterGrades = useMemo(
    () =>
      gradesData && selectedSem
        ? { ...allSemesterGrades, [selectedSem]: gradesData }
        : allSemesterGrades,
    [allSemesterGrades, gradesData, selectedSem],
  );

  const historySemesters = useMemo(
    () =>
      aggregateHistorySemesters({
        historyCourses: historyData?.courses ?? [],
        semesters,
        allSemesterGrades: mergedAllSemesterGrades,
        selectedSemId: selectedSem,
        selectedCourseCodes,
        formatTerm: formatSemesterShorthand,
      }),
    [
      historyData?.courses,
      semesters,
      mergedAllSemesterGrades,
      selectedSem,
      selectedCourseCodes,
    ],
  );

  const currentSemNumber = historySemesters.length + 1;

  const courseKey = (course: GradeCourse) => course.courseId || course.code;
  const currentGradeOf = (course: GradeCourse) => {
    const key = courseKey(course);
    return (
      predictedGrades[key] ||
      predictedGrades[course.courseId] ||
      predictedGrades[course.code] ||
      course.grade ||
      '-'
    );
  };
  const isPredictedOf = (course: GradeCourse) => {
    const key = courseKey(course);
    const value =
      predictedGrades[key] ||
      predictedGrades[course.courseId] ||
      predictedGrades[course.code];
    return Boolean(value && value !== course.grade);
  };
  const aggregatedSummary = useMemo(() => {
    const oldestFirst = [
      ...[...historySemesters].reverse().flatMap((sem) =>
        sem.courses.map((c) => ({
          code: c.code,
          credits: c.credits,
          grade: c.grade,
          notIncludedInGpa: false,
        })),
      ),
      ...(gradesData?.courses ?? []).map((c) => ({
        code: c.code,
        credits: c.c || c.credits,
        grade: currentGradeOf(c),
        notIncludedInGpa: c.notIncludedInGpa,
      })),
    ];
    return summarizeAggregatedCourses(oldestFirst);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historySemesters, gradesData?.courses, predictedGrades]);

  const effectiveLatestCgpa = aggregatedSummary.cgpa;
  const hasComputedCgpa = effectiveLatestCgpa !== null;
  const heroCgpa =
    selectedPoint && selectedPoint.cgpa !== null
      ? `${selectedPoint.cgpa.toFixed(2)}${selectedPoint.isPredicted ? '*' : ''}`
      : hasComputedCgpa
        ? `${effectiveLatestCgpa}${hasPredictions ? '*' : ''}`
        : '—';
  const heroLabel = selectedPoint ? `${selectedPoint.semShort} · CGPA` : 'CGPA';
  const heroSubLabel = selectedPoint
    ? selectedPoint.gpa !== null
      ? `Semester GPA ${selectedPoint.gpa.toFixed(2)}`
      : undefined
    : hasComputedCgpa
      ? undefined
      : 'CGPA not published for this semester';

  const toggleSemester = (key: string) =>
    setCollapsedSemesters((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const handleHeaderKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setCollapsedSemesters(
        new Set([selectedSem, ...historySemesters.map((s) => s.key)]),
      );
      return;
    }
    let next = index;
    if (e.key === 'ArrowDown')
      next = Math.min(headerRefs.current.length - 1, index + 1);
    else if (e.key === 'ArrowUp') next = Math.max(0, index - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = headerRefs.current.length - 1;
    else return;
    e.preventDefault();
    headerRefs.current[next]?.focus();
  };

  const openCoursePopup = async (
    course: GradeCourse,
    triggerEl: HTMLElement | null,
    isFinal: boolean,
    semId: string,
    radius = '18px',
  ) => {
    const rect =
      triggerEl?.closest('div')?.getBoundingClientRect() ??
      (triggerEl ? triggerEl.getBoundingClientRect() : null);
    setPopupTarget({
      course,
      sourceEl: triggerEl,
      sourceRect: rect,
      sourceRadius: radius,
      isFinal,
      semId,
    });

    if (
      !course.courseId ||
      (course.assessments && course.assessments.length > 0)
    ) {
      setPopupLoading(false);
      return;
    }

    const req = ++popupReqRef.current;
    setPopupLoading(true);
    try {
      const html = await network.getGradeDetails(semId, course.courseId);
      if (req !== popupReqRef.current) return;
      const details = typeof html === 'string' ? parseGradeDetails(html) : html;
      setPopupTarget((prev) =>
        prev && prev.course.courseId === course.courseId
          ? { ...prev, course: { ...prev.course, ...details } }
          : prev,
      );
    } catch {
      // Keep the popup open with available summary info if detail fetch fails.
    } finally {
      if (req === popupReqRef.current) setPopupLoading(false);
    }
  };

  const toHistoryGradeCourse = (
    hc: GradeHistoryCourse,
  ): { course: GradeCourse; semId: string } => {
    const normCode = (hc.code || '').trim().toUpperCase();
    for (const [semId, sg] of Object.entries(mergedAllSemesterGrades)) {
      const match = (sg.courses || []).find(
        (gc) => (gc.code || '').trim().toUpperCase() === normCode,
      );
      if (match) {
        return {
          course: {
            ...match,
            grade: hc.grade || match.grade,
            credits: hc.credits || match.credits,
            c: match.c || hc.credits,
          },
          semId,
        };
      }
    }
    return {
      course: {
        courseId: '',
        code: hc.code,
        title: hc.title,
        type: hc.type,
        credits: hc.credits,
        l: '-',
        p: '-',
        j: '-',
        c: hc.credits,
        gradingType: hc.courseDistribution || '',
        grandTotal: '-',
        grade: hc.grade,
        notIncludedInGpa: false,
        assessments: [],
      },
      semId: selectedSem,
    };
  };

  const renderGradeSelect = (course: GradeCourse) => {
    const key = courseKey(course);
    const grade = (course.grade || '').trim();
    const isEditable =
      isLatestSem && !isPredictedOf(course) && (grade === '' || grade === '-');
    if (!isEditable) return null;
    return (
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-(--mtrl-sys-color-surface-container) p-3">
        <span className="flex flex-col">
          <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
            Predicted grade
          </span>
          <span className="text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
            Updates the summary instantly
          </span>
        </span>
        <Dropdown
          options={course.notIncludedInGpa ? NGCR_OPTIONS : GRADE_OPTIONS}
          value={currentGradeOf(course)}
          onChange={(g) =>
            setPredictedGrades((prev) => ({ ...prev, [key]: g }))
          }
        />
      </div>
    );
  };

  if (offlineMiss) {
    return (
      <div className="h-full pb-32 md:pb-12 text-left">
        <OfflineNotSynced pageName="Grades" />
      </div>
    );
  }

  const isLoading = (loading || fetchingGrades) && !gradesData && !historyData;
  const isError =
    !isLoading && !gradesData && !historyData && semesters.length > 0;
  const isEmpty =
    !isLoading &&
    !isError &&
    !gradesData?.courses.length &&
    !historyData?.courses.length;

  return (
    <div className="h-full flex flex-col bg-transparent text-(--mtrl-sys-color-on-surface) overflow-hidden text-left">
      <div className="flex-1 overflow-y-auto custom-scrollbar pl-4 md:pl-8 lg:pl-10 pr-4 md:pr-8 lg:pr-16 xl:pr-24 pt-4 pb-32 text-left">
        <div className="mx-auto w-full max-w-5xl">
          {isLoading ? (
            <div
              className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,520px)] lg:justify-center gap-8 xl:gap-12"
              role="status"
              aria-busy="true"
              aria-label="Loading grades"
            >
              <div className="flex flex-col gap-4 animate-pulse">
                <div className="h-24 rounded-3xl bg-(--mtrl-sys-color-surface-container-high)" />
                <div className="h-40 rounded-3xl bg-(--mtrl-sys-color-surface-container-high)" />
              </div>
              <div className="flex flex-col gap-3 animate-pulse">
                <div className="h-12 rounded-2xl bg-(--mtrl-sys-color-surface-container-high)" />
                <div className="h-64 rounded-3xl bg-(--mtrl-sys-color-surface-container-high)" />
                <div className="h-20 rounded-2xl bg-(--mtrl-sys-color-surface-container-high)" />
                <div className="h-20 rounded-2xl bg-(--mtrl-sys-color-surface-container-high)" />
              </div>
            </div>
          ) : isError || isEmpty ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-3xl bg-(--mtrl-sys-color-surface-container-low) px-6 py-16 text-center">
              <MtrlIcon
                name="error"
                className="text-[56px] text-(--mtrl-sys-color-primary)"
              />
              <h2 className="text-2xl font-bold font-expanded text-(--mtrl-sys-color-on-surface)">
                {isError ? 'Unable to load grades' : 'No Grades Data Found'}
              </h2>
              <p className="max-w-sm text-sm text-(--mtrl-sys-color-on-surface-variant)">
                {isError
                  ? 'Something went wrong while fetching your grades. Use the reload button in the app bar to try again.'
                  : 'Grades for the selected semester are not available yet.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[380px_minmax(0,520px)] lg:justify-center gap-8 xl:gap-12 items-start">
              {/* Supporting pane — hero, inline breakdown and trend directly on surface */}
              <aside className="order-first lg:order-none lg:sticky lg:top-2 flex flex-col gap-4 self-start">
                <GradeHero
                  value={heroCgpa}
                  label={heroLabel}
                  subLabel={heroSubLabel}
                />
                <GradeBreakdown counts={aggregatedSummary.counts} />
                <GradeTrendChart
                  network={network}
                  semesters={semesters}
                  selectedSem={selectedSem}
                  onSelectSem={setSelectedSem}
                  predictedGpa={predictedGpa}
                  predictedCgpa={
                    hasPredictions
                      ? effectiveLatestCgpa
                      : (predictedCgpa ?? effectiveLatestCgpa)
                  }
                  currentSemGpa={currentSemGpa}
                  isPredictedGpa={isPredictedGpa}
                  allSemesterGrades={mergedAllSemesterGrades}
                  onSelectPoint={setSelectedPoint}
                />
              </aside>

              {/* Main pane */}
              <main className="min-w-0 flex flex-col gap-4">
                <div className="flex justify-end">
                  <MtrlButtonGroup
                    ariaLabel="Grade view"
                    size="s"
                    variant="tonal"
                    options={[
                      { value: 'history', label: 'History', text: 'History' },
                      {
                        value: 'curriculum',
                        label: 'Curriculum',
                        text: 'Curriculum',
                      },
                    ]}
                    value={view}
                    onChange={setView}
                  />
                </div>

                {view === 'history' ? (
                  <div className="flex flex-col gap-2">
                    {gradesData && gradesData.courses.length > 0 && (
                      <SemesterSection
                        number={currentSemNumber}
                        term={currentTerm}
                        cgpa={effectiveLatestCgpa}
                        gpa={currentSemGpa}
                        expanded={!collapsedSemesters.has(selectedSem)}
                        onToggle={() => toggleSemester(selectedSem)}
                        onHeaderKeyDown={(e) => handleHeaderKeyDown(e, 0)}
                        buttonRef={(el) => {
                          headerRefs.current[0] = el;
                        }}
                        headerId={`grades-sem-header-0`}
                        panelId={`grades-sem-panel-0`}
                        hasPredictions={hasPredictions}
                        onResetPredictions={handleResetPredictions}
                      >
                        <div className="flex flex-col gap-[2px]">
                          {gradesData.courses.map((course, idx) => {
                            const key = courseKey(course);
                            const isPopupOpen =
                              popupTarget?.course.code === course.code &&
                              !popupTarget.isFinal;
                            const total = gradesData.courses.length;
                            const shapeClass =
                              total <= 1
                                ? 'rounded-[18px]'
                                : idx === 0
                                  ? 'rounded-t-[18px] rounded-b-[4px]'
                                  : idx === total - 1
                                    ? 'rounded-t-[4px] rounded-b-[18px]'
                                    : 'rounded-[4px]';
                            const cornerCss =
                              total <= 1
                                ? '18px'
                                : idx === 0
                                  ? '18px 18px 4px 4px'
                                  : idx === total - 1
                                    ? '4px 4px 18px 18px'
                                    : '4px';
                            return (
                              <GradeCourseRow
                                key={key + idx}
                                course={course}
                                currentGrade={currentGradeOf(course)}
                                isPredicted={isPredictedOf(course)}
                                expanded={isPopupOpen}
                                onToggle={(el) =>
                                  void openCoursePopup(
                                    course,
                                    el ?? null,
                                    false,
                                    selectedSem,
                                    cornerCss,
                                  )
                                }
                                buttonId={`grades-course-${idx}`}
                                panelId={`grades-course-panel-${idx}`}
                                shapeClass={shapeClass}
                                onGradeChange={
                                  isLatestSem &&
                                  ((course.grade || '').trim() === '' ||
                                    (course.grade || '').trim() === '-')
                                    ? (g) =>
                                        setPredictedGrades((prev) => {
                                          const next = { ...prev };
                                          if (!g) delete next[key];
                                          else next[key] = g;
                                          return next;
                                        })
                                    : undefined
                                }
                              />
                            );
                          })}
                        </div>
                      </SemesterSection>
                    )}

                    {historySemesters.map((sem, idx) => {
                      const headerIndex = idx + 1;
                      return (
                        <SemesterSection
                          key={sem.key}
                          number={sem.number}
                          term={
                            formatCompactTerm(sem.term, sem.key) || sem.term
                          }
                          cgpa={sem.cgpa}
                          gpa={sem.gpa}
                          expanded={!collapsedSemesters.has(sem.key)}
                          onToggle={() => toggleSemester(sem.key)}
                          onHeaderKeyDown={(e) =>
                            handleHeaderKeyDown(e, headerIndex)
                          }
                          buttonRef={(el) => {
                            headerRefs.current[headerIndex] = el;
                          }}
                          headerId={`grades-sem-header-${headerIndex}`}
                          panelId={`grades-sem-panel-${headerIndex}`}
                        >
                          <div className="flex flex-col gap-[2px]">
                            {sem.courses.map((course, cIdx) => {
                              const total = sem.courses.length;
                              const shape =
                                total <= 1
                                  ? 'rounded-[18px]'
                                  : cIdx === 0
                                    ? 'rounded-t-[18px] rounded-b-[4px]'
                                    : cIdx === total - 1
                                      ? 'rounded-t-[4px] rounded-b-[18px]'
                                      : 'rounded-[4px]';
                              const cornerCss =
                                total <= 1
                                  ? '18px'
                                  : cIdx === 0
                                    ? '18px 18px 4px 4px'
                                    : cIdx === total - 1
                                      ? '4px 4px 18px 18px'
                                      : '4px';
                              const enriched = toHistoryGradeCourse(course);
                              const isPopupOpen =
                                popupTarget?.course.code === course.code &&
                                popupTarget.isFinal;
                              return (
                                <GradeCourseRow
                                  key={`${sem.key}-${course.code}-${cIdx}`}
                                  course={enriched.course}
                                  currentGrade={course.grade || '-'}
                                  isPredicted={false}
                                  expanded={isPopupOpen}
                                  onToggle={(el) =>
                                    void openCoursePopup(
                                      enriched.course,
                                      el ?? null,
                                      true,
                                      enriched.semId,
                                      cornerCss,
                                    )
                                  }
                                  buttonId={`grades-hist-${sem.key}-${cIdx}`}
                                  panelId={`grades-hist-panel-${sem.key}-${cIdx}`}
                                  shapeClass={shape}
                                />
                              );
                            })}
                          </div>
                        </SemesterSection>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-col gap-5">
                    {historyData?.curriculum &&
                      historyData.curriculum.length > 0 && (
                        <section className="rounded-3xl bg-(--mtrl-sys-color-surface-container-low) overflow-hidden">
                          <h2 className="px-4 py-3 text-sm font-bold text-(--mtrl-sys-color-on-surface)">
                            Curriculum Details
                          </h2>
                          <div className="overflow-x-auto custom-scrollbar">
                            <table className="w-full text-xs">
                              <thead className="bg-(--mtrl-sys-color-surface-container) text-xs text-(--mtrl-sys-color-on-surface-variant)">
                                <tr>
                                  <th className="p-3 pl-4 text-left">
                                    Distribution
                                  </th>
                                  <th className="p-3 pr-4 text-right">
                                    Earned / Required
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {historyData.curriculum.map((item, idx) => (
                                  <tr
                                    key={idx}
                                    className="border-t border-(--mtrl-sys-color-outline-variant)"
                                  >
                                    <td className="p-3 pl-4 font-bold text-(--mtrl-sys-color-on-surface)">
                                      {item.title}
                                    </td>
                                    <td className="p-3 pr-4 text-right font-bold">
                                      <span className="text-(--mtrl-sys-color-primary)">
                                        {item.earned}
                                      </span>
                                      <span className="text-(--mtrl-sys-color-on-surface-variant)">
                                        {' '}
                                        /{' '}
                                      </span>
                                      <span className="text-(--mtrl-sys-color-on-surface-variant)">
                                        {item.required}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </section>
                      )}
                    {historyData?.baskets && historyData.baskets.length > 0 && (
                      <section className="rounded-3xl bg-(--mtrl-sys-color-surface-container-low) overflow-hidden">
                        <h2 className="px-4 py-3 text-sm font-bold text-(--mtrl-sys-color-on-surface)">
                          Basket Details
                        </h2>
                        <div className="overflow-x-auto custom-scrollbar">
                          <table className="w-full text-xs">
                            <thead className="bg-(--mtrl-sys-color-surface-container) text-xs text-(--mtrl-sys-color-on-surface-variant)">
                              <tr>
                                <th className="p-3 pl-4 text-left">Basket</th>
                                <th className="p-3 pr-4 text-right">
                                  Earned / Required
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {historyData.baskets.map((item, idx) => (
                                <tr
                                  key={idx}
                                  className="border-t border-(--mtrl-sys-color-outline-variant)"
                                >
                                  <td className="p-3 pl-4 font-bold text-(--mtrl-sys-color-on-surface)">
                                    {item.title}
                                  </td>
                                  <td className="p-3 pr-4 text-right font-bold">
                                    <span className="text-(--mtrl-sys-color-primary)">
                                      {item.earned}
                                    </span>
                                    <span className="text-(--mtrl-sys-color-on-surface-variant)">
                                      {' '}
                                      /{' '}
                                    </span>
                                    <span className="text-(--mtrl-sys-color-on-surface-variant)">
                                      {item.required}
                                    </span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </main>
            </div>
          )}
        </div>
      </div>

      {/* Expressive container-transform popup matching CourseGradeDetailsDialog */}
      {popupTarget && (
        <GradeDetailDialog
          course={popupTarget.course}
          sourceEl={popupTarget.sourceEl}
          sourceRect={popupTarget.sourceRect}
          sourceRadius={popupTarget.sourceRadius}
          currentGrade={
            popupTarget.isFinal
              ? popupTarget.course.grade || '-'
              : currentGradeOf(popupTarget.course)
          }
          isPredicted={
            !popupTarget.isFinal && isPredictedOf(popupTarget.course)
          }
          isFinal={popupTarget.isFinal}
          isLoadingDetails={popupLoading || fetchingDetails}
          network={network}
          selectedSem={popupTarget.semId}
          isLatestSem={!popupTarget.isFinal && isLatestSem}
          onGradePredicted={(g) => {
            const key = courseKey(popupTarget.course);
            setPredictedGrades((prev) => {
              const next = { ...prev };
              if (g === null) delete next[key];
              else next[key] = g;
              return next;
            });
          }}
          renderGradeSelect={
            popupTarget.isFinal
              ? undefined
              : renderGradeSelect(popupTarget.course)
          }
          onClose={() => {
            popupReqRef.current++;
            setPopupTarget(null);
            setPopupLoading(false);
          }}
        />
      )}
    </div>
  );
};
