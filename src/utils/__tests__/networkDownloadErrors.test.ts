import { afterEach, beforeEach, describe, expect, it } from 'bun:test';
import {
  describeNetworkError,
  VTOPNetwork,
  VtopNetworkError,
} from '../network';
import { SESSION_EXPIRED_MESSAGE } from '../sessionFacts';

describe('download failures carry a typed reason', () => {
  const originalFetch = window.fetch;
  const originalLocation = window.location;

  const stubFetch = (body: string, status = 200) => {
    window.fetch = (async () =>
      new Response(body, {
        status,
        headers: { 'Content-Type': 'text/html' },
      })) as unknown as typeof fetch;
  };

  beforeEach(() => {
    (VTOPNetwork as any).requestTimestamps = [];
    VTOPNetwork.resetNetworkErrorState();
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        hostname: 'vtop.vit.ac.in',
        origin: 'https://vtop.vit.ac.in',
        protocol: 'https:',
      },
    });
  });

  afterEach(() => {
    window.fetch = originalFetch;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
  });

  it('reports an expired session without any dialog mocking', async () => {
    stubFetch('<html><form action="/vtop/prelogin/setup"></form></html>');
    const network = new VTOPNetwork('csrf-token', '26BEE7068');

    const error = (await network
      .downloadQP('class-1', 'code-1')
      .catch((e: unknown) => e)) as VtopNetworkError;

    expect(error).toBeInstanceOf(VtopNetworkError);
    expect(error.reason).toBe('session_expired');
    expect(describeNetworkError(error, 'Download failed')).toBe(
      SESSION_EXPIRED_MESSAGE,
    );
  });

  it('reports an HTML error page as an invalid response', async () => {
    stubFetch('<html><head><title>Bad Request</title></head></html>');
    const network = new VTOPNetwork('csrf-token', '26BEE7068');

    const error = (await network
      .downloadStudentDA('class-1', 'code-1')
      .catch((e: unknown) => e)) as VtopNetworkError;

    expect(error).toBeInstanceOf(VtopNetworkError);
    expect(error.reason).toBe('invalid_response');
    expect(describeNetworkError(error, 'Download failed')).toBe('Bad Request');
  });

  it('reports transport failures with an http_error reason', async () => {
    stubFetch('Server Error', 500);
    const network = new VTOPNetwork('csrf-token', '26BEE7068');

    const error = (await network
      .downloadQP('class-1', 'code-1')
      .catch((e: unknown) => e)) as VtopNetworkError;

    expect(error).toBeInstanceOf(VtopNetworkError);
    expect(error.reason).toBe('http_error');
  });

  it('leaves untyped failures to the UI fallback', () => {
    expect(describeNetworkError(new Error('boom'), 'Download failed')).toBe(
      'Download failed',
    );
  });
});
