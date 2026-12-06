import { describe, expect, it } from 'bun:test';
import {
  extractCaptchaDataUri,
  extractJSessionId,
  extractServerId,
  getVtopBaseUrl,
} from '../vtopClient';

describe('vtopClient unit helpers', () => {
  it('resolves base URLs for campuses correctly', () => {
    expect(getVtopBaseUrl('vellore')).toBe('https://vtop.vit.ac.in');
    expect(getVtopBaseUrl('chennai')).toBe('https://vtopcc.vit.ac.in');
    expect(getVtopBaseUrl('vitap')).toBe('https://vtop.vitap.ac.in');
    expect(getVtopBaseUrl()).toBe('https://vtop.vit.ac.in');
  });

  it('extracts JSESSIONID and SERVERID from cookie arrays and headers', () => {
    const cookiesArray = [
      'JSESSIONID=ABCD1234EFGH5678.vtop_inst; Path=/vtop; Secure; HttpOnly',
      'SERVERID=s1|Z1234; Path=/',
    ];
    expect(extractJSessionId(cookiesArray)).toBe('ABCD1234EFGH5678.vtop_inst');
    expect(extractServerId(cookiesArray)).toBe('s1|Z1234');

    const singleString = 'JSESSIONID=XYZ999; SERVERID=s2';
    expect(extractJSessionId(singleString)).toBe('XYZ999');
    expect(extractServerId(singleString)).toBe('s2');

    expect(extractJSessionId(null)).toBeNull();
    expect(extractServerId(undefined)).toBeNull();
  });

  it('extracts the inline CAPTCHA data URI', () => {
    const html = `<img id="captchaCheck" src="data:image/png;base64,iVBORw0KGgo=" />`;
    expect(extractCaptchaDataUri(html)).toBe(
      'data:image/png;base64,iVBORw0KGgo=',
    );

    const singleQuoted = `<img src='data:image/jpeg;base64,/9j/4AAQ' />`;
    expect(extractCaptchaDataUri(singleQuoted)).toBe(
      'data:image/jpeg;base64,/9j/4AAQ',
    );

    // The live handshake fails here if this returns null instead of falling
    // through to /vtop/get/new/captcha.
    expect(extractCaptchaDataUri('<div>No captcha here</div>')).toBeNull();
  });
});
