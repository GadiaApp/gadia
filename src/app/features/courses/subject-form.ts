import {
  ChangeDetectionStrategy,
  Component,
  computed,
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
  AeFooter,
  AeInput,
  AeModal,
} from '@gadia/aether-ui';
import { Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';

type Subject = Response<'subjects.index'>[number];

/** Names of the colours of the design system, in the order of their numbers */
const COLOURS = [
  'Violet',
  'Rose',
  'Vert d’eau',
  'Bleu',
  'Orange foncé',
  'Prune',
  'Orange',
  'Vert',
  'Vert sapin',
  'Magenta',
  'Bleu nuit',
  'Ocre',
  'Indigo',
  'Gris',
].map((name, index) => ({ name, number: index + 1 }));

/** A field that follows the saved value, until somebody changes it */
const fieldOf = <Value>(saved: () => Value) =>
  linkedSignal<Value, Value>({
    source: saved,
    computation: (value, before) =>
      before && before.value !== before.source ? before.value : value,
  });

/** What the page does once a subject is saved. Without an id, it no longer exists. */
export interface SavedSubject {
  id: string | null;
  text: string;
}

/**
 * Creates a subject of the school, changes it or deletes it. A name is enough: the API picks
 * the rest.
 */
@Component({
  selector: 'gadia-subject-form',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeFooter,
    AeInput,
    AeModal,
  ],
  template: `
    <ae-modal
      [heading]="subject() ? 'Modifier la matière' : 'Créer une matière'"
      description="Une matière n’existe qu’une fois, pour toutes les classes."
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <form
        class="flex flex-col gap-4"
        novalidate
        (submit)="$event.preventDefault(); submit()"
      >
        @if (problem()) {
          <ae-banner tone="danger">{{ problem() }}</ae-banner>
        }
        <ae-field label="Nom de la matière">
          <input
            #nameField
            aeInput
            maxlength="100"
            autocomplete="off"
            [value]="name()"
            (input)="name.set(nameField.value)"
          />
        </ae-field>
        <ae-field
          label="Abréviation"
          help="Pour les endroits étroits, comme l’emploi du temps. Sans elle, Gadia reprend le début du nom."
        >
          <input
            #shortField
            aeInput
            maxlength="20"
            autocomplete="off"
            [value]="shortName()"
            (input)="shortName.set(shortField.value)"
          />
        </ae-field>
        <ae-field
          label="Code national"
          help="Facultatif. Il sert à reconnaître la matière dans les fichiers de l’Éducation nationale."
        >
          <input
            #codeField
            aeInput
            maxlength="20"
            autocomplete="off"
            [value]="code()"
            (input)="code.set(codeField.value)"
          />
        </ae-field>
        <fieldset class="flex flex-col gap-2">
          <legend class="ae-label mb-1">Couleur</legend>
          <div class="gadia-colours">
            @for (one of colours; track one.number) {
              <input
                type="radio"
                name="subject-colour"
                [class]="'gadia-colour subject-' + one.number"
                [value]="one.number"
                [checked]="one.number === colour()"
                [attr.aria-label]="one.name"
                [title]="one.name"
                (change)="colour.set(one.number)"
              />
            }
          </div>
          <p class="ae-small ae-muted">
            {{ colourName() || 'Sans choix, Gadia prend la moins utilisée.' }}
          </p>
        </fieldset>
        @if (subject()) {
          <ae-checkbox
            label="Proposer cette matière dans les nouveaux enseignements"
            [value]="isActive()"
            (valueChange)="isActive.set(!!$event)"
          />
        }
        <button type="submit" hidden></button>
      </form>
      <ng-container aeFooter>
        @if (isDeleting()) {
          <button aeButton (click)="isDeleting.set(false)">Garder</button>
          <button
            aeButton
            variant="danger"
            [loading]="sending()"
            (click)="remove()"
          >
            Supprimer cette matière
          </button>
        } @else {
          @if (subject()) {
            <button
              aeButton
              variant="danger-quiet"
              class="mr-auto"
              (click)="isDeleting.set(true)"
            >
              Supprimer
            </button>
          }
          <button aeButton (click)="closed.emit()">Annuler</button>
          <button
            aeButton
            variant="primary"
            [loading]="sending()"
            (click)="submit()"
          >
            {{ subject() ? 'Enregistrer' : 'Créer' }}
          </button>
        }
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SubjectForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);

  /** Null to create one */
  readonly subject = input<Subject | null>(null);

  readonly saved = output<SavedSubject>();
  readonly closed = output<void>();

  protected readonly colours = COLOURS;
  protected readonly name = fieldOf(() => this.subject()?.name ?? '');
  protected readonly shortName = fieldOf(() => this.subject()?.shortName ?? '');
  protected readonly code = fieldOf(() => this.subject()?.code ?? '');
  protected readonly colour = fieldOf(() => this.subject()?.colour ?? null);
  protected readonly isActive = fieldOf(() => this.subject()?.isActive ?? true);
  protected readonly colourName = computed(
    () => COLOURS.find(({ number }) => number === this.colour())?.name,
  );
  protected readonly isDeleting = signal(false);
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  protected submit() {
    if (this.sending()) return;
    const name = this.name().trim();
    if (!name) return this.problem.set('Donnez un nom.');
    const subject = this.subject();
    if (!subject) return this.create(name);
    const body = this.changesOf(subject, name);
    if (!Object.keys(body).length) return this.closed.emit();
    this.send(
      this.api.call('subjects.update', { params: { id: subject.id }, body }),
      () => ({ id: subject.id, text: `${name} a changé.` }),
    );
  }

  private create(name: string) {
    const [shortName, code] = [this.shortName().trim(), this.code().trim()];
    const colour = this.colour();
    const body = {
      name,
      ...(shortName && { shortName }),
      ...(code && { code }),
      ...(colour && { colour }),
    };
    this.send(this.api.call('subjects.create', { body }), ({ id }) => ({
      id,
      text: `${name} est créée. Ajoutez-lui des classes.`,
    }));
  }

  /** Only what is different: a colleague can be changing the rest */
  private changesOf(subject: Subject, name: string) {
    const [shortName, code] = [this.shortName().trim(), this.code().trim()];
    const [colour, isActive] = [this.colour(), this.isActive()];
    return {
      ...(name !== subject.name && { name }),
      ...(shortName && shortName !== subject.shortName && { shortName }),
      ...(code !== (subject.code ?? '') && { code: code || null }),
      ...(colour !== subject.colour && { colour }),
      ...(isActive !== subject.isActive && { isActive }),
    };
  }

  protected remove() {
    const subject = this.subject();
    if (!subject || this.sending()) return;
    this.send(
      this.api.call('subjects.remove', { params: { id: subject.id } }),
      () => ({ id: null, text: `${subject.name} est supprimée.` }),
    );
  }

  private send<Result>(
    change: Observable<Result>,
    describe: (result: Result) => SavedSubject,
  ) {
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(change).subscribe({
      next: (result) => this.saved.emit(describe(result)),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }
}
