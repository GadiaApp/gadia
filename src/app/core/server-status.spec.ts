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

  it('is ready when every service answers', () => {
    answerVersion();
    http.expectOne('/api/health/ready').flush({ success: true, data: {} });
    expect(report).toEqual({ state: 'ready', version: '1.2.0' });
  });

  it('is degraded, with its version, when a service is missing', () => {
    answerVersion();
    http
      .expectOne('/api/health/ready')
      .flush(
        { success: false },
        { status: 503, statusText: 'Service Unavailable' },
      );
    expect(report).toEqual({ state: 'degraded', version: '1.2.0' });
  });

  it('is unreachable when the network fails', () => {
    http.expectOne('/api').error(new ProgressEvent('error'));
    expect(report).toEqual({ state: 'unreachable', version: null });
  });

  it('is unreachable when the connection drops between the two calls', () => {
    answerVersion();
    http.expectOne('/api/health/ready').error(new ProgressEvent('error'));
    expect(report).toEqual({ state: 'unreachable', version: null });
  });

  it('is unreachable when a proxy answers in place of the server', () => {
    http
      .expectOne('/api')
      .flush('Bad gateway', { status: 502, statusText: 'Bad Gateway' });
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
