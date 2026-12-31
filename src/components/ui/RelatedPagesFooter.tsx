import React from 'react';
import { MtrlIcon } from '../mtrl';

export interface RelatedPageLink {
  label: string;
  icon: string;
  onClick: () => void;
}

/**
 * Minimal "Related pages" footer matching retop-app's RelatedPagesFooter.kt:
 * sits directly on the page surface with icon + title links to adjacent pages.
 */
export const RelatedPagesFooter: React.FC<{
  links: RelatedPageLink[];
  className?: string;
}> = ({ links, className = '' }) => {
  if (links.length === 0) return null;

  return (
    <nav
      aria-label="Related pages"
      className={`mt-6 pt-4 border-t border-(--mtrl-sys-color-outline-variant)/40 flex flex-col gap-2 ${className}`}
    >
      <span className="px-1 text-xs font-medium text-(--mtrl-sys-color-on-surface-variant)">
        Related pages
      </span>
      <div className="flex flex-wrap gap-1.5">
        {links.map((link) => (
          <button
            key={link.label}
            type="button"
            onClick={link.onClick}
            className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-(--mtrl-sys-color-on-surface) bg-transparent hover:bg-(--mtrl-sys-color-surface-container-high) transition-colors cursor-pointer border-0 outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary)"
          >
            <MtrlIcon
              name={link.icon}
              className="text-[18px] text-(--mtrl-sys-color-on-surface-variant)"
            />
            <span>{link.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
};
