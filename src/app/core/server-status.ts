import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, forkJoin, map, of, timeout } from 'rxjs';

export interface ServerReport {
  state: 'ready' | 'degraded' | 'unreachable';
  version: string | null;
}

const HEALTH_TIMEOUT_MS = 10_000;
const VERSION_TIMEOUT_MS = 3_000;

@Injectable({ providedIn: 'root' })
export class ServerStatus {
  private readonly http = inject(HttpClient);

  /**
   * The state only comes from the health check. Without a database, or once the request limit
   * is reached, the server is running but cannot give its version.
   */
  load(): Observable<ServerReport> {
    return forkJoin({ state: this.state(), version: this.version() });
  }

  private state(): Observable<ServerReport['state']> {
    return this.http.get<{ success: boolean } | null>('/api/health/ready').pipe(
      timeout(HEALTH_TIMEOUT_MS),
      map((body): ServerReport['state'] =>
        body?.success === true ? 'ready' : 'unreachable',
      ),
      catchError((error: HttpErrorResponse) =>
        of<ServerReport['state']>(
          error.status === 503 && error.error?.success === false
            ? 'degraded'
            : 'unreachable',
        ),
      ),
    );
  }

  private version(): Observable<string | null> {
    return this.http.get<{ data?: { version?: string } } | null>('/api').pipe(
      timeout(VERSION_TIMEOUT_MS),
      map((body) => body?.data?.version ?? null),
      catchError(() => of(null)),
    );
  }
}
