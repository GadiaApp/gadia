import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';

import { ServerReport, ServerStatus } from '@core/server-status';

import { Home } from './home';

describe('Home', () => {
  let answers: Subject<ServerReport>[];
  let fixture: ComponentFixture<Home>;

  const page = () => fixture.nativeElement as HTMLElement;
  const status = () =>
    page().querySelector('[role=status]')?.textContent?.trim();
  const retry = () => page().querySelector('button');
  const answer = (report: ServerReport) => {
    const request = answers.at(-1)!;
    request.next(report);
    request.complete();
    fixture.detectChanges();
  };

  beforeEach(() => {
    answers = [];
    const load = () => {
      answers.push(new Subject());
      return answers.at(-1)!;
    };
    TestBed.configureTestingModule({
      imports: [Home],
      providers: [{ provide: ServerStatus, useValue: { load } }],
    });
    fixture = TestBed.createComponent(Home);
    fixture.detectChanges();
  });

  it('shows the name and the connection in progress', () => {
    expect(page().querySelector('h1')?.textContent).toContain('Gadia');
    expect(status()).toBe('Connexion au serveur…');
    expect(retry()).toBeNull();
  });

  it('shows the version when the server is ready', () => {
    answer({ state: 'ready', version: '1.2.0' });
    expect(status()).toBe('Gadia fonctionne.');
    expect(page().textContent).toContain('Version 1.2.0');
    expect(retry()).toBeNull();
  });

  it('explains that a service is missing', () => {
    answer({ state: 'degraded', version: '1.2.0' });
    expect(status()).toBe('Gadia est démarré, mais un service ne répond pas.');
    expect(retry()).not.toBeNull();
  });

  it('explains that the server cannot be reached, then tries again', () => {
    answer({ state: 'unreachable', version: null });
    expect(status()).toBe(
      'Le serveur ne répond pas. Vérifiez votre connexion.',
    );
    expect(page().textContent).not.toContain('Version');

    retry()!.click();
    fixture.detectChanges();
    expect(answers.length).toBe(2);
    expect(status()).toBe('Connexion au serveur…');

    answer({ state: 'ready', version: '1.2.0' });
    expect(status()).toBe('Gadia fonctionne.');
  });

  it('keeps the keyboard focus while trying again', () => {
    document.body.append(page());
    answer({ state: 'unreachable', version: null });
    retry()!.focus();
    retry()!.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(retry());
    expect(retry()!.getAttribute('aria-disabled')).toBe('true');

    retry()!.click();
    expect(answers.length).toBe(2);

    answer({ state: 'unreachable', version: null });
    expect(document.activeElement).toBe(retry());
    expect(retry()!.getAttribute('aria-disabled')).toBe('false');

    retry()!.click();
    answer({ state: 'ready', version: '1.2.0' });
    expect(retry()).toBeNull();
    expect(document.activeElement).toBe(page().querySelector('[role=status]'));
  });
});
