import React from 'react';

/** Grouped Material 3 settings rows: 2px segment gaps, rounded outer/inner corners. */
export const SettingTopicList = ({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) => (
  <section className="flex flex-col gap-2">
    <h3 className="font-expanded font-semibold text-base text-(--mtrl-sys-color-on-surface)">
      {title}
    </h3>
    <div className="retop-settings-list flex flex-col gap-[2px] w-full rounded-2xl">
      {children}
    </div>
  </section>
);
