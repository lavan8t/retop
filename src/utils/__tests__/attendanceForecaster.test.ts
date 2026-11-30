import { describe, expect, it } from 'bun:test';
import { calculateAttendanceForecast } from '../attendanceForecaster';

describe('calculateAttendanceForecast exam dates', () => {
  it('uses a course-specific exam date written as DD-MM-YYYY', () => {
    const future = new Date();
    future.setDate(future.getDate() + 30);
    const pad = (n: number) => String(n).padStart(2, '0');
    const examDate = `${pad(future.getDate())}-${pad(future.getMonth() + 1)}-${future.getFullYear()}`;

    const forecast = calculateAttendanceForecast(
      'CSE301',
      10,
      12,
      [],
      [],
      [
        {
          examType: 'CAT1',
          title: 'CAT 1',
          entries: [{ courseCode: 'CSE301', examDate }],
        },
      ],
    );

    expect(forecast.examStartDate).not.toBeNull();
    expect(forecast.examStartDate!.getDate()).toBe(future.getDate());
    expect(forecast.examStartDate!.getMonth()).toBe(future.getMonth());
    expect(forecast.examStartDate!.getFullYear()).toBe(future.getFullYear());
    expect(forecast.examName).toBe('CAT 1');
  });
});
