import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap, timeout } from 'rxjs';

export interface ServerReport {
  state: 'ready' | 'degraded' | 'unreachable';
  version: string | null;
}

const TIMEOUT_MS = 10_000;
const UNREACHABLE: ServerReport = { state: 'unreachable', version: null };

@Injectable({ providedIn: 'root' })
export class ServerStatus {
  private readonly http = inject(HttpClient);

  /**
   * Asks for the version first: a server that gives it is running, so a failing check then
   * means that one of its services is missing.
   */
  load(): Observable<ServerReport> {
    return this.http.get<{ data: { version: string } }>('/api').pipe(
      switchMap(({ data }) => this.check(data.version)),
      timeout(TIMEOUT_MS),
      catchError(() => of(UNREACHABLE)),
    );
  }

  private check(version: string): Observable<ServerReport> {
    return this.http.get('/api/health/ready').pipe(
      map((): ServerReport => ({ state: 'ready', version })),
      catchError((error: HttpErrorResponse) =>
        of<ServerReport>(
          error.status === 0 ? UNREACHABLE : { state: 'degraded', version },
        ),
      ),
    );
  }
}
