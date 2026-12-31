import React, { useState, useEffect, useMemo } from 'react';
import { useDataStore } from '../store/dataStore';
import { refreshEventFor } from '../utils/routes';
import { useAppStore } from '../store/appStore';
import { MaterialSwitch } from '../components/MaterialSwitch';
import { VTOPNetwork } from '../utils/network';
import {
  parseCurriculumDashboard,
  parseCurriculumCategoryTable,
  deriveCategoryStatuses,
  resolveCategoryCredits,
} from '../parsers/curriculum';
import { parseGradeHistory } from '../parsers/grades';
import {
  BasketDetails,
  CurriculumCategory,
  CurriculumCourse,
  CurriculumDistribution,
} from '../types/vtop';
import { MtrlButton, MtrlButtonGroup, MtrlIcon } from '../components/mtrl';
import { CourseTypeBadge } from '../components/ui/Badge';
import { EmptyState } from '../components/EmptyState';

interface CurriculumPageProps {
  onBack: () => void;
  network: VTOPNetwork;
}

export const CurriculumPage: React.FC<CurriculumPageProps> = ({ network }) => {
  const [loading, setLoading] = useState(true);
  const [totalCredits, setTotalCredits] = useState('0');
  const [categories, setCategories] = useState<CurriculumCategory[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [allCourses, setAllCourses] = useState<
    Record<string, CurriculumCourse[]>
  >({});
  const [basketMaxCreditsMap, setBasketMaxCreditsMap] = useState<
    Record<string, Record<string, string>>
  >({});
  const [loadingCourses, setLoadingCourses] = useState(false);
  const searchQuery = useAppStore((s) => s.pageSearchQueries.curriculum || '');
  const { curriculumHideCompleted: hideCompleted, setCurriculumHideCompleted } =
    useAppStore();
  const [completedCourseCodes, setCompletedCourseCodes] = useState<Set<string>>(
    new Set(),
  );
  const [gradeHistoryEarnedCredits, setGradeHistoryEarnedCredits] =
    useState<string>('');
  const [historyCurriculum, setHistoryCurriculum] = useState<
    CurriculumDistribution[]
  >([]);
  const [historyBaskets, setHistoryBaskets] = useState<BasketDetails[]>([]);
  const [failedCategories, setFailedCategories] = useState<Set<string>>(
    new Set(),
  );
  const [loadingCategories, setLoadingCategories] = useState<Set<string>>(
    new Set(),
  );

  const loadCategory = async (cat: CurriculumCategory) => {
    setLoadingCategories((prev) => new Set(prev).add(cat.id));
    setFailedCategories((prev) => {
      if (!prev.has(cat.id)) return prev;
      const next = new Set(prev);
      next.delete(cat.id);
      return next;
    });
    try {
      const catHtml = await network.getCurriculumCategory(cat.id);
      const parsed =
        typeof catHtml === 'string'
          ? parseCurriculumCategoryTable(catHtml)
          : catHtml;
      const courses = parsed?.courses || [];
      const basketMaxCredits = parsed?.basketMaxCredits || {};
      setAllCourses((prev) => ({ ...prev, [cat.id]: courses }));
      setBasketMaxCreditsMap((prev) => ({
        ...prev,
        [cat.id]: basketMaxCredits,
      }));
    } catch (e) {
      console.error(`Failed to load curriculum category ${cat.id}`, e);
      setFailedCategories((prev) => new Set(prev).add(cat.id));
    } finally {
      setLoadingCategories((prev) => {
        const next = new Set(prev);
        next.delete(cat.id);
        return next;
      });
    }
  };

  const retryCategory = (catId: string) => {
    const cat = categories.find((c) => c.id === catId);
    if (cat) loadCategory(cat);
  };

  useEffect(() => {
    loadDashboard();
    const handleRefresh = () => {
      loadDashboard();
    };
    const event = refreshEventFor('curriculum');
    window.addEventListener(event, handleRefresh);
    return () => window.removeEventListener(event, handleRefresh);
  }, []);

  const loadDashboard = async () => {
    setLoading(true);
    setFailedCategories(new Set());
    try {
      const [html, historyHtml] = await Promise.all([
        network.getCurriculumDashboard(),
        network.getStudentGradeHistory().catch(() => ''),
      ]);
      const data =
        typeof html === 'string' ? parseCurriculumDashboard(html) : html;

      const completedCodes = new Set<string>();
      if (historyHtml) {
        try {
          const historyData =
            typeof historyHtml === 'string'
              ? parseGradeHistory(historyHtml)
              : historyHtml;
          if (historyData?.cgpa?.creditsEarned) {
            setGradeHistoryEarnedCredits(historyData.cgpa.creditsEarned);
          }
          setHistoryCurriculum(historyData?.curriculum || []);
          setHistoryBaskets(historyData?.baskets || []);
          if (historyData?.courses) {
            historyData.courses.forEach((c: any) => {
              if (
                c.grade !== 'F' &&
                c.grade !== 'N' &&
                c.grade !== 'W' &&
                c.grade !== 'U'
              ) {
                completedCodes.add(c.code);
              }
            });
          }
        } catch (e) {
          console.error('Failed to parse grade history', e);
        }
      }
      setCompletedCourseCodes(completedCodes);

      setTotalCredits(data?.totalCredits || '0');
      setCategories(data?.categories || []);
      if (data?.categories?.length > 0) setSelectedId(data.categories[0].id);
      setLoading(false);

      const cats = data?.categories || [];
      setLoadingCourses(true);
      setLoadingCategories(new Set(cats.map((cat) => cat.id)));
      await Promise.all(cats.map((cat) => loadCategory(cat)));
      setLoadingCourses(false);
    } catch (e) {
      console.error(e);
      setLoading(false);
      setLoadingCourses(false);
      setLoadingCategories(new Set());
    }
  };

  const [selectedBasket, setSelectedBasket] = useState<string | null>(null);

  const handleSelectCategory = async (cat: CurriculumCategory) => {
    if (selectedId === cat.id) return;
    setSelectedId(cat.id);
    setSelectedBasket(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      requestAnimationFrame(() => {
        document
          .getElementById('curriculum-courses')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  };

  const availableBaskets = useMemo(() => {
    if (!selectedId || !allCourses[selectedId]) return [];
    const baskets = new Set<string>();
    allCourses[selectedId].forEach((c) => baskets.add(c.basket || 'Core'));
    return Array.from(baskets);
  }, [selectedId, allCourses]);

  const activeBasket =
    selectedBasket && availableBaskets.includes(selectedBasket)
      ? selectedBasket
      : availableBaskets[0];

  const filteredCourses = useMemo(() => {
    let result: CurriculumCourse[] = [];

    if (searchQuery) {
      const lowerQ = searchQuery.toLowerCase();
      const uniqueCodes = new Set<string>();
      Object.values(allCourses).forEach((catCourses) => {
        catCourses.forEach((c) => {
          if (
            !uniqueCodes.has(c.code) &&
            (c.title.toLowerCase().includes(lowerQ) ||
              c.code.toLowerCase().includes(lowerQ))
          ) {
            uniqueCodes.add(c.code);
            result.push(c);
          }
        });
      });
    } else {
      result =
        selectedId && allCourses[selectedId] ? allCourses[selectedId] : [];
      if (activeBasket && availableBaskets.length > 1) {
        result = result.filter((c) => (c.basket || 'Core') === activeBasket);
      }
    }

    result = result.map((c) => ({
      ...c,
      isCompleted: c.isCompleted || completedCourseCodes.has(c.code),
    }));

    if (hideCompleted) {
      result = result.filter((c) => !c.isCompleted);
    }

    return result;
  }, [
    allCourses,
    selectedId,
    searchQuery,
    hideCompleted,
    completedCourseCodes,
    activeBasket,
    availableBaskets,
  ]);

  const basketStatus = useMemo(() => {
    if (!selectedId || !activeBasket || searchQuery) return null;
    const maxCreditStr = basketMaxCreditsMap[selectedId]?.[activeBasket];
    if (!maxCreditStr) return null;
    const maxCredits = parseFloat(maxCreditStr);

    const coursesInBasket =
      allCourses[selectedId]?.filter(
        (c) => (c.basket || 'Core') === activeBasket,
      ) || [];
    let completedCredits = 0;
    coursesInBasket.forEach((c) => {
      if (c.isCompleted || completedCourseCodes.has(c.code)) {
        completedCredits += parseFloat(c.credits) || 0;
      }
    });

    const isFinished = completedCredits >= maxCredits;

    return {
      completed: completedCredits,
      max: maxCredits,
      isFinished,
    };
  }, [
    selectedId,
    activeBasket,
    basketMaxCreditsMap,
    allCourses,
    completedCourseCodes,
    searchQuery,
  ]);

  const totalEarnedCredits = useMemo(() => {
    const distRows = historyCurriculum.filter(
      (item) => !item.title.toLowerCase().includes('total'),
    );
    if (distRows.length > 0) {
      return distRows.reduce(
        (sum, item) => sum + (parseFloat(item.earned) || 0),
        0,
      );
    }
    return 0;
  }, [historyCurriculum]);

  const categoryStatuses = useMemo(
    () =>
      deriveCategoryStatuses({
        categories,
        coursesByCategory: allCourses,
        failedCategoryIds: failedCategories,
        loadingCategoryIds: loadingCategories,
        hideCompleted,
        completedCodes: completedCourseCodes,
        searchQuery,
      }),
    [
      categories,
      allCourses,
      failedCategories,
      loadingCategories,
      hideCompleted,
      completedCourseCodes,
      searchQuery,
    ],
  );

  const selectedCategoryStatus = selectedId
    ? categoryStatuses[selectedId]?.status
    : undefined;

  const renderCategoryCount = (catId: string) => {
    const state = categoryStatuses[catId] || {
      count: 0,
      status: 'loading' as const,
    };
    switch (state.status) {
      case 'loading':
        return (
          <span className="text-[11px] opacity-70 font-medium mt-0.5">
            Loading…
          </span>
        );
      case 'failed':
        return (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              retryCategory(catId);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.stopPropagation();
                retryCategory(catId);
              }
            }}
            className="text-[11px] font-semibold mt-0.5 text-(--mtrl-sys-color-error) underline cursor-pointer"
          >
            Couldn't load courses · Retry
          </span>
        );
      case 'hidden-completed':
        return (
          <span className="text-[11px] opacity-70 font-medium mt-0.5">
            Completed courses hidden
          </span>
        );
      case 'empty':
        return (
          <span className="text-[11px] opacity-70 font-medium mt-0.5">
            No courses available
          </span>
        );
      default:
        return null;
    }
  };

  useEffect(() => {
    if (
      categories.length > 0 &&
      (!selectedId || !categories.some((c) => c.id === selectedId))
    ) {
      setSelectedId(categories[0].id);
    }
  }, [categories, selectedId]);

  const { stats } = useDataStore();
  const isInitialLoading = loading && categories.length === 0;
  const doneCreditsDisplay =
    gradeHistoryEarnedCredits ||
    (stats.credits && stats.credits !== '...' ? stats.credits : '') ||
    totalEarnedCredits;

  return (
    <div className="h-full w-full flex flex-col gap-0 py-0 px-4 md:px-6 lg:px-8 lg:pr-14 overflow-y-auto lg:overflow-hidden custom-scrollbar bg-(--mtrl-sys-color-surface) text-(--mtrl-sys-color-on-surface) max-w-6xl mx-auto relative">
      {/* Compact Hide Done toggle row (search moved to top bar) */}
      <div className="w-full pb-2 pt-3 shrink-0 flex items-center justify-end gap-2 px-1">
        <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
          Hide done
        </span>
        <MaterialSwitch
          label="Hide completed courses"
          selected={hideCompleted}
          onChange={setCurriculumHideCompleted}
        />
      </div>

      {/* Body Layout: Left Total Credits + Grouped Category List, Right Grouped Courses */}
      <div className="flex-none lg:flex-1 flex flex-col lg:flex-row gap-6 lg:gap-8 min-h-0 overflow-visible lg:overflow-hidden pb-28 lg:pb-0">
        {/* LEFT SIDEBAR: TotalCreditsCard + GroupedCurriculumCategoryCard */}
        <div className="w-full lg:w-80 shrink-0 flex flex-col h-auto lg:h-full overflow-visible lg:overflow-y-auto custom-scrollbar lg:pb-6 gap-4">
          {!isInitialLoading && (
            <div className="w-full py-3 flex flex-col items-center justify-center text-center">
              <div className="flex items-baseline justify-center gap-1 leading-none">
                <span className="text-[52px] font-black font-expanded tracking-tight text-(--mtrl-sys-color-primary)">
                  {doneCreditsDisplay}
                </span>
                {totalCredits && parseFloat(totalCredits) > 0 && (
                  <span className="text-2xl font-bold text-(--mtrl-sys-color-on-surface-variant)">
                    / {totalCredits}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-semibold tracking-wider uppercase text-(--mtrl-sys-color-on-surface-variant) mt-1">
                Total credits earned
              </span>
            </div>
          )}
          {isInitialLoading ? (
            <div className="animate-pulse flex flex-col gap-[2px] w-full">
              {[...Array(5)].map((_, i) => (
                <div
                  key={i}
                  className="h-14 w-full bg-(--mtrl-sys-color-surface-container) first:rounded-t-[18px] last:rounded-b-[18px] rounded-[4px]"
                />
              ))}
            </div>
          ) : (
            <div className="flex flex-col gap-[2px] w-full">
              {categories.map((cat, idx) => {
                const active = selectedId === cat.id;
                const shape =
                  categories.length <= 1
                    ? 'rounded-[18px]'
                    : idx === 0
                      ? 'rounded-t-[18px] rounded-b-[4px]'
                      : idx === categories.length - 1
                        ? 'rounded-t-[4px] rounded-b-[18px]'
                        : 'rounded-[4px]';
                const creditInfo = resolveCategoryCredits({
                  category: cat,
                  historyCurriculum,
                  historyBaskets,
                  loadedCourses: allCourses[cat.id] || [],
                  completedCodes: completedCourseCodes,
                });
                return (
                  <button
                    key={cat.id}
                    onClick={() => handleSelectCategory(cat)}
                    className={`w-full px-4 py-3.5 ${shape} flex items-center justify-between gap-3 transition-colors cursor-pointer border-0 text-left ${
                      active
                        ? 'bg-(--mtrl-sys-color-secondary-container) text-(--mtrl-sys-color-on-secondary-container)'
                        : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface) hover:bg-(--mtrl-sys-color-surface-container-high)'
                    }`}
                  >
                    <div className="flex flex-col min-w-0 flex-1">
                      <span className="text-[14px] font-semibold leading-snug wrap-break-word whitespace-normal">
                        {cat.title}
                      </span>
                      {renderCategoryCount(cat.id)}
                    </div>
                    {creditInfo.hasValue && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-sm font-bold">
                          {creditInfo.earnedLabel ? (
                            <>
                              {creditInfo.earnedLabel}
                              {creditInfo.required > 0 && (
                                <span className="font-normal opacity-70">
                                  {' '}
                                  / {creditInfo.requiredLabel}
                                </span>
                              )}
                            </>
                          ) : (
                            creditInfo.requiredLabel
                          )}
                        </span>
                        {creditInfo.isComplete && (
                          <MtrlIcon
                            name="check"
                            className="text-[18px] text-(--mtrl-sys-color-primary)"
                          />
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* RIGHT AREA: Baskets + Grouped CurriculumCourseRow list */}
        <div
          id="curriculum-courses"
          className="flex-none lg:flex-1 flex flex-col min-w-0 h-auto lg:h-full scroll-mt-4"
        >
          <div className="w-full max-w-4xl h-auto lg:h-full overflow-visible lg:overflow-y-auto custom-scrollbar lg:pb-24 pr-1 flex flex-col gap-4">
            {!searchQuery &&
              selectedId &&
              categories.find((c) => c.id === selectedId) && (
                <h2 className="px-1 text-base font-bold font-expanded text-(--mtrl-sys-color-on-surface) shrink-0">
                  {categories.find((c) => c.id === selectedId)?.title}
                </h2>
              )}
            {/* Sub-Tabs (Baskets) */}
            {availableBaskets.length > 1 && (
              <div className="sticky top-0 z-30 bg-(--mtrl-sys-color-surface) py-1.5 pb-2 w-full overflow-x-auto custom-scrollbar shrink-0">
                <MtrlButtonGroup
                  ariaLabel="Curriculum baskets"
                  size="s"
                  variant="tonal"
                  options={availableBaskets.map((basket) => ({
                    value: basket,
                    label: basket,
                    text: basket,
                  }))}
                  value={activeBasket || availableBaskets[0]}
                  onChange={setSelectedBasket}
                />
              </div>
            )}

            {basketStatus && (
              <div
                className={`flex items-center justify-between px-4 py-3 rounded-2xl transition-colors ${
                  basketStatus.isFinished
                    ? 'bg-(--att-safe-container) text-(--att-safe)'
                    : 'bg-(--mtrl-sys-color-surface-container) text-(--mtrl-sys-color-on-surface)'
                }`}
              >
                <span className="text-xs font-semibold text-(--mtrl-sys-color-on-surface-variant)">
                  Basket credits
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold">
                    {basketStatus.completed}{' '}
                    <span className="font-normal opacity-70">
                      / {basketStatus.max}
                    </span>
                  </span>
                  {basketStatus.isFinished && (
                    <MtrlIcon name="check_circle" className="text-[18px]" />
                  )}
                </div>
              </div>
            )}

            <div className="w-full pb-20">
              {loadingCourses ? (
                <div className="flex flex-col gap-[2px]">
                  {[...Array(6)].map((_, i) => (
                    <div
                      key={i}
                      className="h-16 w-full bg-(--mtrl-sys-color-surface-container) first:rounded-t-[18px] last:rounded-b-[18px] rounded-[4px] animate-pulse"
                    />
                  ))}
                </div>
              ) : !searchQuery && selectedCategoryStatus === 'failed' ? (
                <div className="mt-10">
                  <EmptyState
                    msg="Couldn't load courses for this category"
                    icon={() => (
                      <MtrlIcon name="error" className="text-[40px]" />
                    )}
                    subMsg={
                      <MtrlButton
                        variant="filled"
                        size="s"
                        text="Retry"
                        onClick={() => selectedId && retryCategory(selectedId)}
                      />
                    }
                  />
                </div>
              ) : filteredCourses.length === 0 ? (
                <div className="mt-10">
                  <EmptyState
                    msg={
                      !searchQuery && selectedCategoryStatus === 'empty'
                        ? 'No courses available'
                        : selectedCategoryStatus === 'hidden-completed'
                          ? 'Completed courses hidden'
                          : hideCompleted
                            ? 'No uncompleted courses found in this basket'
                            : 'No matching courses'
                    }
                    icon={() => (
                      <MtrlIcon name="search" className="text-[40px]" />
                    )}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-[2px]">
                  {filteredCourses.map((c, idx) => {
                    const shape =
                      filteredCourses.length <= 1
                        ? 'rounded-[18px]'
                        : idx === 0
                          ? 'rounded-t-[18px] rounded-b-[4px]'
                          : idx === filteredCourses.length - 1
                            ? 'rounded-t-[4px] rounded-b-[18px]'
                            : 'rounded-[4px]';
                    const cleanCredits = String(c.credits || '').replace(
                      /\.0$/,
                      '',
                    );
                    return (
                      <div
                        key={c.code}
                        onClick={() => network.downloadSyllabus(c.code)}
                        className={`group flex items-center justify-between gap-4 px-4 py-3.5 bg-(--mtrl-sys-color-surface-container) ${shape} hover:bg-(--mtrl-sys-color-surface-container-high) transition-colors cursor-pointer`}
                      >
                        <div className="flex flex-col min-w-0 flex-1 gap-1">
                          <h3 className="text-[15px] font-medium text-(--mtrl-sys-color-on-surface) leading-snug group-hover:text-(--mtrl-sys-color-primary) transition-colors">
                            {c.title}
                          </h3>
                          <div className="flex items-center gap-2 flex-wrap text-[11px] text-(--mtrl-sys-color-on-surface-variant)">
                            <span>{c.code}</span>
                            <CourseTypeBadge type={c.type} />
                            {c.isCompleted && (
                              <MtrlIcon
                                name="check"
                                className="text-[16px] text-(--att-safe)"
                              />
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {cleanCredits && (
                            <span className="text-lg font-black text-(--mtrl-sys-color-on-surface-variant)">
                              {cleanCredits}
                            </span>
                          )}
                          <MtrlIcon
                            name="download"
                            className="hidden lg:inline text-[18px] text-(--mtrl-sys-color-on-surface-variant) opacity-0 group-hover:opacity-100 transition-opacity"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
