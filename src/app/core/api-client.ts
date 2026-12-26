import {
  HttpClient,
  HttpErrorResponse,
  HttpResponse,
} from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import {
  Observable,
  Subject,
  catchError,
  map,
  throwError,
  timeout,
} from 'rxjs';

import { Answer, Api, ApiError } from './api.types';

const TIMEOUT_MS = 15_000;

/** A file can be long to send, then to read */
const UPLOAD_TIMEOUT_MS = 180_000;

/**
 * Routes used by the application. An address that the API does not know does not compile.
 */
const ROUTES = {
  'school.show': ['GET', '/api/school'],
  'sign_in.show': ['GET', '/api/auth/session'],
  'sign_in.sign_in': ['POST', '/api/auth/login'],
  'sign_in.sign_out': ['POST', '/api/auth/logout'],
  'second_step.enter': ['POST', '/api/auth/mfa/code'],
  'mfa.prove': ['POST', '/api/auth/proof'],
  'mfa.show': ['GET', '/api/account/mfa'],
  'mfa.start': ['POST', '/api/account/mfa'],
  'mfa.confirm': ['POST', '/api/account/mfa/confirm'],
  'mfa.renew_backup_codes': ['POST', '/api/account/mfa/backup-codes'],
  'mfa.remove': ['DELETE', '/api/account/mfa'],
  'password_reset.ask': ['POST', '/api/auth/password/forgotten'],
  'password_reset.check': ['POST', '/api/auth/password/check'],
  'password_reset.reset': ['POST', '/api/auth/password/reset'],
  'activation.check': ['POST', '/api/auth/activation/check'],
  'activation.activate': ['POST', '/api/auth/activation'],
  'subject_teachers.index': ['GET', '/api/subject-teachers'],
  'subject_teachers.show': ['GET', '/api/subjects/:id/teachers'],
  'subject_teachers.update': ['PUT', '/api/subjects/:id/teachers'],
  'subjects.index': ['GET', '/api/subjects'],
  'subjects.create': ['POST', '/api/subjects'],
  'subjects.update': ['PATCH', '/api/subjects/:id'],
  'subjects.remove': ['DELETE', '/api/subjects/:id'],
  'levels.index': ['GET', '/api/levels'],
  'levels.create': ['POST', '/api/levels'],
  'levels.sort': ['PUT', '/api/levels/order'],
  'levels.update': ['PATCH', '/api/levels/:id'],
  'levels.remove': ['DELETE', '/api/levels/:id'],
  'staff.index': ['GET', '/api/staff'],
  'staff.give': ['POST', '/api/staff'],
  'staff.end': ['POST', '/api/staff/:id/end'],
  'staff.alerts': ['GET', '/api/staff/alerts'],
  'delegations.index': ['GET', '/api/delegations'],
  'delegations.colleagues': ['GET', '/api/colleagues'],
  'delegations.lend': ['POST', '/api/delegations'],
  'delegations.revoke': ['DELETE', '/api/delegations/:id'],
  'logs.security': ['GET', '/api/logs/security'],
  'logs.accesses': ['GET', '/api/logs/accesses'],
  'imports.index': ['GET', '/api/imports'],
  'imports.create': ['POST', '/api/imports'],
  'imports.show': ['GET', '/api/imports/:id'],
  'imports.state': ['GET', '/api/imports/:id/state'],
  'imports.cancel': ['DELETE', '/api/imports/:id'],
  'imports.items': ['GET', '/api/imports/:id/items'],
  'imports.decide': ['PUT', '/api/imports/:id/decisions'],
  'imports.apply': ['POST', '/api/imports/:id/apply'],
  'imports.check': ['POST', '/api/imports/:id/check'],
  'import_files.add': ['POST', '/api/imports/:id/files'],
  'import_files.add_official': ['POST', '/api/imports/:id/official-files'],
  'import_files.remove': ['DELETE', '/api/imports/:id/files/:fileId'],
  'import_files.choose_columns': [
    'PUT',
    '/api/imports/:id/files/:fileId/columns',
  ],
  'school.update': ['PUT', '/api/school'],
  'school.replace_logo': ['PUT', '/api/school/logo'],
  'school.remove_logo': ['DELETE', '/api/school/logo'],
  'right_settings.index': ['GET', '/api/settings/rights'],
  'right_settings.update': ['PUT', '/api/settings/rights/:key'],
  'groups.index': ['GET', '/api/groups'],
  'groups.overview': ['GET', '/api/years/:id/groups'],
  'groups.show': ['GET', '/api/groups/:id'],
  'courses.index': ['GET', '/api/years/:id/courses'],
  'courses.create': ['POST', '/api/years/:id/courses'],
  'courses.set_hours': ['PUT', '/api/years/:id/course-hours'],
  'courses.show': ['GET', '/api/courses/:id'],
  'courses.update': ['PUT', '/api/courses/:id'],
  'courses.remove': ['DELETE', '/api/courses/:id'],
  'enrolments.create': ['POST', '/api/groups/:id/new-pupils'],
  'enrolments.enrol': ['POST', '/api/groups/:id/pupils'],
  'enrolments.remove': ['POST', '/api/groups/:id/pupils/remove'],
  'enrolments.depart': ['POST', '/api/departures'],
  'enrolments.cancel_departure': ['POST', '/api/departures/cancel'],
  'enrolments.change_class': ['POST', '/api/class-changes'],
  'groups.create': ['POST', '/api/years/:id/groups'],
  'groups.update': ['PATCH', '/api/groups/:id'],
  'groups.remove': ['DELETE', '/api/groups/:id'],
  'groups.choose_head_teachers': ['PUT', '/api/groups/:id/head-teachers'],
  'teachers.index': ['GET', '/api/teachers'],
  'enrolments.unplaced': ['GET', '/api/years/:id/unplaced-pupils'],
  'enrolments.placements': ['GET', '/api/years/:id/placements'],
  'school_years.index': ['GET', '/api/years'],
  'school_years.show': ['GET', '/api/years/:id'],
  'school_years.create': ['POST', '/api/years'],
  'school_years.update': ['PATCH', '/api/years/:id'],
  'next_year.copy': ['POST', '/api/years/:id/copy'],
  'next_year.preparation': ['GET', '/api/years/:id/preparation'],
  'rooms.index': ['GET', '/api/rooms'],
  'rooms.create': ['POST', '/api/rooms'],
  'rooms.update': ['PATCH', '/api/rooms/:id'],
  'rooms.remove': ['DELETE', '/api/rooms/:id'],
  'sites.index': ['GET', '/api/sites'],
  'sites.create': ['POST', '/api/sites'],
  'sites.update': ['PATCH', '/api/sites/:id'],
  'sites.remove': ['DELETE', '/api/sites/:id'],
  'room_types.index': ['GET', '/api/room-types'],
  'room_types.create': ['POST', '/api/room-types'],
  'room_types.update': ['PATCH', '/api/room-types/:id'],
  'room_types.remove': ['DELETE', '/api/room-types/:id'],
  'term_plans.create': ['POST', '/api/years/:id/term-plans'],
  'term_plans.update': ['PUT', '/api/term-plans/:id'],
  'term_plans.remove': ['DELETE', '/api/term-plans/:id'],
  'closures.create': ['POST', '/api/years/:id/closures'],
  'closures.read_official': ['GET', '/api/years/:id/official-closures'],
  'closures.create_many': ['POST', '/api/years/:id/closures/batch'],
  'closures.update': ['PATCH', '/api/closures/:id'],
  'closures.remove': ['DELETE', '/api/closures/:id'],
  'people.index': ['GET', '/api/people'],
  'people.show': ['GET', '/api/people/:id'],
  'people.update': ['PATCH', '/api/people/:id'],
  'people.update_staff': ['PATCH', '/api/staff/people/:id'],
  'pupils.show': ['GET', '/api/pupils/:id'],
  'guardians.add': ['POST', '/api/pupils/:id/guardians'],
  'guardians.change_access': ['PUT', '/api/pupils/:id/guardians/:guardianId'],
  'accounts.disable': ['POST', '/api/people/:id/account/disable'],
  'accounts.enable': ['POST', '/api/people/:id/account/enable'],
  'accounts.remove_second_step': ['DELETE', '/api/people/:id/account/mfa'],
  'accounts.issue_codes': ['POST', '/api/accounts/codes'],
  'recovery_email.show': ['GET', '/api/account/recovery-email'],
  'recovery_email.ask': ['POST', '/api/account/recovery-email'],
  'recovery_email.confirm': ['POST', '/api/account/recovery-email/confirm'],
  'recovery_email.remove': ['DELETE', '/api/account/recovery-email'],
  'my_account.change_password': ['POST', '/api/account/password'],
  'my_account.list_sessions': ['GET', '/api/account/sessions'],
  'my_account.close_session': ['DELETE', '/api/account/sessions/:id'],
  'my_account.close_other_sessions': ['DELETE', '/api/account/sessions'],
  'my_account.list_events': ['GET', '/api/account/events'],
} as const satisfies {
  [Name in keyof Api]?: readonly [Api[Name]['method'], Api[Name]['url']];
};

export type RouteName = keyof typeof ROUTES;
export type Response<Name extends RouteName> = Api[Name]['response'];

type Part = 'params' | 'query' | 'body';
type IsOptional<Value> = Record<never, never> extends Value ? true : false;
type Input<Name extends RouteName> = {
  [
    Key in Part as IsOptional<Api[Name][Key]> extends true ? never : Key
  ]: Api[Name][Key];
} & {
  [
    Key in Part as IsOptional<Api[Name][Key]> extends true ? Key : never
  ]?: Api[Name][Key];
};
type Arguments<Name extends RouteName> =
  IsOptional<Input<Name>> extends true
    ? [input?: Input<Name>]
    : [input: Input<Name>];

interface RawInput {
  params?: Record<string, string | number>;
  query?: Record<string, string | number | null | undefined>;
  body?: object;
}

/**
 * Why a call failed: refused by the API, or never answered by it.
 */
export class ApiFailure extends Error {
  constructor(
    readonly kind: 'refused' | 'unreachable',
    readonly code = '',
    readonly fields: { field: string; rule: string }[] = [],
    /** Time to wait before the next try, in seconds */
    readonly retryAfter: number | null = null,
    /** Proof to give before trying again */
    readonly needs: 'code' | 'password' | null = null,
    /** Who stops a change about several people */
    readonly personId: string | null = null,
  ) {
    super(code || kind);
  }
}

/**
 * A proxy or another site can answer in place of the API: only its own shape is trusted.
 */
function readFailure(error: unknown): ApiFailure {
  if (error instanceof ApiFailure) return error;
  if (!(error instanceof HttpErrorResponse))
    return new ApiFailure('unreachable');
  const body = error.error as Partial<ApiError> | null;
  if (body?.success !== false || !body.error?.code)
    return new ApiFailure('unreachable');
  const wait = Number(error.headers.get('Retry-After'));
  return new ApiFailure(
    'refused',
    body.error.code,
    body.error.fields ?? [],
    wait > 0 ? wait : null,
    body.error.needs ?? null,
    body.error.personId ?? null,
  );
}

/**
 * The only way to talk to the API.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);
  private readonly closed = new Subject<void>();
  private readonly unfinished = new Subject<void>();
  private readonly refusals = new Subject<void>();
  private readonly answers = new Subject<void>();

  /** The API says that nobody is signed in any more */
  readonly signedOut = this.closed.asObservable();

  /** The API wants the second step before anything else */
  readonly stepMissing = this.unfinished.asObservable();

  /** The API refuses an action that the page thought allowed */
  readonly rightMissing = this.refusals.asObservable();

  /** The API has accepted a call: it has seen the person */
  readonly answered = this.answers.asObservable();

  call<Name extends RouteName>(
    name: Name,
    ...[input]: Arguments<Name>
  ): Observable<Response<Name>> {
    const [method, pattern] = ROUTES[name];
    const { params = {}, query = {}, body } = (input ?? {}) as RawInput;
    const url = pattern.replace(/:(\w+)/g, (_, key: string) =>
      encodeURIComponent(params[key]),
    );
    const search = Object.fromEntries(
      Object.entries(query).filter(
        (entry): entry is [string, string | number] => Boolean(entry[1]),
      ),
    );
    return this.http
      .request<Answer<Response<Name>> | null>(method, url, {
        body,
        params: search,
        observe: 'response',
      })
      .pipe(
        timeout(body instanceof FormData ? UPLOAD_TIMEOUT_MS : TIMEOUT_MS),
        map((response) => this.readData(response)),
        catchError((error: unknown) => {
          const failure = readFailure(error);
          if (failure.code === 'E_SIGNED_OUT') this.closed.next();
          if (failure.code === 'E_MFA_REQUIRED') this.unfinished.next();
          if (failure.code === 'E_RIGHT_MISSING') this.refusals.next();
          return throwError(() => failure);
        }),
      );
  }

  private readData<Data>({ body }: HttpResponse<Answer<Data> | null>) {
    if (body?.success !== true) throw new ApiFailure('unreachable');
    this.answers.next();
    return body.data;
  }
}
