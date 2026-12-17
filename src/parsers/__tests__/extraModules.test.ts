import { describe, expect, it } from 'bun:test';
import {
  isActiveLeaveStatus,
  parseLeaveActionMsg,
  parseLeaveInitForm,
  parseLeaveRows,
} from '../leave';
import { parseReceiptImageDataUrl, parseStudentReceipts } from '../receipts';
import { parseFacultyProfile, parseFacultySearchResults } from '../faculty';
import { parseSwfEvents } from '../events-swf';
import { getDestinationView, PAGE_REFRESH_EVENTS } from '../../utils/routes';

describe('Leave Request parser', () => {
  it('parses form options, proctor, and submit control from LeaveRequestForm', () => {
    const html = `
      <form id="LeaveRequestForm">
        <div><label for="approver">PROCTOR NAME:</label><span>PROF EXAMPLE (10001)</span></div>
        <select id="leaveCode" name="leaveCode">
          <option value="">-Select-</option>
          <option value="HT1">HOME TOWN</option>
          <option value="EY1">EMERGENCY LEAVE</option>
        </select>
        <button id="submitControl2" data-isPrimaryControl="true" data-controlName="submitControl2" data-urlText="hostels/student/leave/3">Submit</button>
      </form>
    `;
    const spec = parseLeaveInitForm(html);
    expect(spec.formAvailable).toBe(true);
    expect(spec.approver).toBe('PROF EXAMPLE (10001)');
    expect(spec.leaveTypes).toEqual([
      { value: 'HT1', label: 'HOME TOWN' },
      { value: 'EY1', label: 'EMERGENCY LEAVE' },
    ]);
    expect(spec.submitUrl).toBe('hostels/student/leave/3');
    expect(spec.submitControl).toBe('submitControl2');
  });

  it('flags day scholar notice cleanly', () => {
    const spec = parseLeaveInitForm(
      '<div>This module is not permitted for Day Scholar.</div>',
    );
    expect(spec.formAvailable).toBe(false);
    expect(spec.message).toContain('hostellers');
  });

  it('parses leave history rows and active status rows with leaveId', () => {
    const historyHtml = `
      <table id="LeaveHistoryTable">
        <thead>
          <tr><th></th><th>Visit Place</th><th>Reason</th><th>LeaveType</th><th>From</th><th>To</th><th>Status</th></tr>
        </thead>
        <tbody>
          <tr><td style="display:none"></td><td>Bangalore</td><td>Holiday</td><td>HOME TOWN</td><td>30-NOV-2026 13:00</td><td>02-DEC-2026 06:00</td><td>REQUEST APPROVED</td></tr>
        </tbody>
      </table>
    `;
    const history = parseLeaveRows(historyHtml);
    expect(history).toHaveLength(1);
    expect(history[0].place).toBe('Bangalore');
    expect(history[0].leaveType).toBe('HOME TOWN');
    expect(history[0].status).toBe('REQUEST APPROVED');
    expect(isActiveLeaveStatus(history[0].status)).toBe(false);

    const statusHtml = `
      <table id="LeaveAppliedTable">
        <tr><th>Select</th><th>Visit Place</th><th>Reason</th><th>LeaveType</th><th>From</th><th>To</th><th>Status</th></tr>
        <tr>
          <td><input type="hidden" name="leaveId" value="L20261201" /><button data-urltext="hostels/student/leave/5" data-controlname="cancelButton">Cancel</button></td>
          <td>Chennai</td><td>Family</td><td>HOME TOWN</td><td>20-DEC-2026 10:00</td><td>22-DEC-2026 06:00</td><td>WAITING FOR PROCTOR APPROVAL</td>
        </tr>
      </table>
    `;
    const pending = parseLeaveRows(statusHtml);
    expect(pending).toHaveLength(1);
    expect(pending[0].id).toBe('L20261201');
    expect(pending[0].cancelUrl).toBe('hostels/student/leave/5');
    expect(isActiveLeaveStatus(pending[0].status)).toBe(true);
  });

  it('extracts friendly duplicate pending message', () => {
    const res = parseLeaveActionMsg(
      '<div class="alert">Already one leave request is pending for approval.</div>',
    );
    expect(res.ok).toBe(false);
    expect(res.text).toContain('awaiting approval');
  });
});

describe('Payment Receipts parser', () => {
  it('parses applno, regno, rows, and receipt data URL', () => {
    const html = `
      <input type="hidden" id="applno" name="applno" value="2024000001" />
      <input type="hidden" id="regno" name="regno" value="24TEST001" />
      <table id="dataTable">
        <thead><tr><th>Invoice Number</th><th>Receipt Number</th><th>Date</th><th>Amount</th><th>Campus Code</th><th>View</th></tr></thead>
        <tbody>
          <tr><td>VL260001</td><td>890123</td><td>15-Jul-2026</td><td>1,98,000</td><td>Vellore</td><td><button>View</button></td></tr>
        </tbody>
      </table>
    `;
    const parsed = parseStudentReceipts(html);
    expect(parsed.applno).toBe('2024000001');
    expect(parsed.regno).toBe('24TEST001');
    expect(parsed.receipts).toHaveLength(1);
    expect(parsed.receipts[0]).toEqual({
      invoiceNumber: 'VL260001',
      receiptNumber: '890123',
      date: '15-Jul-2026',
      amount: 198000,
      campus: 'Vellore',
    });

    const imgUrl = parseReceiptImageDataUrl(
      '<div><img src="data:image/png;base64,abc123" /></div>',
    );
    expect(imgUrl).toBe('data:image/png;base64,abc123');
  });
});

describe('Faculty directory parser', () => {
  it('parses search hits and full faculty profile with photo', () => {
    const searchHtml = `
      <table>
        <tr><td>Name of the Faculty</td><td>Designation</td><td>School / Centre</td><td>Select</td></tr>
        <tr>
          <td>Dr. Example Faculty</td>
          <td>Professor Grade 1</td>
          <td>SCOPE</td>
          <td><button id="15776" type="button">Select</button></td>
        </tr>
      </table>
    `;
    const hits = parseFacultySearchResults(searchHtml);
    expect(hits).toEqual([
      {
        empId: '15776',
        name: 'Dr. Example Faculty',
        designation: 'Professor Grade 1',
        school: 'SCOPE',
      },
    ]);

    const profileHtml = `
      <table>
        <tr><td><b>Name of the Faculty </b></td><td>Dr. Example Faculty</td><td></td></tr>
        <tr><td><b>Designation</b></td><td>Professor Grade 1</td><td rowspan="6"><img src="data:image/jpeg;base64,xyz" /></td></tr>
        <tr><td><b>Name of Department</b></td><td>Computational Intelligence</td></tr>
        <tr><td><b>School / Centre Name </b></td><td>SCOPE</td></tr>
        <tr><td><b>E-Mail Id </b></td><td>example@vit.ac.in</td></tr>
        <tr><td><b> Cabin Number </b></td><td>PRP-C 208-B</td></tr>
      </table>
    `;
    const profile = parseFacultyProfile(profileHtml, '15776');
    expect(profile?.name).toBe('Dr. Example Faculty');
    expect(profile?.cabin).toBe('PRP-C 208-B');
    expect(profile?.email).toBe('example@vit.ac.in');
    expect(profile?.photoDataUrl).toBe('data:image/jpeg;base64,xyz');
  });
});

describe('SWF Events parser', () => {
  it('parses upcoming, registered, and board certificates tables', () => {
    const html = `
      <table id="dataTable1">
        <tbody>
          <tr>
            <td>1</td><td>AI CLUB</td><td>Hackathon</td>
            <td><div class="modal" id="SWF202601"><div class="modal-body">Build cool things.</div></div></td>
            <td>28-Dec-2026</td><td>05:00 PM - 07:00 PM</td><td>1.0</td><td>2026-12-08 - 2026-12-28</td><td>Anna Audi</td>
            <td><button onclick="javascript:doEventRegistraiton('SWF202601');">Register</button></td>
          </tr>
        </tbody>
      </table>
      <table id="dataTable2">
        <tbody>
          <tr>
            <td>1</td><td>ROBOTICS</td><td>Robo Workshop</td>
            <td><div class="modal" id="SWF202602"><div class="modal-body">Hands-on session.</div></div></td>
            <td>11-Dec-2026</td><td>09:00 AM - 05:00 PM</td><td>1.0</td><td>2026-12-01 - 2026-12-10</td><td>TT 414</td>
            <td>Registered</td>
            <td><button name="downloadBtn1" data-eventid="SWF202602">Download</button></td>
            <td></td>
          </tr>
        </tbody>
      </table>
      <table id="dataTable3">
        <tbody>
          <tr>
            <td>1</td><td>2026-27</td><td>AI CLUB</td><td>Secretary</td>
            <td><button name="downloadBtn" data-associationid="A10" data-generatedyear="2026" data-roleid="R2">Cert</button></td>
          </tr>
        </tbody>
      </table>
    `;
    const events = parseSwfEvents(html);
    expect(events.upcomingEvents).toHaveLength(1);
    expect(events.upcomingEvents[0].eventId).toBe('SWF202601');
    expect(events.upcomingEvents[0].description).toBe('Build cool things.');
    expect(events.upcomingEvents[0].isRegistrationOpen).toBe(true);

    expect(events.registeredEvents).toHaveLength(1);
    expect(events.registeredEvents[0].hasCertificate).toBe(true);
    expect(events.registeredEvents[0].hasAchieverCertificate).toBe(false);

    expect(events.boardMemberCertificates).toHaveLength(1);
    expect(events.boardMemberCertificates[0].associationId).toBe('A10');
  });
});

describe('Route mapping for migrated views', () => {
  it('maps VTOP endpoints and built-in titles to new views', () => {
    expect(
      getDestinationView({
        url: 'hostels/student/leave/1',
        title: 'Leave Request',
      }),
    ).toBe('leaveRequest');
    expect(
      getDestinationView({
        url: 'finance/getStudentReceipts',
        title: 'Payment Receipts',
      }),
    ).toBe('receipts');
    expect(
      getDestinationView({
        url: 'hrms/employeeSearchForStudent',
        title: 'Faculty Info',
      }),
    ).toBe('faculty');
    expect(
      getDestinationView({
        url: 'event/swf/loadEventRegistration',
        title: 'Event Registration',
      }),
    ).toBe('events');
    expect(PAGE_REFRESH_EVENTS.leaveRequest).toBe(
      'retop-refresh-leave-request',
    );
    expect(PAGE_REFRESH_EVENTS.receipts).toBe('retop-refresh-receipts');
    expect(PAGE_REFRESH_EVENTS.faculty).toBe('retop-refresh-faculty');
    expect(PAGE_REFRESH_EVENTS.events).toBe('retop-refresh-events');
  });
});
