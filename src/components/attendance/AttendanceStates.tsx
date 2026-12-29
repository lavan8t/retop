import { MtrlButton, MtrlIcon } from '../mtrl';

export const AttendanceLoading = () => (
  <div
    className="h-full w-full bg-(--mtrl-sys-color-surface) flex overflow-hidden"
    aria-busy="true"
  >
    <div className="hidden lg:flex flex-1 h-full">
      <div className="w-2/5 shrink-0 flex flex-col gap-2 px-6 pt-4">
        <div className="h-10 w-2/3 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse" />
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-20 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse"
          />
        ))}
      </div>
      <div className="flex-1 flex flex-col gap-4 px-8 pt-4 border-l border-(--mtrl-sys-color-outline-variant)/40">
        <div className="h-8 w-1/2 rounded-xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse" />
        <div className="h-48 w-full rounded-3xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse" />
        <div className="h-24 w-full rounded-3xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse" />
      </div>
    </div>
    <div className="lg:hidden flex-1 flex flex-col gap-2 px-4 pt-4">
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          className="h-20 rounded-2xl bg-(--mtrl-sys-color-surface-container-high) animate-pulse"
        />
      ))}
    </div>
  </div>
);

export const AttendanceEmpty = () => (
  <div className="h-full w-full flex items-center justify-center p-6 bg-(--mtrl-sys-color-surface)">
    <div className="mtrl-card mtrl-card--filled max-w-sm w-full rounded-3xl">
      <div className="flex flex-col items-center gap-3 px-6 py-8 text-center">
        <MtrlIcon
          name="school"
          className="text-[48px] text-(--mtrl-sys-color-on-surface-variant) opacity-50"
        />
        <p className="text-base font-bold text-(--mtrl-sys-color-on-surface)">
          No attendance data
        </p>
        <p className="text-sm text-(--mtrl-sys-color-on-surface-variant)">
          Attendance is not available for the selected semester.
        </p>
      </div>
    </div>
  </div>
);

export const AttendanceError = ({ onRetry }: { onRetry: () => void }) => (
  <div
    role="alert"
    className="h-full w-full flex items-center justify-center p-6 bg-(--mtrl-sys-color-surface)"
  >
    <div className="flex flex-col items-center gap-3 rounded-3xl bg-(--att-danger-container) text-(--att-danger) px-6 py-6 text-center max-w-sm">
      <MtrlIcon name="error" className="text-[32px]" />
      <p className="font-bold">Couldn’t load attendance</p>
      <p className="text-sm">Check your connection and try again.</p>
      <MtrlButton variant="tonal" text="Retry" onClick={onRetry} />
    </div>
  </div>
);
