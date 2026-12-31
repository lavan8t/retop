import React, { useState, useEffect, useMemo } from 'react';
import { VTOPNetwork } from '../utils/network';
import { refreshEventFor } from '../utils/routes';
import { parseMarksSemesters, parseStudentMarks } from '../parsers/marks';
import { CourseMarks, QuickLink } from '../types/vtop';
import {
  groupMarksByCourse,
  type MarksCourseGroup,
} from '../utils/marksSummary';
import { EmptyState } from '../components/EmptyState';
import { MarksCourseCard } from '../components/marks/MarksCourseCard';
import { MtrlIcon } from '../components/mtrl';
import { RelatedPagesFooter } from '../components/ui/RelatedPagesFooter';

import { useDataStore } from '../store/dataStore';
import { OfflineNotSynced } from '../components/ui/OfflineNotSynced';

interface MarksPageProps {
  network: VTOPNetwork;
  semesters: { id: string; label: string; isLatest?: boolean }[];
  setSemesters: (
    sems: { id: string; label: string; isLatest?: boolean }[],
  ) => void;
  selectedSem: string;
  setSelectedSem: (sem: string) => void;
  searchQuery: string;
  onNavigate?: (link: QuickLink) => void;
}

const RELATED_MARKS_LINKS: { label: string; icon: string; link: QuickLink }[] =
  [
    {
      label: 'Grades',
      icon: 'bar_chart_4_bars',
      link: {
        title: 'Grades View',
        url: 'studentGradeView',
        category: 'Examinations',
      },
    },
    {
      label: 'Exam Schedule',
      icon: 'history_edu',
      link: {
        title: 'Exam Schedule',
        url: 'studExamSchedule',
        category: 'Examinations',
      },
    },
    {
      label: 'Assignments',
      icon: 'assignment',
      link: {
        title: 'Digital Assignments',
        url: 'studentDA',
        category: 'Academics',
      },
    },
    {
      label: 'Course Page',
      icon: 'book_4',
      link: {
        title: 'Course Page Consolidated',
        url: 'studentCoursePage',
        category: 'Academics',
      },
    },
  ];

const latestSemId = (sems: { id: string; isLatest?: boolean }[]): string =>
  sems.find((s) => s.isLatest)?.id ?? sems[0]?.id ?? '';

export const MarksPage: React.FC<MarksPageProps> = ({
  network,
  semesters,
  setSemesters,
  selectedSem,
  setSelectedSem,
  searchQuery,
  onNavigate,
}) => {
  const [loading, setLoading] = useState(true);
  const [marksData, setMarksData] = useState<CourseMarks[]>([]);
  const [fetchingMarks, setFetchingMarks] = useState(false);
  const [offlineMiss, setOfflineMiss] = useState(false);
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    const init = async () => {
      if (semesters.length > 0) {
        if (!selectedSem || !semesters.some((s) => s.id === selectedSem)) {
          setSelectedSem(latestSemId(semesters));
        }
        setLoading(false);
        return;
      }
      if (useDataStore.getState().status === 'Demo Mode Active') {
        setSemesters([
          { id: 'demo', label: 'Fall Semester 2026-27', isLatest: true },
        ]);
        setSelectedSem('demo');
        setLoading(false);
        return;
      }
      try {
        const html = await network.getMarksView();
        const sems =
          typeof html === 'string' ? parseMarksSemesters(html) : html;
        let dropdownSems = (Array.isArray(sems) ? sems : []).map((s: any) => ({
          id: s.id,
          label: s.label,
          isLatest: s.isLatest,
        }));

        // Fallback: If marks page select is empty or pending, fallback to timetable semesters
        if (dropdownSems.length === 0) {
          const ttSems = useDataStore.getState().ttSemesters;
          if (ttSems && ttSems.length > 0) {
            dropdownSems = ttSems;
          }
        }

        setSemesters(dropdownSems);
        if (
          dropdownSems.length > 0 &&
          (!selectedSem || !dropdownSems.some((s) => s.id === selectedSem))
        ) {
          setSelectedSem(latestSemId(dropdownSems));
        }
      } catch (e) {
        if (
          e instanceof globalThis.Error &&
          e.message === 'OFFLINE_CACHE_MISS'
        ) {
          setOfflineMiss(true);
        } else {
          console.error(e);
        }
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [network, semesters, selectedSem, setSelectedSem, setSemesters]);

  useEffect(() => {
    if (!selectedSem) return;
    if (semesters.length > 0 && !semesters.some((s) => s.id === selectedSem)) {
      return;
    }
    let cancelled = false;
    let requestId = 0;
    const fetchMarks = async () => {
      const currentRequest = ++requestId;
      const isCurrent = () => !cancelled && currentRequest === requestId;
      setFetchingMarks(true);
      setMarksData([]);

      if (useDataStore.getState().status === 'Demo Mode Active') {
        if (!isCurrent()) return;
        setMarksData([
          {
            classNumber: '123',
            code: 'CSE1001',
            title: 'Problem Solving and Programming',
            type: 'TH',
            credits: '3',
            faculty: 'Dr. Demo',
            slot: 'A1',
            assessments: [
              {
                title: 'CAT 1',
                maxMark: '50',
                weightage: '15',
                status: 'Attended',
                scoredMark: '45',
                scoredPercentage: '13.5',
              },
            ],
          },
        ]);
        setFetchingMarks(false);
        return;
      }

      try {
        const latestId = latestSemId(semesters);
        const isPastSemester = Boolean(latestId && selectedSem !== latestId);
        const html = await network.getStudentMarks(
          selectedSem,
          false,
          isPastSemester,
        );
        const parsedMarks =
          typeof html === 'string' ? parseStudentMarks(html) : html;
        if (!isCurrent()) return;
        setMarksData(Array.isArray(parsedMarks) ? parsedMarks : []);
        setOfflineMiss(false);
      } catch (e) {
        if (!isCurrent()) return;
        if (
          e instanceof globalThis.Error &&
          e.message === 'OFFLINE_CACHE_MISS'
        ) {
          setOfflineMiss(true);
        } else {
          console.error(e);
        }
      } finally {
        if (isCurrent()) setFetchingMarks(false);
      }
    };
    fetchMarks();

    const handleRefresh = () => {
      fetchMarks();
    };
    const event = refreshEventFor('marks');
    window.addEventListener(event, handleRefresh);
    return () => {
      cancelled = true;
      window.removeEventListener(event, handleRefresh);
    };
  }, [selectedSem, network, semesters]);

  const courseGroups = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = query
      ? marksData.filter(
          (course) =>
            course.title.toLowerCase().includes(query) ||
            course.code.toLowerCase().includes(query),
        )
      : marksData;
    return groupMarksByCourse(filtered);
  }, [marksData, searchQuery]);

  useEffect(() => {
    setExpandedKeys(new Set());
  }, [selectedSem]);

  if (offlineMiss) {
    return (
      <div className="h-full pb-32 md:pb-12">
        <OfflineNotSynced pageName="Marks" />
      </div>
    );
  }

  const toggleCourse = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderGroupColumn = (groups: MarksCourseGroup[]) => (
    <div className="flex flex-col gap-2.5 min-w-0">
      {groups.map((group) => (
        <div key={group.code} className="flex flex-col gap-[2px] min-w-0">
          {group.courses.map((course, idx) => {
            const key = `${course.code}-${course.type}`;
            return (
              <MarksCourseCard
                key={key}
                course={course}
                isExpanded={expandedKeys.has(key)}
                isFirst={idx === 0}
                isLast={idx === group.courses.length - 1}
                onToggle={() => toggleCourse(key)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );

  // Split whole theory/lab groups into two columns balanced by course count.
  const totalCourses = courseGroups.reduce(
    (sum, g) => sum + g.courses.length,
    0,
  );
  let running = 0;
  let splitGroupIdx = courseGroups.length;
  let bestDiff = Infinity;
  for (let i = 0; i < courseGroups.length; i++) {
    running += courseGroups[i].courses.length;
    const diff = Math.abs(totalCourses - 2 * running);
    if (diff < bestDiff) {
      bestDiff = diff;
      splitGroupIdx = i + 1;
    }
  }
  const leftGroups = courseGroups.slice(0, splitGroupIdx);
  const rightGroups = courseGroups.slice(splitGroupIdx);

  const isLoading = (loading || fetchingMarks) && marksData.length === 0;
  const relatedLinks = onNavigate
    ? RELATED_MARKS_LINKS.map((item) => ({
        label: item.label,
        icon: item.icon,
        onClick: () => onNavigate(item.link),
      }))
    : [];

  return (
    <div className="h-full flex flex-col bg-transparent text-(--mtrl-sys-color-on-surface) overflow-hidden">
      <div className="flex-1 overflow-y-auto custom-scrollbar px-6 lg:px-8 pt-4 pb-16">
        <div
          className={`mx-auto w-full ${courseGroups.length === 1 ? 'max-w-2xl' : 'max-w-5xl'}`}
        >
          {isLoading ? (
            <div
              className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start animate-pulse"
              role="status"
              aria-busy="true"
              aria-label="Loading marks"
            >
              {[0, 1].map((col) => (
                <div key={col} className="flex flex-col gap-2.5">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-[58px] rounded-[18px] bg-(--mtrl-sys-color-surface-container-high)"
                    />
                  ))}
                </div>
              ))}
            </div>
          ) : courseGroups.length === 0 ? (
            <EmptyState
              msg="No marks found"
              subMsg="Marks for the selected semester are not available yet."
              icon={() => (
                <MtrlIcon name="query_stats" className="text-[40px]" />
              )}
            />
          ) : rightGroups.length === 0 ? (
            renderGroupColumn(leftGroups)
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
              {renderGroupColumn(leftGroups)}
              {renderGroupColumn(rightGroups)}
            </div>
          )}

          {relatedLinks.length > 0 && (
            <RelatedPagesFooter links={relatedLinks} />
          )}
        </div>
      </div>
    </div>
  );
};
