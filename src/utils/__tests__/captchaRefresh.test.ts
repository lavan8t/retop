import { beforeEach, describe, expect, it, mock } from 'bun:test';

let ambient = true;
let nextResponse: any;
const execute = mock(async (_options: any) => nextResponse);

mock.module('../vtopBridge', () => ({
  executeVtopRequest: execute,
  clearNativeCookies: () => {},
  isAmbientSessionContext: () => ambient,
  isNativeAndroidBridgeAvailable: () => false,
  isLiveVtopContext: () => ambient,
  isWebPageContext: () => false,
}));

const { VtopClient } = await import('../vtopClient');

const BASE = 'https://vtop.vit.ac.in';

describe('refreshCaptcha', () => {
  beforeEach(() => {
    ambient = true;
    execute.mockClear();
    nextResponse = {
      status: 200,
      headers: {},
      setCookies: [],
      body: '<img src="data:image/jpeg;base64,/9j/inline"/>',
      bodyBase64: '',
      isBinaryImage: false,
      imageMime: '',
      url: '',
    };
  });

  it('serves raw image bytes as a data URI instead of throwing', async () => {
    nextResponse = {
      status: 200,
      headers: {},
      setCookies: [],
      body: '',
      bodyBase64: '/9j/rawbytes',
      isBinaryImage: true,
      imageMime: 'image/jpeg',
      url: '',
    };

    const result = await VtopClient.refreshCaptcha(
      'vellore',
      'js',
      null,
      'csrf',
    );

    expect(result.captchaImage).toBe('data:image/jpeg;base64,/9j/rawbytes');
  });

  it('sends the live captcha header set on the ambient path', async () => {
    await VtopClient.refreshCaptcha('vellore', 'js', null, 'csrf');

    const headers = execute.mock.calls[0][0].headers;
    expect(headers.Referer).toBe(`${BASE}/vtop/open/page`);
    expect(headers.Accept).toContain('image/*');
  });

  it('sends the same captcha headers on the jar path', async () => {
    ambient = false;

    await VtopClient.refreshCaptcha('vellore', 'js', 'server-1', 'csrf');

    const headers = execute.mock.calls[0][0].headers;
    expect(headers.Referer).toBe(`${BASE}/vtop/open/page`);
    expect(headers.Accept).toContain('image/*');
    expect(headers.Cookie).toContain('JSESSIONID=js');
  });
});
