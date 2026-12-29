import { beforeEach, describe, expect, it, mock } from 'bun:test';

// Model the storage tiers like fetchWithCacheParseFailure.test.ts so cache
// writes and reads are observable without IndexedDB.
const tiers: Record<string, any> = {};
mock.module('../storageAdapter', () => ({
  getStorageData: async (keys: string[]) =>
    Object.fromEntries(
      keys.filter((k) => tiers[k] !== undefined).map((k) => [k, tiers[k]]),
    ),
  setStorageData: async (data: Record<string, any>) => {
    Object.assign(tiers, data);
  },
  getAllStorageData: async () => ({ ...tiers }),
  removeStorageKeys: async (keys: string[]) => {
    keys.forEach((k) => delete tiers[k]);
  },
  clearAllStorage: async () => {
    for (const k of Object.keys(tiers)) delete tiers[k];
  },
}));

const { VTOPNetwork } = await import('../network');

const ACCOUNT = '24BDS0155';
const cacheKey = (key: string) => `retop_cache_${ACCOUNT}_${key}`;

// Fixtures lifted from src/parsers/__tests__/extraModules.test.ts.
const EVENTS_HTML = `
  <table id="dataTable1">
    <tbody>
      <tr>
        <td>1</td><td>AI CLUB</td><td>Hackathon</td>
        <td><div class="modal" id="SWF202601"><div class="modal-body">Build cool things.</div></div></td>
        <td>28-Dec-2026</td><td>05:00 PM - 07:00 PM</td><td>1.0</td><td>2026-12-08 - 2026-12-28</td><td>Anna Audi</td>
        <td><button onclick="javascript:doEventRegistraiton('SWF202601');">Register</button></td>
      </tr>
    </tbody>
  </table>`;

const RECEIPTS_HTML = `
  <input type="hidden" id="applno" name="applno" value="2024000001" />
  <input type="hidden" id="regno" name="regno" value="24TEST001" />
  <table id="dataTable">
    <thead><tr><th>Invoice Number</th><th>Receipt Number</th><th>Date</th><th>Amount</th><th>Campus Code</th><th>View</th></tr></thead>
    <tbody>
      <tr><td>VL260001</td><td>890123</td><td>15-Jul-2026</td><td>1,98,000</td><td>Vellore</td><td><button>View</button></td></tr>
    </tbody>
  </table>`;

const LEAVE_HTML = `
  <table id="LeaveAppliedTable">
    <tr><th>Select</th><th>Visit Place</th><th>Reason</th><th>LeaveType</th><th>From</th><th>To</th><th>Status</th></tr>
    <tr>
      <td><input type="hidden" name="leaveId" value="L20261201" /><button data-urltext="hostels/student/leave/5" data-controlname="cancelButton">Cancel</button></td>
      <td>Chennai</td><td>Family</td><td>HOME TOWN</td><td>20-DEC-2026 10:00</td><td>22-DEC-2026 06:00</td><td>WAITING FOR PROCTOR APPROVAL</td>
    </tr>
  </table>`;

/**
 * Parser-backed endpoints hand callers already-parsed domain data on every
 * path (fresh fetch and cache read). Pages must never re-parse the result —
 * re-parsing a parsed value yields empty data (the events/receipts/leave
 * empty-screen regression).
 */
describe('parser-backed endpoints return parsed domain data', () => {
  beforeEach(() => {
    for (const k of Object.keys(tiers)) delete tiers[k];
    localStorage.clear();
    localStorage.setItem('retop_active_user', ACCOUNT);
  });

  const stubHtml = (
    network: InstanceType<typeof VTOPNetwork>,
    html: string,
  ) => {
    network.fetchVtopApi = (async () => html) as typeof network.fetchVtopApi;
  };

  it('getSwfEvents returns parsed SwfEventsData on a cache miss', async () => {
    const network = new VTOPNetwork('csrf', ACCOUNT);
    stubHtml(network, EVENTS_HTML);

    const result = await network.getSwfEvents(false);

    expect(typeof result).toBe('object');
    expect(result.upcomingEvents).toHaveLength(1);
    expect(result.upcomingEvents[0].eventId).toBe('SWF202601');
  });

  it('getSwfEvents parses a raw HTML cache entry instead of returning a string', async () => {
    tiers[cacheKey('swf_events')] = {
      timestamp: Date.now(),
      data: EVENTS_HTML,
    };
    const network = new VTOPNetwork('csrf', ACCOUNT);

    const result = await network.getSwfEvents(false);

    expect(result.upcomingEvents).toHaveLength(1);
  });

  it('getStudentReceipts returns parsed receipts', async () => {
    const network = new VTOPNetwork('csrf', ACCOUNT);
    stubHtml(network, RECEIPTS_HTML);

    const result = await network.getStudentReceipts(false);

    expect(result.applno).toBe('2024000001');
    expect(result.receipts).toHaveLength(1);
    expect(result.receipts[0].invoiceNumber).toBe('VL260001');
  });

  it('getLeaveStatus returns parsed rows', async () => {
    const network = new VTOPNetwork('csrf', ACCOUNT);
    stubHtml(network, LEAVE_HTML);

    const result = await network.getLeaveStatus(false);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('L20261201');
    expect(result[0].status).toBe('WAITING FOR PROCTOR APPROVAL');
  });
});
