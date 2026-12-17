import React, { useMemo } from 'react';
import {
  Campaign,
  OpenInNew,
  Download,
} from '@nine-thirty-five/material-symbols-react/rounded/700/filled';
import { SpotlightCategoryGroup, SpotlightLinkItem } from '../../types/vtop';
import { Card } from '../ui/Card';
import { currentCampus } from '../../utils/campus';
import { getVtopBaseUrl } from '../../utils/vtopClient';
import { HOME_LIST_STYLE } from './m3eListStyles';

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

  // AP links only resolve on the AP origin; other campuses keep the Vellore base.
  const base =
    currentCampus() === 'vitap'
      ? getVtopBaseUrl('vitap')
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

  // Compact Mobile Widget Mode
  if (isMobileWidget) {
    return (
      <Card
        className={`w-full bg-(--md-sys-color-surface-container) rounded-3xl flex flex-col relative z-30 overflow-hidden transition-all ${className}`}
      >
        {/* Widget Header */}
        <div className="px-5 pt-4 pb-2 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2">
            <Campaign className="w-4 h-4 text-(--md-sys-color-primary)" />
            <span className="text-xs font-expanded font-semibold uppercase tracking-wide text-(--text-muted) leading-none">
              Spotlight ({items.length})
            </span>
          </div>
        </div>

        {/* Items List */}
        <m3e-list
          variant="segmented"
          style={HOME_LIST_STYLE}
          className="p-3 max-h-75 overflow-y-auto custom-scrollbar"
        >
          {items.map((item, idx) => (
            <m3e-list-action
              key={idx}
              onClick={() => handleLinkClick(item)}
              className="active:scale-[0.99]"
            >
              <span className="text-xs font-medium text-(--text-main) line-clamp-2 leading-snug">
                {item.title}
              </span>
              <span
                slot="trailing"
                className="shrink-0 text-(--text-muted) pl-1"
              >
                {item.isDownload ? (
                  <Download className="w-4 h-4 text-(--accent-base)" />
                ) : (
                  <OpenInNew className="w-4 h-4 text-(--accent-base)" />
                )}
              </span>
            </m3e-list-action>
          ))}
        </m3e-list>
      </Card>
    );
  }

  // Clean borderless M3E section below timeline matching RETOP Desktop
  return (
    <div className={`w-full flex flex-col gap-2.5 relative pt-2 ${className}`}>
      <div className="flex items-center justify-between px-1">
        <span className="font-expanded font-semibold text-xs uppercase tracking-wider text-(--md-sys-color-on-surface-variant)">
          Spotlight
        </span>
        <span className="text-[11px] font-medium text-(--md-sys-color-on-surface-variant) tabular-nums">
          {items.length}
        </span>
      </div>
      <m3e-list
        variant="segmented"
        style={HOME_LIST_STYLE}
        className="rounded-2xl overflow-hidden"
      >
        {items.map((item: SpotlightLinkItem, idx: number) => (
          <m3e-list-action
            key={idx}
            onClick={() => handleLinkClick(item)}
            className="group"
          >
            <span className="text-xs md:text-sm font-medium text-(--text-main) group-hover:text-(--md-sys-color-primary) transition-colors wrap-break-words">
              {item.title}
            </span>

            <span
              slot="trailing"
              className="shrink-0 text-(--text-muted) group-hover:text-(--md-sys-color-primary) transition-colors"
            >
              {item.isDownload ? (
                <Download className="w-4 h-4" />
              ) : (
                <OpenInNew className="w-4 h-4" />
              )}
            </span>
          </m3e-list-action>
        ))}
      </m3e-list>
    </div>
  );
};
