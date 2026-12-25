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
  AeInput,
  AeRadioGroup,
  AeTag,
  ChoiceOption,
} from '@gadia/aether-ui';
import { concat, last, map, Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { NameSearch } from '@shared/name-search';
import { nameOf } from '@shared/person-name';
import { listed } from '@shared/texts';

type Kind = 'class' | 'group';
type Levels = Response<'levels.index'>;
type Teacher = Response<'teachers.index'>[number];
type Head = Pick<Teacher, 'id' | 'firstName' | 'lastName'>;

const KINDS: ChoiceOption<Kind>[] = [
  {
    value: 'class',
    label: 'Une classe',
    hint: 'Un élève n’en a qu’une à la fois.',
  },
  {
    value: 'group',
    label: 'Un groupe',
    hint: 'Pour une langue, une option ou un demi-groupe.',
  },
];

/**
 * Creates a class or a group, or changes one. The kind never changes afterwards.
 */
@Component({
  selector: 'gadia-group-form',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeInput,
    AeRadioGroup,
    AeTag,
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
      @if (!group()) {
        <ae-field label="Que voulez-vous créer ?">
          <ae-radio-group
            label="Que voulez-vous créer ?"
            [options]="kinds"
            [value]="kind()"
            (valueChange)="kind.set($event ?? 'class')"
          />
        </ae-field>
      }
      <ae-field
        label="Nom"
        [help]="
          kind() === 'class'
            ? 'Par exemple 2de A'
            : 'Par exemple Espagnol 2de 1'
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
      <ae-field
        [label]="
          kind() === 'class' ? 'Niveau de la classe' : 'Niveau du groupe'
        "
      >
        <select #level aeInput (change)="levelId.set(level.value)">
          <option value="">Sans niveau</option>
          @for (one of known(); track one.id) {
            <option [value]="one.id" [selected]="one.id === levelId()">
              {{ one.name }}
            </option>
          }
        </select>
      </ae-field>
      @if (group() && kind() === 'class') {
        <fieldset class="flex flex-col gap-3">
          <legend class="ae-label mb-1">Professeur principal</legend>
          @if (heads().length) {
            <ul
              class="flex flex-wrap gap-2"
              aria-label="Professeurs principaux"
            >
              @for (head of heads(); track head.id) {
                <li>
                  <ae-tag
                    removable
                    [removeLabel]="'Retirer ' + nameOf(head)"
                    (removed)="removeHead(head.id)"
                    >{{ nameOf(head) }}</ae-tag
                  >
                </li>
              }
            </ul>
          }
          <gadia-name-search
            label="Chercher un professeur"
            [ask]="findTeachers"
            [describe]="describeTeacher"
            (picked)="addHead($event)"
          />
        </fieldset>
      }
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Annuler</button>
        <button aeButton variant="primary" type="submit" [loading]="sending()">
          {{ group() ? 'Enregistrer' : 'Créer' }}
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GroupForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);

  readonly yearId = input.required<string>();

  /** Null to create one */
  readonly group = input<Response<'groups.show'> | null>(null);

  /** Read here when the page does not know them */
  readonly levels = input<Levels | null>(null);

  /** Gives the class or the group, new or not */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly kinds = KINDS;
  protected readonly nameOf = nameOf;
  protected readonly kind = linkedSignal<Kind>(
    () => this.group()?.kind ?? 'class',
  );
  protected readonly name = linkedSignal(() => this.group()?.name ?? '');
  protected readonly levelId = linkedSignal(
    () => this.group()?.level?.id ?? '',
  );
  protected readonly heads = linkedSignal<Head[]>(
    () => this.group()?.headTeachers ?? [],
  );
  private readonly read = signal<Levels>([]);
  protected readonly known = computed(() => this.levels() ?? this.read());
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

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
        this.problem.set(describeFailure(failure)),
    });
  }

  /** Only those who already work here: the others must first be given a course */
  protected readonly findTeachers = (search: string) =>
    this.api
      .call('teachers.index', { query: { search } })
      .pipe(map((teachers) => teachers.filter(({ isNew }) => !isNew)));

  protected readonly describeTeacher = ({ subjects }: Teacher) =>
    listed(subjects);

  protected addHead(teacher: Head) {
    this.removeHead(teacher.id);
    this.heads.update((heads) => [...heads, teacher]);
  }

  protected removeHead(id: string) {
    this.heads.update((heads) => heads.filter((head) => head.id !== id));
  }

  protected submit() {
    if (this.sending()) return;
    if (!this.name().trim()) return this.problem.set('Donnez un nom.');
    const group = this.group();
    if (group) return this.send(this.change(group), () => group.id);
    const request = {
      params: { id: this.yearId() },
      body: {
        name: this.name().trim(),
        kind: this.kind(),
        levelId: this.levelId() || null,
      },
    };
    this.send(this.api.call('groups.create', request), ({ id }) => id);
  }

  /** Only sends what is different: a colleague can be changing the rest */
  private change(group: Response<'groups.show'>) {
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
    change: Observable<Result>,
    idOf: (result: Result) => string,
  ) {
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(change).subscribe({
      next: (result) => this.saved.emit(idOf(result)),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }
}
