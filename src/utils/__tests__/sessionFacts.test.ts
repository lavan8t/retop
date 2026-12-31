import { describe, expect, it } from 'bun:test';
import {
  createSessionFacts,
  detectSessionMode,
  extractCsrfFromHtml,
  extractRegNoFromHtml,
  extractSessionFactsFromHtml,
  isSessionExpiredHtml,
  readSessionFactsFromDocument,
  type SessionMode,
} from '../sessionFacts';

describe('session facts', () => {
  it('extracts csrf from every VTOP HTML rendering', () => {
    expect(
      extractCsrfFromHtml('<input name="_csrf" value="csrf-token-abc">'),
    ).toBe('csrf-token-abc');
    expect(
      extractCsrfFromHtml('<meta name="_csrf" content="csrf-token-meta">'),
    ).toBe('csrf-token-meta');
    expect(extractCsrfFromHtml("var csrfValue = 'csrf-token-var';")).toBe(
      'csrf-token-var',
    );
    expect(extractCsrfFromHtml('<div>no token</div>')).toBeNull();
  });

  it('extracts CSRF tokens from form inputs, meta tags and JavaScript variables', () => {
    expect(
      extractCsrfFromHtml(
        '<form><input type="hidden" name="_csrf" value="csrf-token-abc-123" /></form>',
      ),
    ).toBe('csrf-token-abc-123');
    expect(
      extractCsrfFromHtml(
        '<html><head><meta name="_csrf" content="csrf-token-meta-456" /></head></html>',
      ),
    ).toBe('csrf-token-meta-456');
    expect(
      extractCsrfFromHtml(
        "<script>var csrfValue = 'csrf-token-var-789';</script>",
      ),
    ).toBe('csrf-token-var-789');
    expect(extractCsrfFromHtml('<div>No token here</div>')).toBeNull();
  });

  it('detects expired session HTML patterns accurately', () => {
    expect(
      isSessionExpiredHtml('<html>Redirecting to vtop/open/page</html>'),
    ).toBe(true);
    expect(isSessionExpiredHtml('<div>sessionExpiredCall()</div>')).toBe(true);
    expect(isSessionExpiredHtml('<h3>HTTP Status 404</h3>')).toBe(true);
    expect(isSessionExpiredHtml('<p>Your session has timed out</p>')).toBe(
      true,
    );
    expect(
      isSessionExpiredHtml(
        "<table id='AttendanceDetailDataTable'>Valid Data</table>",
      ),
    ).toBe(false);
  });

  it('extracts the last valid csrf token within each HTML source', () => {
    expect(
      extractCsrfFromHtml(`
        <input name="_csrf" value="stale-input-1">
        <input name="_csrf" value="fresh-input-2">
        <input name="_csrf" value="x">
      `),
    ).toBe('fresh-input-2');
    expect(
      extractCsrfFromHtml(`
        <meta name="_csrf" content="stale-meta-1">
        <meta name="_csrf" content="fresh-meta-2">
      `),
    ).toBe('fresh-meta-2');
    expect(
      extractCsrfFromHtml(`
        var csrfValue = 'stale-script-1';
        _csrf = 'fresh-script-2';
      `),
    ).toBe('fresh-script-2');
  });

  it('keeps source priority when an earlier shape has no valid token', () => {
    expect(
      extractCsrfFromHtml(`
        <input name="_csrf" value="x">
        <meta name="_csrf" content="fresh-meta-2">
        var csrfValue = 'later-script-3';
      `),
    ).toBe('fresh-meta-2');
  });

  it('extracts only the registration number, never the username', () => {
    expect(
      extractRegNoFromHtml('<input id="authorizedIDX" value="21BCE1234">'),
    ).toBe('21BCE1234');
    expect(
      extractRegNoFromHtml('<input name="authorizedID" value="21BCE1234">'),
    ).toBe('21BCE1234');
    // A sign-in form has a username but no registration number yet.
    expect(
      extractRegNoFromHtml('<input name="username" value="21BCE1234">'),
    ).toBeNull();
    expect(extractSessionFactsFromHtml('<div>empty</div>')).toEqual({
      csrf: undefined,
      regNo: undefined,
    });
  });

  it('reads live DOM facts with the last-active-input rule', () => {
    document.body.innerHTML = `
      <input name="_csrf" value="stale-token-1">
      <input name="_csrf" value="fresh-token-2">
      <input id="authorizedIDX" value="21BCE1234">
    `;
    const facts = readSessionFactsFromDocument(document, {});
    expect(facts).toEqual({ csrf: 'fresh-token-2', regNo: '21BCE1234' });
  });

  it('falls back to window globals when the DOM has no inputs', () => {
    document.body.innerHTML = '<div>no inputs</div>';
    expect(
      readSessionFactsFromDocument(document, {
        csrfValue: 'global-token-1',
        authorizedID: '21BCE9999',
      }),
    ).toEqual({ csrf: 'global-token-1', regNo: '21BCE9999' });
  });

  it('reports distinct session modes and mirrors accepted facts', () => {
    const modes: SessionMode[] = ['ambient', 'jar'];
    expect(modes).toContain(detectSessionMode());

    const session = createSessionFacts({ mode: 'jar' });
    expect(session.mode).toBe('jar');
    session.update({ csrf: 'new-token-1', regNo: '21BCE5555' });
    expect(session.csrf).toBe('new-token-1');
    expect(session.regNo).toBe('21BCE5555');
    // Short or missing values never overwrite a good fact.
    session.update({ csrf: 'x', regNo: 'y' });
    expect(session.csrf).toBe('new-token-1');
    expect(session.regNo).toBe('21BCE5555');
  });

  it('ignores UUID authorizedIDX and recovers regNo from navbar or image', () => {
    const uuid = '695408ff-5f9f-4bf1-ba48-7418615feda1';
    expect(
      extractRegNoFromHtml(`
        <input id="authorizedIDX" value="${uuid}">
        <span class="navbar-text text-light small fw-bold">24BDS0155 (STUDENT)</span>
      `),
    ).toBe('24BDS0155');
    expect(
      extractRegNoFromHtml(
        `<input id="authorizedIDX" value="${uuid}"><img src="/vtop/users/image/?id=24BDS0155">`,
      ),
    ).toBe('24BDS0155');
    expect(
      extractRegNoFromHtml(`<input id="authorizedIDX" value="${uuid}">`),
    ).toBeNull();
    expect(
      extractRegNoFromHtml(
        `<input id="authorizedIDX" value="${uuid}"><span class="navbar-text">24BDS0155 - STUDENT NAME</span>`,
      ),
    ).toBe('24BDS0155');
    expect(
      extractRegNoFromHtml(
        `<script>var x = { name: "authorizedID", value: "24BDS0155" };</script>`,
      ),
    ).toBe('24BDS0155');

    document.body.innerHTML = `
      <input name="_csrf" value="fresh-token-2">
      <input id="authorizedIDX" value="${uuid}">
      <span class="navbar-text text-light small fw-bold">24BDS0155 (STUDENT)</span>
    `;
    expect(readSessionFactsFromDocument(document, {})).toEqual({
      csrf: 'fresh-token-2',
      regNo: '24BDS0155',
    });

    document.body.innerHTML = `
      <input name="_csrf" value="fresh-token-2">
      <input id="authorizedIDX" value="${uuid}">
      <img src="/vtop/users/image/?id=24BDS0155">
    `;
    expect(readSessionFactsFromDocument(document, {})).toEqual({
      csrf: 'fresh-token-2',
      regNo: '24BDS0155',
    });
  });
});
