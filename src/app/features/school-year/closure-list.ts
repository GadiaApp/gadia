import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeField,
  AeIconButton,
  AeInput,
} from '@gadia/aether-ui';

import { ApiClient } from '@core/api-client';
import { injectChange } from '@shared/change';
import { dayWithin, formatShortDay, Period } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { isWideScreen } from '@shared/wide-screen';

import { Closure, CLOSURE_KINDS, describeDays } from './calendar';
import { DeleteQuestion } from './delete-question';
import { OfficialClosures } from './official-closures';

type ClosureDraft = Omit<Closure, 'id'> & { id: string | null };

const kindName = (kind: Closure['kind']) =>
  CLOSURE_KINDS.find(({ value }) => value === kind)!.label;

/**
 * The days without lessons of a year: holidays, public holidays and bridges.
 */
@Component({
  selector: 'gadia-closure-list',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeIconButton,
    AeInput,
    DeleteQuestion,
    OfficialClosures,
  ],
  template: `
    <div
      class="flex min-h-[44px] flex-wrap items-center justify-between gap-x-3 gap-y-2"
    >
      <h2 class="ae-heading">Fermetures</h2>
      @if (canChange() && !draft()) {
        <div class="flex flex-wrap gap-2">
          <button
            aeButton
            icon="download-simple"
            class="flex-none"
            [size]="isWide() ? 'sm' : 'md'"
            (click)="importing.set(true)"
          >
            Importer le calendrier officiel
          </button>
          <button
            aeButton
            icon="plus"
            class="flex-none"
            [size]="isWide() ? 'sm' : 'md'"
            (click)="write(null)"
          >
            Ajouter une fermeture
          </button>
        </div>
      }
    </div>
    @if (importing()) {
      <gadia-official-closures
        [yearId]="year().id"
        [closures]="closures()"
        (saved)="importing.set(false); saved.emit($event)"
        (closed)="importing.set(false)"
      />
    }
    @if (change.problem()) {
      <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
    }
    <div class="ae-card ae-card--flush gap-0">
      @if (draft(); as written) {
        <form
          class="flex flex-col gap-3 border-b border-border bg-surface-sunken p-4"
          novalidate
          (submit)="$event.preventDefault(); save(written)"
        >
          <h3 class="ae-ui ae-strong">
            {{ written.id ? 'Modifier la fermeture' : 'Ajouter une fermeture' }}
          </h3>
          <div class="flex flex-wrap gap-2">
            <ae-field label="Nom" class="flex-[2_1_180px]">
              <input
                #name
                aeInput
                data-closure-name
                maxlength="100"
                autocomplete="off"
                placeholder="Vacances d’hiver"
                [value]="written.name"
                (input)="update({ name: name.value })"
              />
            </ae-field>
            <ae-field label="Type" class="flex-[1_1_130px]">
              <select #kind aeInput (change)="chooseKind(kind.value)">
                @for (one of kinds; track one.value) {
                  <option
                    [value]="one.value"
                    [selected]="one.value === written.kind"
                  >
                    {{ one.label }}
                  </option>
                }
              </select>
            </ae-field>
          </div>
          <div class="grid grid-cols-2 gap-2">
            <ae-field label="Premier jour">
              <input
                #start
                aeInput
                type="date"
                [min]="year().startsOn"
                [max]="year().endsOn"
                [value]="written.startsOn"
                (input)="update({ startsOn: start.value })"
              />
            </ae-field>
            <ae-field label="Dernier jour">
              <input
                #end
                aeInput
                type="date"
                [min]="year().startsOn"
                [max]="year().endsOn"
                [value]="written.endsOn"
                (input)="update({ endsOn: end.value })"
              />
            </ae-field>
          </div>
          <div class="flex justify-end gap-2">
            <button
              aeButton
              [size]="isWide() ? 'sm' : 'md'"
              (click)="draft.set(null)"
            >
              Annuler
            </button>
            <button
              aeButton
              variant="primary"
              type="submit"
              [size]="isWide() ? 'sm' : 'md'"
              [loading]="change.sending()"
            >
              Enregistrer
            </button>
          </div>
        </form>
      }
      <ul>
        @for (closure of sorted(); track closure.id) {
          <li class="border-b border-border last:border-b-0">
            @if (deletingId() === closure.id) {
              <gadia-delete-question
                [name]="closure.name"
                [detail]="describeLoss(closure)"
                [sending]="change.sending()"
                (kept)="deletingId.set(null)"
                (confirmed)="remove(closure)"
              />
            } @else {
              <div class="flex min-h-[60px] items-center gap-2 py-2 pr-2 pl-4">
                <div class="flex min-w-0 flex-1 flex-col">
                  <span class="ae-ui ae-strong">{{ closure.name }}</span>
                  <span class="ae-small ae-muted"
                    >{{ kindName(closure.kind) }}.
                    {{ describeDays(closure) }}</span
                  >
                </div>
                @if (canChange()) {
                  <div class="flex">
                    <button
                      aeIconButton
                      icon="pencil-simple"
                      [label]="'Modifier ' + closure.name"
                      (click)="write(closure)"
                    ></button>
                    <button
                      aeIconButton
                      icon="trash"
                      [label]="'Supprimer ' + closure.name"
                      (click)="ask(closure.id)"
                    ></button>
                  </div>
                }
              </div>
            }
          </li>
        } @empty {
          <li class="ae-ui ae-muted px-4 py-5">
            @if (canChange()) {
              Aucune fermeture. Importez le calendrier officiel, ou ajoutez les
              dates vous-même, pour qu’aucun cours n’y soit placé.
            } @else {
              Aucune fermeture.
            }
          </li>
        }
      </ul>
    </div>
  `,
  host: { class: 'flex flex-col gap-2.5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ClosureList {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  protected readonly change = injectChange();
  protected readonly isWide = isWideScreen();
  protected readonly kinds = CLOSURE_KINDS;
  protected readonly kindName = kindName;
  protected readonly describeDays = describeDays;

  readonly year = input.required<Period & { id: string }>();
  readonly closures = input.required<Closure[]>();
  readonly canChange = input(false);

  /** Gives what to tell the person */
  readonly saved = output<string>();

  protected readonly importing = signal(false);
  protected readonly draft = signal<ClosureDraft | null>(null);
  protected readonly deletingId = signal<string | null>(null);
  protected readonly sorted = computed(() =>
    [...this.closures()].sort((a, b) => a.startsOn.localeCompare(b.startsOn)),
  );

  protected write(closure: Closure | null) {
    const day = dayWithin(this.year());
    this.change.problem.set('');
    this.deletingId.set(null);
    this.draft.set(
      closure ?? {
        id: null,
        name: '',
        kind: 'holidays',
        startsOn: day,
        endsOn: day,
      },
    );
    this.focus('form h3');
  }

  protected update(part: Partial<ClosureDraft>) {
    this.draft.update((draft) => draft && { ...draft, ...part });
  }

  protected chooseKind(value: string) {
    const kind = CLOSURE_KINDS.find((one) => one.value === value)?.value;
    if (kind) this.update({ kind });
  }

  protected ask(id: string) {
    this.change.problem.set('');
    this.draft.set(null);
    this.deletingId.set(id);
    this.focus('gadia-delete-question');
  }

  protected describeLoss({ startsOn, endsOn }: Closure) {
    if (startsOn === endsOn)
      return `Le ${formatShortDay(startsOn)} redeviendra un jour de cours.`;
    return `Les jours du ${formatShortDay(startsOn)} au ${formatShortDay(endsOn)} redeviendront des jours de cours.`;
  }

  protected save({ id, ...values }: ClosureDraft) {
    const body = { ...values, name: values.name.trim() };
    const problem = this.findProblem(body);
    if (problem) return this.change.problem.set(problem);
    const call = id
      ? this.api.call('closures.update', { params: { id }, body })
      : this.api.call('closures.create', {
          params: { id: this.year().id },
          body,
        });
    this.change.send<unknown>(call, () => {
      this.draft.set(null);
      this.saved.emit(`${body.name} : dates enregistrées.`);
    });
  }

  private findProblem({ name, startsOn, endsOn }: Period & { name: string }) {
    const year = this.year();
    if (!name) return 'Donnez un nom.';
    if (!startsOn || !endsOn) return 'Donnez les deux dates.';
    if (endsOn < startsOn) return 'Le dernier jour est avant le premier.';
    return startsOn < year.startsOn || endsOn > year.endsOn
      ? 'Ces dates sont en dehors de l’année scolaire.'
      : '';
  }

  protected remove({ id, name }: Closure) {
    this.change.send(
      this.api.call('closures.remove', { params: { id } }),
      () => {
        this.deletingId.set(null);
        this.saved.emit(`${name} : fermeture supprimée.`);
      },
    );
  }
}
