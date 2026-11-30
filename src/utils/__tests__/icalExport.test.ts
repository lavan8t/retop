import { describe, expect, it } from 'bun:test';
import { generateICalFile } from '../ical-export';
import type { ExamEntry } from '../../parsers/exam-schedule';

const entry = (examDate: string): ExamEntry => ({
  slNo: '1',
  courseCode: 'CSE101',
  courseTitle: 'Data Structures',
  courseType: 'TH',
  classId: 'CLS1',
  slot: 'A1',
  examDate,
  examSession: 'FN',
  reportingTime: '09:30',
  examTime: '09:30 - 12:30',
  venue: 'Room 1',
  seatLocation: 'Block A',
  seatNo: '10',
});

describe('generateICalFile exam dates', () => {
  it('exports DD-MM-YYYY exams on the correct local date', () => {
    const ics = generateICalFile({
      examGroups: [
        {
          examType: 'FAT',
          entries: [entry('24-11-2026'), { ...entry('03-11-2026'), slNo: '2' }],
        },
      ],
      includeTimetable: false,
      includeCalendar: false,
      includeEvents: false,
      includeExams: true,
    });

    expect(ics).toContain('DTSTART;TZID=Asia/Kolkata:20261124T093000');
    expect(ics).toContain('DTSTART;TZID=Asia/Kolkata:20261103T093000');
    expect(ics).not.toContain('DTSTART;TZID=Asia/Kolkata:20260311T093000');
  });
});
