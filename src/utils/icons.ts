import React from 'react';
import { MtrlIcon } from '../components/mtrl';

const iconCache = new Map<string, React.FC<{ className?: string }>>();

const mtrlIconComponent = (name: string): React.FC<{ className?: string }> => {
  const cached = iconCache.get(name);
  if (cached) return cached;
  const Comp: React.FC<{ className?: string }> = ({ className = '' }) =>
    React.createElement(MtrlIcon, {
      name,
      className: `${className} text-[16px] leading-none`,
    });
  Comp.displayName = `MtrlCatIcon(${name})`;
  iconCache.set(name, Comp);
  return Comp;
};

export const getCategoryIcon = (title: string, url: string = '') => {
  const t = title.toLowerCase();
  const u = url.toLowerCase();

  if (t.includes('made for retop') || t.includes('retop'))
    return mtrlIconComponent('grid_view');

  if (t.includes('time table') || u.includes('studenttimetable'))
    return mtrlIconComponent('schedule');
  if (t.includes('calendar') || u.includes('calendarpreview'))
    return mtrlIconComponent('calendar_month');
  if (
    t.includes('course page') ||
    u.includes('coursepage') ||
    t.includes('course')
  )
    return mtrlIconComponent('book_4');
  if (t.includes('curriculum')) return mtrlIconComponent('school');
  if (t.includes('assignment') || u.includes('studentda'))
    return mtrlIconComponent('assignment');
  if (t.includes('mark')) return mtrlIconComponent('grading');
  if (t.includes('grade')) return mtrlIconComponent('bar_chart_4_bars');
  if (t.includes('exam schedule') || u.includes('examschedule'))
    return mtrlIconComponent('history_edu');
  if (t.includes('late hour')) return mtrlIconComponent('dark_mode');
  if (t.includes('leave')) return mtrlIconComponent('directions_walk');
  if (t.includes('receipt')) return mtrlIconComponent('receipt_long');
  if (t.includes('faculty')) return mtrlIconComponent('co_present');
  if (t.includes('profile') || u.includes('studentprofileallview'))
    return mtrlIconComponent('person');
  if (t.includes('setting') || u.includes('setting'))
    return mtrlIconComponent('settings');
  if (t.includes('attendance')) return mtrlIconComponent('person_raised_hand');
  if (t.includes('biometric')) return mtrlIconComponent('fingerprint');

  if (t.includes('academic')) return mtrlIconComponent('menu_book');
  if (t.includes('admission')) return mtrlIconComponent('app_registration');
  if (t.includes('examination')) return mtrlIconComponent('history_edu');
  if (t.includes('finance')) return mtrlIconComponent('wallet');
  if (t.includes('event')) return mtrlIconComponent('celebration');
  if (t.includes('sap') || t.includes('international'))
    return mtrlIconComponent('globe');
  if (t.includes('service')) return mtrlIconComponent('build');
  if (t.includes('hostel')) return mtrlIconComponent('domain');
  if (t.includes('feedback')) return mtrlIconComponent('chat');
  if (t.includes('library')) return mtrlIconComponent('local_library');
  if (t.includes('placement')) return mtrlIconComponent('work');
  if (t.includes('research')) return mtrlIconComponent('science');
  if (t.includes('transport')) return mtrlIconComponent('directions_bus');

  return mtrlIconComponent('description');
};
