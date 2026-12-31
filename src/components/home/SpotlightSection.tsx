import React, { useMemo } from 'react';
import { SpotlightCategoryGroup, SpotlightLinkItem } from '../../types/vtop';
import { Card } from '../ui/Card';
import { currentCampus } from '../../utils/campus';
import { getVtopBaseUrl } from '../../utils/vtopClient';
import { MtrlIcon } from '../mtrl';

interface SpotlightSectionProps {
  spotlightCategories: SpotlightCategoryGroup[];
  isMobileWidget?: boolean;
  className?: string;
}

export const SpotlightSection: React.FC<SpotlightSectionProps> = ({
  spotlightCategories,
  isMobileWidget = false,
  className = '',
}) => {
  const items = useMemo(() => {
    if (!spotlightCategories || spotlightCategories.length === 0) return [];
    return spotlightCategories.flatMap((g) => g.items || []);
  }, [spotlightCategories]);

  if (
    !spotlightCategories ||
    spotlightCategories.length === 0 ||
    items.length === 0
  ) {
    return null;
  }

  // Keep links scoped to the active campus origin.
  const campus = currentCampus();
  const base =
    campus === 'vitap' || campus === 'bhopal' || campus === 'chennai'
      ? getVtopBaseUrl(campus)
      : 'https://vtop.vit.ac.in';

  const handleLinkClick = (item: SpotlightLinkItem) => {
    if (item.downloadId) {
      const downloadUrl = item.downloadId.startsWith('http')
        ? item.downloadId
        : `${base}/vtop/${item.downloadId}`;
      window.open(downloadUrl, '_blank');
    } else if (item.url) {
      const targetUrl = item.url.startsWith('http')
        ? item.url
        : `${base}/vtop/${item.url}`;
      window.open(targetUrl, '_blank');
    }
  };

  if (isMobileWidget) {
    return (
      <Card
        className={`w-full bg-(--mtrl-sys-color-surface-container) rounded-3xl flex flex-col relative z-30 overflow-hidden transition-all ${className}`}
      >
        <div className="px-5 pt-4 pb-2 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <MtrlIcon
              name="campaign"
              filled
              className="text-[18px] text-(--mtrl-sys-color-primary)"
            />
            <span className="text-xs font-expanded font-semibold uppercase tracking-wide text-(--mtrl-sys-color-on-surface-variant) leading-none">
              Spotlight
            </span>
          </div>
        </div>

        <ul className="mtrl-list mtrl-list--segmented mtrl-list--tone-surface-container flex flex-col gap-[2px] p-3 max-h-75 overflow-y-auto custom-scrollbar list-none m-0">
          {items.map((item, idx) => (
            <li key={idx}>
              <button
                type="button"
                onClick={() => handleLinkClick(item)}
                className="mtrl-list__item retop-home-row w-full flex items-center justify-between gap-2 px-3 py-2 bg-(--mtrl-sys-color-surface-container-low) hover:bg-(--mtrl-sys-color-surface-container-high) text-left cursor-pointer border-0 active:scale-[0.99] transition-colors"
              >
                <span className="text-xs font-medium text-(--mtrl-sys-color-on-surface) line-clamp-2 leading-snug">
                  {item.title}
                </span>
                <span className="shrink-0 text-(--mtrl-sys-color-primary) pl-1">
                  <MtrlIcon
                    name={item.isDownload ? 'download' : 'open_in_new'}
                    className="text-[16px]"
                  />
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  return (
    <div className={`w-full flex flex-col gap-3 relative mb-4 ${className}`}>
      <div className="flex items-center justify-between">
        <span className="font-expanded font-medium text-xs md:text-sm uppercase tracking-wide text-(--mtrl-sys-color-on-surface)">
          Spotlight
        </span>
        <MtrlIcon
          name="campaign"
          filled
          className="text-[24px] text-(--mtrl-sys-color-on-surface-variant)/70 shrink-0"
        />
      </div>
      <ul className="mtrl-list mtrl-list--segmented mtrl-list--tone-surface-container flex flex-col gap-[2px] rounded-2xl overflow-hidden pt-1 pr-1 list-none m-0 p-0">
        {items.map((item: SpotlightLinkItem, idx: number) => (
          <li key={idx}>
            <button
              type="button"
              onClick={() => handleLinkClick(item)}
              className="mtrl-list__item retop-home-row group w-full flex items-center justify-between gap-2 px-3 py-2 bg-(--mtrl-sys-color-surface-container-low) hover:bg-(--mtrl-sys-color-surface-container-high) text-left cursor-pointer border-0 transition-colors"
            >
              <span className="text-xs md:text-sm font-medium text-(--mtrl-sys-color-on-surface) group-hover:text-(--mtrl-sys-color-primary) transition-colors wrap-break-words">
                {item.title}
              </span>
              <span className="shrink-0 text-(--mtrl-sys-color-on-surface-variant) group-hover:text-(--mtrl-sys-color-primary) transition-colors">
                <MtrlIcon
                  name={item.isDownload ? 'download' : 'open_in_new'}
                  className="text-[16px]"
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
