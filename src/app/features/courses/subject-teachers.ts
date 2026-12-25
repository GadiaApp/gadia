import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeFooter,
  AeModal,
  AeTag,
  AeToaster,
} from '@gadia/aether-ui';
import { map, Subscription } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { describeFound, FoundTeacher } from '@shared/course-texts';
import { NameSearch } from '@shared/name-search';
import { nameOf } from '@shared/person-name';
import { listed } from '@shared/texts';

/**
 * Who can teach a subject. They are offered first when a class needs a teacher; being here
 * shows them no pupil.
 */
@Component({
  selector: 'gadia-subject-teachers',
  imports: [AeBanner, AeButton, AeFooter, AeModal, AeTag, NameSearch],
  template: `
    <section class="ae-card">
      <div class="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div class="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5">
          <h2 class="ae-subheading">Professeurs de la matière</h2>
          <p class="ae-ui min-h-[1lh]">
            @if (problem(); as text) {
              {{ text }}
            } @else if (teachers(); as list) {
              {{ names() || 'Personne pour le moment.' }}
            }
          </p>
        </div>
        @if (problem()) {
          <button aeButton size="sm" (click)="read()">Réessayer</button>
        } @else if (teachers()) {
          <button aeButton size="sm" (click)="open()">
            Choisir les professeurs
          </button>
        }
      </div>
    </section>
    @if (chosen(); as people) {
      <ae-modal
        [heading]="'Professeurs : ' + subject().name"
        description="Gadia les propose en premier quand une classe a besoin d’un professeur."
        [open]="true"
        (openChange)="$event || chosen.set(null)"
      >
        <div class="flex flex-col gap-4">
          @if (refusal()) {
            <ae-banner tone="danger">{{ refusal() }}</ae-banner>
          }
          @if (people.length) {
            <ul class="flex flex-wrap gap-2" aria-label="Professeurs choisis">
              @for (person of people; track person.id) {
                <li>
                  <ae-tag
                    removable
                    [removeLabel]="'Retirer ' + nameOf(person)"
                    (removed)="remove(person.id)"
                    >{{ nameOf(person) }}</ae-tag
                  >
                </li>
              }
            </ul>
          }
          <gadia-name-search
            label="Ajouter un professeur"
            [ask]="find"
            [describe]="describeFound"
            (picked)="add($event)"
          />
          <p class="ae-small ae-muted">
            Cette liste ne donne accès à aucun élève, et retirer quelqu’un ne
            change pas ses classes.
          </p>
        </div>
        <ng-container aeFooter>
          <button aeButton (click)="chosen.set(null)">Annuler</button>
          <button
            aeButton
            variant="primary"
            [loading]="sending()"
            (click)="save()"
          >
            Enregistrer
          </button>
        </ng-container>
      </ae-modal>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubjectTeachers {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly toaster = inject(AeToaster);

  /** Read again at each change of the page: a new course can add somebody */
  readonly subject = input.required<{ id: string; name: string }>();

  protected readonly nameOf = nameOf;
  protected readonly describeFound = describeFound;

  /** Null until the first answer */
  protected readonly teachers = signal<FoundTeacher[] | null>(null);
  protected readonly names = computed(() =>
    listed((this.teachers() ?? []).map(nameOf)),
  );
  protected readonly problem = signal('');

  /** Those of the window, or null while it is closed */
  protected readonly chosen = signal<FoundTeacher[] | null>(null);
  protected readonly refusal = signal('');
  protected readonly sending = signal(false);
  private reading = Subscription.EMPTY;

  constructor() {
    effect((onCleanup) => {
      this.subject();
      untracked(() => this.read());
      onCleanup(() => this.reading.unsubscribe());
    });
  }

  protected read() {
    this.reading.unsubscribe();
    this.problem.set('');
    this.reading = this.api
      .call('subject_teachers.show', { params: { id: this.subject().id } })
      .subscribe({
        next: (teachers) => this.teachers.set(teachers),
        error: (failure: ApiFailure) =>
          this.problem.set(describeFailure(failure)),
      });
  }

  protected open() {
    this.refusal.set('');
    this.chosen.set(this.teachers());
  }

  protected readonly find = (search: string) => {
    const known = new Set(this.chosen()?.map(({ id }) => id));
    return this.api
      .call('teachers.index', { query: { search } })
      .pipe(map((people) => people.filter(({ id }) => !known.has(id))));
  };

  protected add(person: FoundTeacher) {
    this.remove(person.id);
    this.chosen.update((people) => people && [...people, person]);
  }

  protected remove(id: string) {
    this.chosen.update(
      (people) => people?.filter((one) => one.id !== id) ?? null,
    );
  }

  protected save() {
    const teacherIds = this.chosen()?.map(({ id }) => id);
    if (!teacherIds || this.sending()) return;
    this.refusal.set('');
    this.sending.set(true);
    this.proof
      .before(
        this.api.call('subject_teachers.update', {
          params: { id: this.subject().id },
          body: { teacherIds },
        }),
      )
      .subscribe({
        next: () => {
          this.chosen.set(null);
          this.toaster.show('Les professeurs de la matière sont enregistrés.', {
            tone: 'success',
          });
          this.read();
        },
        error: (failure: ApiFailure) => {
          this.sending.set(false);
          this.refusal.set(describeFailure(failure));
        },
        complete: () => this.sending.set(false),
      });
  }
}
