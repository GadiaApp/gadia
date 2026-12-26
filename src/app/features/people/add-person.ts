import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeField,
  AeRadioGroup,
  AeToaster,
  ChoiceOption,
} from '@gadia/aether-ui';
import { map, Observable } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { SchoolYears } from '@core/school-years';
import { GuardianForm } from '@features/person/guardian-form';
import { RoleForm } from '@features/staff/role-form';
import { Level } from '@features/staff/staff-role';
import { FoundName, NameSearch } from '@shared/name-search';
import { nameOf } from '@shared/person-name';
import { listed } from '@shared/texts';

import { NewPupilForm } from './new-pupil-form';

type Kind = 'pupil' | 'guardian' | 'staff';
type Pupil = Response<'pupils.show'>;

interface FoundPupil extends FoundName {
  detail: string;
}

/**
 * What somebody can add with their rights
 */
export function kindsToAdd(abilities: Abilities): ChoiceOption<Kind>[] {
  const canWrite = abilities.can('person.update');
  const options: (ChoiceOption<Kind> | false)[] = [
    canWrite &&
      abilities.can('pupil.enrol') &&
      abilities.can('structure.view') && {
        value: 'pupil',
        label: 'Élève',
        hint: 'Avec sa classe.',
      },
    canWrite &&
      abilities.can('pupil.identity') && {
        value: 'guardian',
        label: 'Responsable',
        hint: 'D’un élève déjà inscrit.',
      },
    abilities.can('staff.manage') && {
      value: 'staff',
      label: 'Membre du personnel',
      hint: 'Vie scolaire, direction ou administrateur.',
    },
  ];
  return options.filter((option) => option !== false);
}

/**
 * Adds a pupil, a guardian or a member of the staff. Nobody is created without a link to the
 * school: each of them is asked for theirs.
 */
@Component({
  selector: 'gadia-add-person',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeField,
    AeRadioGroup,
    GuardianForm,
    NameSearch,
    NewPupilForm,
    RoleForm,
    RouterLink,
  ],
  template: `
    @if (problem()) {
      <ae-banner tone="danger">{{ problem() }}</ae-banner>
    }
    @if (options.length > 1) {
      <ae-field label="Qui voulez-vous ajouter ?">
        <ae-radio-group
          label="Qui voulez-vous ajouter ?"
          [options]="options"
          [value]="kind()"
          (valueChange)="kind.set($event)"
        />
      </ae-field>
    }
    @switch (kind()) {
      @case ('pupil') {
        @if (year(); as current) {
          <gadia-new-pupil-form
            [year]="current"
            (saved)="open($event, 'Élève ajouté.')"
            (closed)="closed.emit()"
          />
        } @else {
          <ae-banner tone="info">
            Créez d’abord l’année scolaire et ses classes.
            @if (canManageYear()) {
              <a aeActions aeButton size="sm" routerLink="/annee"
                >Créer l’année</a
              >
            }
          </ae-banner>
        }
      }
      @case ('guardian') {
        @if (pupil(); as one) {
          <h3 class="ae-label">Responsable de {{ nameOf(one) }}</h3>
          <gadia-guardian-form
            [pupil]="one"
            [guardian]="null"
            (saved)="open(one.id)"
            (closed)="closed.emit()"
          />
        } @else {
          <gadia-name-search
            label="Élève concerné"
            [ask]="findPupils"
            [describe]="detailOf"
            (picked)="readPupil($event.id)"
          />
        }
      }
      @case ('staff') {
        @if (levels(); as known) {
          <gadia-role-form
            [levels]="known"
            (saved)="finish('Rôle donné. Créez son code depuis sa fiche.')"
            (closed)="closed.emit()"
          />
        }
      }
    }
  `,
  host: { class: 'flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddPerson {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly toaster = inject(AeToaster);

  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly nameOf = nameOf;
  private readonly abilities = inject(Abilities);
  protected readonly options = kindsToAdd(this.abilities);
  protected readonly canManageYear = computed(() =>
    this.abilities.can('structure.manage'),
  );
  protected readonly kind = signal<Kind | null>(
    this.options.length === 1 ? this.options[0].value : null,
  );
  protected readonly year = inject(SchoolYears).current;
  protected readonly pupil = signal<Pupil | null>(null);

  /** No role can be given before they are known: without any choice, it covers the school */
  protected readonly levels = signal<Level[] | null>(null);
  protected readonly problem = signal('');

  constructor() {
    effect(() => {
      const kind = this.kind();
      untracked(() => {
        this.problem.set('');
        this.pupil.set(null);
        if (kind === 'staff' && !this.levels()) this.readLevels();
      });
    });
  }

  protected readonly detailOf = ({ detail }: FoundPupil) => detail;

  protected readonly findPupils = (search: string): Observable<FoundPupil[]> =>
    this.api.call('people.index', { query: { search, kind: 'pupil' } }).pipe(
      map(({ people }) =>
        people.map(({ id, firstName, lastName, classes }) => ({
          id,
          firstName,
          lastName,
          detail: listed(classes) || 'Sans classe',
        })),
      ),
    );

  protected readPupil(id: string) {
    this.read(this.api.call('pupils.show', { params: { id } }), (pupil) =>
      this.pupil.set(pupil),
    );
  }

  private readLevels() {
    this.read(this.api.call('levels.index'), (levels) =>
      this.levels.set(levels),
    );
  }

  private read<Answer>(
    question: Observable<Answer>,
    keep: (answer: Answer) => void,
  ) {
    question.subscribe({
      next: keep,
      error: (failure: ApiFailure) =>
        this.problem.set(describeFailure(failure)),
    });
  }

  protected open(id: string, text?: string) {
    this.finish(text);
    this.router.navigate(['/personnes', id]);
  }

  protected finish(text?: string) {
    if (text) this.toaster.show(text, { tone: 'success' });
    this.saved.emit();
  }
}
