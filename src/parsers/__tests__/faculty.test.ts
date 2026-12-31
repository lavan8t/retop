import { describe, expect, it } from 'bun:test';
import {
  extractFacultyEmpId,
  facultyKey,
  formatFacultyDisplayName,
  normalizeFacultyName,
  parseHodDeanDetails,
} from '../faculty';

describe('faculty parser helpers', () => {
  it('extracts employee ids and normalizes faculty names', () => {
    expect(extractFacultyEmpId('12345 - DR. JANE DOE - SCOPE')).toBe('12345');
    expect(extractFacultyEmpId('DR. JANE DOE - SCOPE')).toBeNull();
    expect(normalizeFacultyName('12345 - DR. JANE DOE - SCOPE')).toBe(
      'JANE DOE',
    );
    expect(facultyKey('Prof. John A. Smith - SENSE')).toBe('john a smith');
    expect(facultyKey('14002 - JOHN A SMITH')).toBe('john a smith');
    expect(formatFacultyDisplayName('10670 - GOVINDA K - SCOPE')).toBe(
      'Govinda K',
    );
  });

  it('parses Dean and HoD cards from hrms/viewHodDeanDetails', () => {
    const html = `
      <div class="card">
        <div class="card-header">Dean</div>
        <table>
          <tr><td>Employee ID</td><td>10001</td></tr>
          <tr><td>Name</td><td>Dr. Alice Rao</td></tr>
          <tr><td>School</td><td>SCOPE</td></tr>
          <tr><td>Email</td><td>dean.scope@vit.ac.in</td></tr>
          <tr><td>Cabin</td><td>SJT-101</td></tr>
        </table>
      </div>
      <div class="card">
        <div class="card-header">Head of Department</div>
        <table>
          <tr><td>Name</td><td>Dr. Bob Nair</td></tr>
          <tr><td>Department</td><td>Analytics</td></tr>
          <tr><td colspan="2"><img src="data:image/png;base64,AAA=" /></td></tr>
        </table>
      </div>
    `;
    const list = parseHodDeanDetails(html);
    expect(list).toHaveLength(2);
    expect(list[0].empId).toBe('10001');
    expect(list[0].designation).toBe('Dean');
    expect(list[0].cabin).toBe('SJT-101');
    expect(list[1].designation).toBe('HoD');
    expect(list[1].department).toBe('Analytics');
    expect(list[1].photoDataUrl).toBe('data:image/png;base64,AAA=');
  });

  it('merges proctor HRMS photo, Late Hour, and Leave tags in buildFacultySections', async () => {
    const { buildFacultySections } =
      await import('../../utils/facultyDirectory');
    const sections = buildFacultySections(
      {
        proctor: {
          key: 'vishal gupta',
          empId: '19034',
          rawName: '19034 - VISHAL GUPTA',
          name: 'Vishal Gupta',
          courses: [],
          sources: ['Profile'],
          profile: {
            empId: '19034',
            name: 'Vishal Gupta',
            designation: 'Proctor',
            department: '',
            school: 'SCOPE',
            email: 'vg@vit.ac.in',
            cabin: 'SJT 100',
          },
        },
        semesterBatches: [
          {
            id: 'VL20262705',
            title: 'Winter Semester 2026-27',
            rawNames: ['10670 - GOVINDA K - SCOPE'],
          },
        ],
        missingSemesters: [],
        coursesByKey: { 'govinda k': ['Data Mining'] },
        timetableKeys: new Set(['govinda k']),
        attendanceKeys: new Set(),
        lateHourByKey: {
          'govinda k': '10670 - GOVINDA K',
          'late only': '20001 - DR LATE ONLY',
        },
        leaveByKey: {
          'vishal gupta': '19034 - VISHAL GUPTA',
          'warden name': 'DR WARDEN NAME',
        },
        allRawNames: [],
      },
      {
        profiles: {
          '19034': {
            empId: '19034',
            name: 'Vishal Gupta',
            designation: 'Associate Professor',
            department: 'CSE',
            school: 'SCOPE',
            email: 'vg@vit.ac.in',
            cabin: 'SJT 100',
            photoDataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(120),
          },
        },
        nameIds: {},
        misses: {},
        leadership: [],
        leadershipTs: 0,
        recent: [],
      },
    );
    const proctorSec = sections.find((s) => s.id === 'proctor');
    expect(proctorSec?.items[0].profile?.photoDataUrl).toStartWith(
      'data:image/jpeg',
    );
    expect(proctorSec?.items[0].sources).toEqual(['Profile', 'Leave']);

    const semSec = sections.find((s) => s.id === 'VL20262705');
    expect(semSec?.items[0].sources).toEqual(['Timetable', 'Late Hour']);

    expect(sections.find((s) => s.id === 'late_hour')?.items[0].name).toBe(
      'Dr Late Only',
    );
    expect(
      sections.find((s) => s.id === 'leave_approvers')?.items[0].name,
    ).toBe('Dr Warden Name');
  });
});
