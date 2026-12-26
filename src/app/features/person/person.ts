import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeBadge, AeBanner, AeLink, AeSkeletonRows } from '@gadia/aether-ui';
import { map, Observable, of, Subscription, switchMap } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { PageLayout } from '@shared/page-layout';
import { PageSection } from '@shared/page-section';
import { nameOf } from '@shared/person-name';
import { ROLE_NAMES } from '@shared/roles';

import { AccountPanel } from './account-panel';
import { ACCESS_NAMES } from './guardian-access';
import { GuardiansPanel } from './guardians-panel';
import { RecordForm } from './record-form';
import { SchoolingPanel } from './schooling-panel';

interface File {
  person: Response<'people.show'>;
  pupil: Response<'pupils.show'> | null;
}

/**
 * Everything the school can see and change about a person.
 */
@Component({
  selector: 'gadia-person',
  imports: [
    AccountPanel,
    AeBadge,
    AeBanner,
    AeLink,
    AeSkeletonRows,
    GuardiansPanel,
    PageLayout,
    PageSection,
    RecordForm,
    RouterLink,
    SchoolingPanel,
  ],
  templateUrl: './person.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonPage {
  private readonly api = inject(ApiClient);
  private readonly abilities = inject(Abilities);

  readonly id = input.required<string>();

  protected readonly canEnrol = computed(() =>
    this.abilities.can('pupil.enrol'),
  );
  protected readonly names = ROLE_NAMES;
  protected readonly accessNames = ACCESS_NAMES;
  protected readonly nameOf = nameOf;
  protected readonly file = signal<File | null>(null);
  protected readonly problem = signal('');
  protected readonly groups = computed(() =>
    this.file()
      ?.pupil?.groups.map(({ name }) => name)
      .join(', '),
  );

  private pending = Subscription.EMPTY;

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        this.file.set(null);
        this.load();
      });
    });
    inject(DestroyRef).onDestroy(() => this.pending.unsubscribe());
  }

  /** What is shown stays until the answer, so that nothing typed is lost */
  protected load() {
    this.pending.unsubscribe();
    this.pending = this.read(this.id()).subscribe({
      next: (file) => {
        this.problem.set('');
        this.file.set(file);
      },
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  private read(id: string): Observable<File> {
    const params = { id };
    return this.api.call('people.show', { params }).pipe(
      switchMap((person) => {
        const isPupil =
          person.roles.includes('pupil') &&
          this.abilities.can('pupil.identity');
        if (!isPupil) return of({ person, pupil: null });
        return this.api
          .call('pupils.show', { params })
          .pipe(map((pupil) => ({ person, pupil })));
      }),
    );
  }
}
