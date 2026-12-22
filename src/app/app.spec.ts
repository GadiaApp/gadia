import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(() => {
    document.title = '';
    TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });

  it('names the browser tab', () => {
    TestBed.createComponent(App);
    expect(document.title).toBe('Gadia');
  });

  it('shows the home page, also on an unknown address', async () => {
    const harness = await RouterTestingHarness.create('/');
    expect(
      harness.routeNativeElement?.querySelector('h1')?.textContent,
    ).toContain('Gadia');

    await harness.navigateByUrl('/inconnue');
    expect(
      harness.routeNativeElement?.querySelector('h1')?.textContent,
    ).toContain('Gadia');
  });
});
