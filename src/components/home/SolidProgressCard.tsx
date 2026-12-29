import { MtrlIcon } from '../mtrl';
import { Card } from '../ui/Card';

export const SolidProgressCard = ({ progress }: { progress: number }) => (
  <Card
    clickable
    className="bg-card-cyan rounded-3xl p-5 relative overflow-hidden group flex flex-col h-full min-h-35 lg:min-h-0 select-none"
  >
    <div className="absolute -right-4 -bottom-4 opacity-[0.15] group-hover:opacity-30 transition-all duration-normal group-hover:rotate-12 group-hover:scale-110 pointer-events-none">
      <MtrlIcon
        name="trending_up"
        className="text-[112px] text-(--mtrl-sys-color-on-surface)"
      />
    </div>

    <div className="relative z-10 w-full h-full flex flex-col justify-center gap-2">
      <div className="flex justify-between items-end mb-1">
        <h3 className="text-(--text-main) font-bold font-expanded uppercase  text-xs border-b-2 border-(--border-dim) pb-1">
          Semester Progress
        </h3>
        <span className="font-black font-expanded text-2xl text-(--text-main) leading-none drop-shadow-sm">
          {progress}%
        </span>
      </div>

      <div className="w-full mt-1">
        <div className="w-full h-3 bg-(--bg-highlight) border-2 border-(--border-dim) rounded-full overflow-hidden mb-1">
          <div
            className="h-full bg-(--text-main) rounded-full opacity-80 transition-all duration-1000 ease-out delay-200"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
        <div className="flex justify-between text-[9px] font-bold font-mono text-(--text-muted) uppercase mt-1.5">
          <span>Start: Jan</span>
          <span>Target: May</span>
        </div>
      </div>
    </div>
  </Card>
);
