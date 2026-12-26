import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeInput,
  AeTag,
} from '@gadia/aether-ui';
import { map, Observable } from 'rxjs';

import { Abilities } from '@core/abilities';
import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { SchoolYear } from '@core/school-years';
import { dayWithin, formatDay } from '@shared/dates';
import { NameSearch } from '@shared/name-search';
import { listedName } from '@shared/person-name';
import { listed } from '@shared/texts';

import {
  describeMove,
  describeRefusal,
  Done,
  NamedPupil,
} from './enrolment-texts';
import { byFormerClass, FormerClass } from './former-class';
import { GroupChoice, GroupSelect } from './group-select';

interface Candidate extends NamedPupil {
  detail: string;
  formerClass: string | null;
}

/**
 * Enrols pupils from the sheet of a class or a group. They come from the pupils without a
 * class, from another class when it is for a group, or from a search by name.
 */
@Component({
  selector: 'gadia-enrol-pupils',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeInput,
    AeTag,
    FormerClass,
    GroupSelect,
    NameSearch,
  ],
  template: `
    <form
      class="flex flex-col gap-4"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      @if (searched().length) {
        <ul class="flex flex-wrap gap-2" aria-label="Élèves cherchés">
          @for (pupil of searched(); track pupil.id) {
            <li>
              <ae-tag
                removable
                [removeLabel]="'Retirer ' + listedName(pupil)"
                (removed)="choose(pupil, false)"
                >{{ listedName(pupil) }}</ae-tag
              >
            </li>
          }
        </ul>
      }
      @if (group().kind === 'group') {
        <gadia-group-select
          label="Choisir dans une classe"
          kind="class"
          [yearId]="year().id"
          [levelId]="group().level?.id"
          [(chosen)]="source"
        />
      }
      @if (waiting.names().length) {
        <gadia-former-class
          [names]="waiting.names()"
          [(chosen)]="waiting.chosen"
        />
        @if (waiting.chosen() && offered().length > 1) {
          <button
            aeButton
            type="button"
            size="sm"
            class="self-start"
            (click)="chooseAll()"
          >
            Cocher les {{ offered().length }} élèves
          </button>
        }
      }
      @if (offered().length) {
        <fieldset class="flex flex-col">
          <legend class="ae-label mb-1">
            {{ source()?.name ?? 'Élèves sans classe' }}
          </legend>
          <div class="max-h-[16rem] overflow-y-auto">
            @for (pupil of offered(); track pupil.id) {
              <ae-checkbox
                class="block"
                [label]="listedName(pupil)"
                [hint]="pupil.detail || undefined"
                [value]="chosen().has(pupil.id)"
                (valueChange)="choose(pupil, $event)"
              />
            }
          </div>
        </fieldset>
      } @else if (isRead() && !canSearch()) {
        <p class="ae-ui ae-muted">Aucun élève à inscrire ici.</p>
      }
      @if (canSearch()) {
        <gadia-name-search
          label="Chercher un élève par son nom"
          [ask]="findPupils"
          [describe]="detailOf"
          (picked)="choose($event, true)"
        />
      }
      @if (group().kind === 'class' && !waiting.names().length) {
        <p class="ae-small ae-muted">
          Pour un élève qui a déjà une classe, ouvrez sa classe actuelle et
          choisissez « Changer de classe ».
        </p>
      }
      <ae-field label="Premier jour">
        <input
          #date
          aeInput
          type="date"
          [min]="year().startsOn"
          [max]="year().endsOn"
          [value]="day()"
          (input)="day.set(date.value)"
        />
      </ae-field>
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Annuler</button>
        <button aeButton variant="primary" type="submit" [loading]="sending()">
          {{
            chosen().size > 1
              ? 'Inscrire ' + chosen().size + ' élèves'
              : 'Inscrire'
          }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EnrolPupils {
  private readonly api = inject(ApiClient);
  private readonly abilities = inject(Abilities);
  private readonly proof = inject(Proof);

  readonly group = input.required<Response<'groups.show'>>();
  readonly year = input.required<SchoolYear>();
  readonly saved = output<Done>();
  readonly closed = output<void>();

  protected readonly listedName = listedName;

  /** A class only takes the pupils who have none, and they are all listed */
  protected readonly canSearch = computed(
    () =>
      this.group().kind === 'group' &&
      this.abilities.can('family_account.manage'),
  );
  protected readonly source = signal<GroupChoice | null>(null);
  protected readonly isRead = signal(false);
  private readonly candidates = signal<Candidate[]>([]);
  protected readonly chosen = signal<ReadonlyMap<string, Candidate>>(new Map());
  protected readonly day = linkedSignal(() => dayWithin(this.year()));
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  protected readonly waiting = byFormerClass(
    computed(() => {
      const here = new Set(this.group().pupils.map(({ id }) => id));
      return this.candidates().filter(({ id }) => !here.has(id));
    }),
  );
  protected readonly offered = this.waiting.shown;

  /** Chosen, but not in the list that is shown */
  protected readonly searched = computed(() => {
    const shown = new Set(this.offered().map(({ id }) => id));
    return [...this.chosen().values()].filter(({ id }) => !shown.has(id));
  });

  constructor() {
    effect((onCleanup) => {
      const asked = this.readCandidates()?.subscribe({
        next: (candidates) => {
          this.candidates.set(candidates);
          this.isRead.set(true);
        },
        error: (failure: ApiFailure) =>
          this.problem.set(describeFailure(failure)),
      });
      onCleanup(() => {
        asked?.unsubscribe();
        this.candidates.set([]);
      });
    });
  }

  private readCandidates(): Observable<Candidate[]> | null {
    if (this.group().kind === 'class')
      return this.api
        .call('enrolments.unplaced', { params: { id: this.year().id } })
        .pipe(
          map((pupils) =>
            pupils.map(({ birthDate, groups, ...pupil }) => ({
              ...pupil,
              detail: [
                birthDate && `Né le ${formatDay(birthDate)}`,
                listed(groups),
              ]
                .filter(Boolean)
                .join(', '),
            })),
          ),
        );
    const source = this.source();
    if (!source) return null;
    return this.api.call('groups.show', { params: { id: source.id } }).pipe(
      map(({ pupils }) =>
        pupils.map(({ id, firstName, lastName }) => ({
          id,
          firstName,
          lastName,
          detail: '',
          formerClass: null,
        })),
      ),
    );
  }

  protected readonly detailOf = ({ detail }: Candidate) => detail;

  protected readonly findPupils = (search: string): Observable<Candidate[]> =>
    this.api.call('people.index', { query: { search, kind: 'pupil' } }).pipe(
      map(({ people }) =>
        people.map(({ id, firstName, lastName, classes }) => ({
          id,
          firstName,
          lastName,
          detail: listed(classes) || 'Sans classe',
          formerClass: null,
        })),
      ),
    );

  protected choose(pupil: Candidate, isChosen: boolean) {
    const chosen = new Map(this.chosen());
    if (isChosen) chosen.set(pupil.id, pupil);
    else chosen.delete(pupil.id);
    this.chosen.set(chosen);
  }

  protected chooseAll() {
    for (const pupil of this.offered()) this.choose(pupil, true);
  }

  protected submit() {
    if (this.sending()) return;
    const [pupils, from] = [[...this.chosen().values()], this.day()];
    if (!pupils.length)
      return this.problem.set('Choisissez au moins un élève.');
    if (!from) return this.problem.set('Choisissez le premier jour.');
    const { id, name } = this.group();
    const body = { pupilIds: pupils.map((pupil) => pupil.id), from };
    this.problem.set('');
    this.sending.set(true);
    this.proof
      .before(this.api.call('enrolments.enrol', { params: { id }, body }))
      .subscribe({
        next: () => this.saved.emit({ text: describeMove(pupils, name, from) }),
        error: (failure: ApiFailure) => {
          this.sending.set(false);
          this.problem.set(describeRefusal(failure, pupils));
        },
        complete: () => this.sending.set(false),
      });
  }
}
