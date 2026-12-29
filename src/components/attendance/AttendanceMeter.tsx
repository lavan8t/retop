import React, { useState } from 'react';
import { useCourseAttendanceForecast } from '../../hooks/useCourseAttendanceForecast';
import { MtrlIcon } from '../mtrl';

interface AttendanceMeterProps {
  courseCode: string;
}

export const AttendanceMeter: React.FC<AttendanceMeterProps> = ({
  courseCode,
}) => {
  const forecast = useCourseAttendanceForecast(courseCode);
  const [isOpen, setIsOpen] = useState(false);

  if (!forecast) return null;

  const {
    status,
    safeSkips,
    requiredToPass,
    classesNeededBeforeExam,
    futureScheduledClasses,
    examName,
  } = forecast;

  let accentColor = 'text-(--att-safe)';
  let copy = `Safe! Can skip ${safeSkips} class${safeSkips !== 1 ? 'es' : ''}.`;

  if (status === 'WARNING') {
    accentColor = 'text-(--att-warn)';
    copy = `Caution! Only ${safeSkips} safe skip${safeSkips !== 1 ? 's' : ''} left.`;
  } else if (status === 'CRITICAL') {
    accentColor = 'text-(--att-danger)';
    copy =
      safeSkips === 0
        ? `Must attend ${classesNeededBeforeExam || requiredToPass} class${
            (classesNeededBeforeExam || requiredToPass) !== 1 ? 'es' : ''
          } before ${examName || 'exams'}.`
        : `Attend ${requiredToPass} class${requiredToPass !== 1 ? 'es' : ''} to reach 75%.`;
  }

  return (
    <div className="flex flex-col items-center mt-2 w-full">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center gap-2 group outline-none cursor-pointer bg-transparent border-0"
      >
        <span className={`text-center font-bold text-sm ${accentColor}`}>
          {copy}
        </span>
        <MtrlIcon
          name="keyboard_arrow_down"
          className={`text-[18px] ${accentColor} transition-transform duration-fast ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="mt-3 p-4 bg-(--mtrl-sys-color-surface-container) rounded-2xl w-full max-w-sm border-0 flex flex-col gap-3">
          <p className="text-[11px] text-center text-(--mtrl-sys-color-on-surface-variant) font-bold uppercase tracking-wider">
            {futureScheduledClasses > 0
              ? `${futureScheduledClasses} classes remaining before ${
                  examName || 'Exams'
                }`
              : `Semester Schedule`}
          </p>

          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-(--mtrl-sys-color-outline-variant)/40">
            <div className="flex flex-col items-center">
              <span className="text-[9px] uppercase font-bold text-(--mtrl-sys-color-on-surface-variant) tracking-wider mb-0.5">
                Classes Left
              </span>
              <span className="text-xl font-black text-(--mtrl-sys-color-on-surface)">
                {futureScheduledClasses}
              </span>
            </div>

            <div className="flex flex-col items-center border-x border-(--mtrl-sys-color-outline-variant)/40">
              <span className="text-[9px] uppercase font-bold text-(--mtrl-sys-color-on-surface-variant) tracking-wider mb-0.5">
                Safe Skips
              </span>
              <span className="text-xl font-black text-(--att-safe)">
                {safeSkips}
              </span>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[9px] uppercase font-bold text-(--mtrl-sys-color-on-surface-variant) tracking-wider mb-0.5">
                Needed @ 75%
              </span>
              <span className="text-xl font-black text-(--att-warn)">
                {classesNeededBeforeExam}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
