import React from 'react';

export interface ColorOption {
  id: string;
  hex: string;
  label: string;
}

export const ColorCirclePicker: React.FC<{
  colors: ColorOption[];
  value: string;
  onChange: (id: string) => void;
  label: string;
}> = ({ colors, value, onChange, label }) => (
  <div
    role="radiogroup"
    aria-label={label}
    className="flex flex-wrap items-center gap-2"
  >
    {colors.map((color) => {
      const selected = value === color.id;
      return (
        <button
          key={color.id}
          type="button"
          role="radio"
          aria-checked={selected}
          aria-label={color.label}
          title={color.label}
          onClick={(e) => {
            e.stopPropagation();
            onChange(color.id);
          }}
          className={`w-8 h-8 rounded-full border-0 cursor-pointer transition-transform active:scale-95 outline-none focus-visible:ring-2 focus-visible:ring-(--mtrl-sys-color-primary) focus-visible:ring-offset-2 ${
            selected
              ? 'ring-[3px] ring-(--mtrl-sys-color-on-surface) ring-offset-2 ring-offset-(--mtrl-sys-color-surface-container)'
              : 'hover:scale-105'
          }`}
          style={{ backgroundColor: color.hex }}
        />
      );
    })}
  </div>
);
