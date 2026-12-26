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
  untracked,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeField,
  AeFooter,
  AeInput,
  AeModal,
  AeRadioGroup,
  ChoiceOption,
} from '@gadia/aether-ui';
import { concat, last, Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { SchoolYear, yearName } from '@core/school-years';
import { injectChange } from '@shared/change';
import { formatDay } from '@shared/dates';
import { ChosenTeacher, TeacherChoice } from '@shared/teacher-choice';
import { plain } from '@shared/texts';

type Kind = 'class' | 'group';
type Levels = Response<'levels.index'>;

const KINDS: ChoiceOption<Kind>[] = [
  {
    value: 'class',
    label: 'Une classe',
    hint: 'Un élève n’en a qu’une à la fois',
  },
  {
    value: 'group',
    label: 'Un groupe',
    hint: 'Langue, option ou demi-groupe',
  },
];

/** What the page does once a class or a group is saved */
export interface SavedGroup {
  id: string;
  text: string;
}

/**
 * Creates a class or a group, or changes one. The kind never changes afterwards.
 */
@Component({
  selector: 'gadia-group-form',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeFooter,
    AeInput,
    AeModal,
    AeRadioGroup,
    TeacherChoice,
  ],
  template: `
    <ae-modal
      [heading]="heading()"
      width="35rem"
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <form
        id="group"
        class="flex flex-col gap-4"
        novalidate
        (submit)="$event.preventDefault(); submit()"
      >
        @if (!group() && year().state === 'upcoming') {
          <ae-banner
            tone="info"
            icon="pencil-simple"
            [heading]="
              'Vous créez dans ' + yearName(year()) + ', en préparation.'
            "
          >
            Rien ne change pour les élèves et les professeurs avant le
            {{ formatDay(year().startsOn) }}.
          </ae-banner>
        }
        @if (change.problem()) {
          <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
        }
        @if (!group()) {
          <div class="flex flex-col gap-2">
            <ae-radio-group
              class="gadia-cards"
              label="Que voulez-vous créer ?"
              [options]="kinds"
              [value]="kind()"
              (valueChange)="kind.set($event ?? 'class')"
            />
            <p class="ae-small ae-muted">
              Ce choix ne change plus après la création.
            </p>
          </div>
        }
        <div class="flex flex-wrap gap-3">
          <ae-field
            class="flex-[1_1_200px]"
            label="Nom"
            [error]="twin()"
            [help]="
              group()
                ? ''
                : kind() === 'class'
                  ? 'Exemple : 2de H'
                  : 'Exemple : Italien 2de 1'
            "
          >
            <input
              #text
              aeInput
              maxlength="50"
              autocomplete="off"
              [value]="name()"
              (input)="name.set(text.value)"
            />
          </ae-field>
          <ae-field class="flex-[1_1_200px]" label="Niveau, facultatif">
            <select #level aeInput (change)="levelId.set(level.value)">
              <option value="">Aucun niveau</option>
              @for (one of known(); track one.id) {
                <option [value]="one.id" [selected]="one.id === levelId()">
                  {{ one.name }}
                </option>
              }
            </select>
          </ae-field>
        </div>
        @if (group() && kind() === 'class') {
          <gadia-teacher-choice
            heading="Professeurs principaux"
            empty="Aucun professeur principal."
            action="Ajouter un professeur principal"
            [staffOnly]="true"
            [(chosen)]="heads"
          />
        }
      </form>
      <ng-container aeFooter>
        @if (missing(); as reason) {
          <p class="ae-small ae-muted flex-1 self-center">{{ reason }}</p>
        }
        <button aeButton (click)="closed.emit()">Annuler</button>
        <button
          aeButton
          variant="primary"
          type="submit"
          form="group"
          [disabled]="!!missing()"
          [loading]="change.sending()"
        >
          {{
            group()
              ? 'Enregistrer'
              : kind() === 'class'
                ? 'Créer la classe'
                : 'Créer le groupe'
          }}
        </button>
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupForm {
  private readonly api = inject(ApiClient);
  protected readonly change = injectChange();

  readonly year = input.required<SchoolYear>();

  /** Null to create one */
  readonly group = input<Response<'groups.show'> | null>(null);

  /** Read here when the page does not know them */
  readonly levels = input<Levels | null>(null);

  /** Names of the classes and groups of the year, when the page knows them */
  readonly names = input<string[]>([]);

  readonly saved = output<SavedGroup>();
  readonly closed = output<void>();

  protected readonly kinds = KINDS;
  protected readonly yearName = yearName;
  protected readonly formatDay = formatDay;
  protected readonly kind = linkedSignal<Kind>(
    () => this.group()?.kind ?? 'class',
  );
  protected readonly name = linkedSignal(() => this.group()?.name ?? '');
  protected readonly levelId = linkedSignal(
    () => this.group()?.level?.id ?? '',
  );
  protected readonly heads = linkedSignal<ChosenTeacher[]>(
    () => this.group()?.headTeachers ?? [],
  );
  private readonly read = signal<Levels>([]);
  protected readonly known = computed(() => this.levels() ?? this.read());

  /** The name that the API has just refused */
  private readonly refused = signal<string | null>(null);

  protected readonly heading = computed(() => {
    if (!this.group()) return 'Créer une classe ou un groupe';
    return this.kind() === 'class'
      ? 'Modifier la classe'
      : 'Modifier le groupe';
  });
  protected readonly twin = computed(() => {
    const name = this.name().trim();
    const own = this.group()?.name;
    const taken = [...this.names(), this.refused() ?? '']
      .filter((one) => one && one !== own)
      .map(plain);
    return name && taken.includes(plain(name))
      ? `« ${name} » existe déjà en ${yearName(this.year())}.`
      : '';
  });
  protected readonly missing = computed(() => {
    if (!this.name().trim()) return 'Donnez un nom.';
    return this.twin() ? 'Ce nom est déjà pris.' : '';
  });

  constructor() {
    effect(() => {
      if (this.levels()) return;
      untracked(() => this.readLevels());
    });
  }

  private readLevels() {
    this.api.call('levels.index').subscribe({
      next: (levels) => this.read.set(levels),
      error: (failure: ApiFailure) =>
        this.change.problem.set(describeFailure(failure)),
    });
  }

  protected submit() {
    if (this.missing()) return;
    const [group, name] = [this.group(), this.name().trim()];
    const ending = this.kind() === 'class' ? 'e' : '';
    if (group)
      return this.send(name, this.update(group), () => ({
        id: group.id,
        text: `${name} est enregistré${ending}.`,
      }));
    const request = {
      params: { id: this.year().id },
      body: { name, kind: this.kind(), levelId: this.levelId() || null },
    };
    this.send(name, this.api.call('groups.create', request), ({ id }) => ({
      id,
      text: `${name} est créé${ending} en ${yearName(this.year())}. Inscrivez maintenant ses élèves.`,
    }));
  }

  /** Only sends what is different: a colleague can be changing the rest */
  private update(group: Response<'groups.show'>) {
    const params = { id: group.id };
    const [name, levelId] = [this.name().trim(), this.levelId()];
    const teacherIds = this.heads().map(({ id }) => id);
    const body = {
      ...(name !== group.name && { name }),
      ...(levelId !== (group.level?.id ?? '') && { levelId: levelId || null }),
    };
    const calls: Observable<null>[] = [];
    if (Object.keys(body).length)
      calls.push(this.api.call('groups.update', { params, body }));
    if (teacherIds.join() !== group.headTeachers.map(({ id }) => id).join())
      calls.push(
        this.api.call('groups.choose_head_teachers', {
          params,
          body: { teacherIds },
        }),
      );
    return concat(...calls).pipe(last(null, null));
  }

  private send<Result>(
    name: string,
    call: Observable<Result>,
    describe: (result: Result) => SavedGroup,
  ) {
    this.change.send(
      call,
      (result) => this.saved.emit(describe(result)),
      (failure) => {
        if (failure.code !== 'E_NAME_TAKEN') return describeFailure(failure);
        this.refused.set(name);
        return '';
      },
    );
  }
}
