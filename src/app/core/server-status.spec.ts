import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ServerReport, ServerStatus } from './server-status';

describe('ServerStatus', () => {
  let http: HttpTestingController;
  let report: ServerReport | undefined;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    report = undefined;
    TestBed.inject(ServerStatus)
      .load()
      .subscribe((value) => (report = value));
  });

  afterEach(() => http.verify());

  const answerVersion = () =>
    http
      .expectOne('/api')
      .flush({ success: true, data: { name: 'gadia', version: '1.2.0' } });
  const failVersion = (status: number) =>
    http
      .expectOne('/api')
      .flush({ success: false }, { status, statusText: 'Error' });
  const health = () => http.expectOne('/api/health/ready');

  it('is ready when every service answers', () => {
    answerVersion();
    health().flush({ success: true, data: {} });
    expect(report).toEqual({ state: 'ready', version: '1.2.0' });
  });

  it('is degraded, with its version, when a service is missing', () => {
    answerVersion();
    health().flush(
      { success: false },
      { status: 503, statusText: 'Service Unavailable' },
    );
    expect(report).toEqual({ state: 'degraded', version: '1.2.0' });
  });

  it('is degraded without a database, which also prevents reading the version', () => {
    failVersion(500);
    health().flush(
      { success: false },
      { status: 503, statusText: 'Service Unavailable' },
    );
    expect(report).toEqual({ state: 'degraded', version: null });
  });

  it('is ready even when the user reached the request limit', () => {
    failVersion(429);
    health().flush({ success: true, data: {} });
    expect(report).toEqual({ state: 'ready', version: null });
  });

  it('is unreachable when the network fails', () => {
    http.expectOne('/api').error(new ProgressEvent('error'));
    health().error(new ProgressEvent('error'));
    expect(report).toEqual({ state: 'unreachable', version: null });
  });

  it('is unreachable when a proxy answers in place of the server', () => {
    failVersion(502);
    health().flush('Bad gateway', {
      status: 503,
      statusText: 'Service Unavailable',
    });
    expect(report).toEqual({ state: 'unreachable', version: null });
  });

  it('is unreachable when a web page answers in place of the server', () => {
    failVersion(502);
    health().flush(null);
    expect(report).toEqual({ state: 'unreachable', version: null });
  });
});

describe('ServerStatus | silent server', () => {
  beforeEach(() => jasmine.clock().install());
  afterEach(() => jasmine.clock().uninstall());

  it('is unreachable when nothing answers after 10 seconds', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    let report: ServerReport | undefined;
    TestBed.inject(ServerStatus)
      .load()
      .subscribe((value) => (report = value));

    jasmine.clock().tick(9_000);
    expect(report).toBeUndefined();
    jasmine.clock().tick(1_500);
    expect(report).toEqual({ state: 'unreachable', version: null });
  });
});
