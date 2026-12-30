import React, { useEffect, useRef, useState } from 'react';
import { createMenu, type MenuComponent, type MenuItem } from 'material';
import { ensureMtrlSetup, MtrlIcon, mtrlIconMarkup } from '../mtrl';
import type { GradeCourse } from '../../types/vtop';
import { Badge, CourseTypeBadge } from '../ui/Badge';
import { gradeSpectrumTextVar, normalizeGrade } from './gradeLogic';

const GRADE_OPTIONS = ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'N'];
const NGCR_OPTIONS = ['P', 'F', 'N'];

interface GradeCourseRowProps {
  course: GradeCourse;
  currentGrade: string;
  isPredicted: boolean;
  expanded: boolean;
  onToggle: (el?: HTMLButtonElement) => void;
  buttonId: string;
  panelId: string;
  shapeClass?: string;
  /** When provided, shows the dark pill badge selector (empty until user picks a grade). */
  onGradeChange?: (grade: string) => void;
  children?: React.ReactNode;
}

/**
 * Grouped course grade row matching retop-app's GradeCourseCardShell:
 * title on top, plain code + dark type pill (TH/LO/SS) below, bare credits,
 * and either an empty-first dark pill backed by material's createMenu
 * (ongoing/ungraded courses) or a bare colored grade letter (final published).
 */
export const GradeCourseRow: React.FC<GradeCourseRowProps> = ({
  course,
  currentGrade,
  isPredicted,
  expanded,
  onToggle,
  buttonId,
  panelId,
  shapeClass = '',
  onGradeChange,
  children,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const pillBtnRef = useRef<HTMLButtonElement>(null);
  const rowBtnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<MenuComponent | null>(null);
  const onGradeChangeRef = useRef(onGradeChange);
  onGradeChangeRef.current = onGradeChange;

  const rawCredits = parseFloat(course.c || course.credits || '0');
  const credits =
    Number.isFinite(rawCredits) && rawCredits > 0
      ? rawCredits % 1 === 0
        ? String(rawCredits)
        : rawCredits.toFixed(1).replace(/\.0$/, '')
      : '';

  const normalized = normalizeGrade(currentGrade);
  const hasGrade = normalized !== '-';
  const isNgcr = Boolean(course.notIncludedInGpa);
  const options = isNgcr ? NGCR_OPTIONS : GRADE_OPTIONS;
  const showPill = Boolean(onGradeChange || isPredicted);

  useEffect(() => {
    return () => {
      menuRef.current?.destroy?.();
      menuRef.current = null;
    };
  }, []);

  const openGradeMenu = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    const trigger = pillBtnRef.current;
    if (!trigger || !onGradeChangeRef.current) return;

    if (menuOpen && menuRef.current) {
      menuRef.current.close();
      return;
    }

    ensureMtrlSetup();
    menuRef.current?.destroy?.();

    const items: MenuItem[] = [];
    if (hasGrade) {
      items.push({
        id: '__clear__',
        text: 'Clear',
        icon: mtrlIconMarkup('close'),
      });
    }
    for (const g of options) {
      items.push({
        id: g,
        text: `Grade ${g}`,
        trailingIcon:
          hasGrade && normalized === g ? mtrlIconMarkup('check') : undefined,
      });
    }

    const menu = createMenu({
      opener: trigger,
      items,
      position: 'bottom-end',
      layer: 'top',
      variant: 'vertical',
      closeOnSelect: true,
      on: {
        select: (ev) => {
          if (ev.itemId === '__clear__') {
            onGradeChangeRef.current?.('');
          } else if (ev.itemId) {
            onGradeChangeRef.current?.(ev.itemId);
          }
        },
        close: () => {
          setMenuOpen(false);
        },
      },
    });
    menuRef.current = menu;
    setMenuOpen(true);
    menu.open();
  };

  const handlePillKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!onGradeChange) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      e.stopPropagation();
      const idx = hasGrade ? options.indexOf(normalized) : -1;
      const nextIdx =
        e.key === 'ArrowDown'
          ? Math.min(options.length - 1, idx + 1)
          : idx <= 0
            ? 0
            : idx - 1;
      onGradeChange(options[nextIdx]);
    }
  };

  return (
    <div className="relative flex flex-col">
      <div
        className={`flex w-full items-center gap-2 pl-3.5 pr-2 py-2.5 bg-(--mtrl-sys-color-surface-container-high) hover:bg-(--mtrl-sys-color-surface-container-highest) active:scale-[0.99] transition-[transform,background-color] duration-150 ${shapeClass}`}
      >
        <button
          ref={rowBtnRef}
          id={buttonId}
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={(e) => onToggle(e.currentTarget)}
          className="min-w-0 flex-1 flex flex-col items-start gap-0.5 text-left border-0 bg-transparent p-0 cursor-pointer outline-none rounded-lg focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary)"
        >
          <span
            className={`line-clamp-2 text-[15px] font-semibold leading-snug ${
              isNgcr
                ? 'text-(--mtrl-sys-color-on-surface)/65'
                : 'text-(--mtrl-sys-color-on-surface)'
            }`}
          >
            {course.title}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[11px] font-medium ${
                isNgcr
                  ? 'text-(--mtrl-sys-color-on-surface-variant)/70'
                  : 'text-(--mtrl-sys-color-on-surface-variant)'
              }`}
            >
              {course.code}
            </span>
            <CourseTypeBadge type={course.type} />
            {isNgcr && <Badge tone="muted">Ngcr</Badge>}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {credits && (
            <span
              className={`w-8 text-right text-[15px] font-extrabold ${
                isNgcr
                  ? 'text-(--mtrl-sys-color-on-surface-variant)/50'
                  : 'text-(--mtrl-sys-color-on-surface-variant)'
              }`}
            >
              {credits}
            </span>
          )}

          <div className="flex w-[56px] shrink-0 items-center justify-center">
            {expanded ? (
              <span className="inline-flex w-11 h-9 items-center justify-center text-(--mtrl-sys-color-on-surface-variant)">
                <MtrlIcon name="close" className="text-[20px]" />
              </span>
            ) : showPill && onGradeChange ? (
              <button
                ref={pillBtnRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={
                  hasGrade
                    ? `Predicted grade ${normalized} for ${course.title}`
                    : `Select predicted grade for ${course.title}`
                }
                onClick={openGradeMenu}
                onKeyDown={handlePillKeyDown}
                className="inline-flex w-[56px] h-[34px] items-center justify-center gap-0.5 rounded-full bg-(--mtrl-sys-color-surface) border border-(--mtrl-sys-color-outline-variant)/65 pl-2.5 pr-1 cursor-pointer outline-none active:scale-95 focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) hover:border-(--mtrl-sys-color-primary) transition-[transform,border-color,background-color] duration-150"
              >
                <span
                  className="min-w-[14px] text-center text-[16px] font-bold leading-none"
                  style={
                    hasGrade
                      ? { color: gradeSpectrumTextVar(normalized) }
                      : undefined
                  }
                >
                  {hasGrade ? normalized : ''}
                </span>
                <MtrlIcon
                  name="arrow_drop_down"
                  className="text-[16px] text-(--mtrl-sys-color-on-surface-variant)"
                />
              </button>
            ) : (
              <button
                type="button"
                tabIndex={-1}
                aria-hidden="true"
                onClick={() => onToggle(rowBtnRef.current ?? undefined)}
                className={`inline-flex items-center justify-center border-0 bg-transparent cursor-pointer ${
                  showPill
                    ? 'w-[56px] h-[34px] rounded-full bg-(--mtrl-sys-color-surface) px-3 text-[16px] font-bold leading-none'
                    : 'w-[56px] h-9 text-[28px] font-extrabold leading-none'
                }`}
                style={
                  hasGrade
                    ? { color: gradeSpectrumTextVar(normalized) }
                    : undefined
                }
              >
                {hasGrade ? normalized : ''}
              </button>
            )}
          </div>
        </div>
      </div>

      <div
        id={panelId}
        role="region"
        aria-labelledby={buttonId}
        hidden={!expanded}
      >
        {children}
      </div>
    </div>
  );
};
