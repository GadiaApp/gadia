import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import {
  AeActions,
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeInput,
  AeModal,
  AeSkeletonRows,
} from '@gadia/aether-ui';
import { Subscription } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { injectChange } from '@shared/change';
import { Period } from '@shared/dates';
import { counted } from '@shared/texts';

import { Academy, ACADEMIES, findAcademy } from './academies';
import { Closure, CLOSURE_KINDS, describeDays } from './calendar';

type Official = Response<'closures.read_official'>[number];

/** A closure of the official calendar, and what the person has to know before adding it */
interface Proposal {
  key: string;
  closure: Official;
  label: string;
  hint: string;
  isAdvised: boolean;
}

const crosses = (a: Period, b: Period) =>
  a.startsOn <= b.endsOn && b.startsOn <= a.endsOn;

/**
 * Leaves out what the year already has. What is only for a part of the academy, or crosses another closure, is not ticked in advance.
 */
export function propose(official: Official[], present: Closure[]): Proposal[] {
  return official
    .filter(({ isKnown }) => !isKnown)
    .map((closure, index) => {
      const crossed = present.find((one) => crosses(one, closure));
      const kind = CLOSURE_KINDS.find(({ value }) => value === closure.kind)!;
      const warnings = [
        ...(closure.isLocal ? ['Seulement une partie de l’académie.'] : []),
        ...(crossed
          ? [`L’année a déjà « ${crossed.name} » sur ces dates.`]
          : []),
      ];
      return {
        key: String(index),
        closure,
        label: closure.name,
        hint: [`${kind.label}. ${describeDays(closure)}.`, ...warnings].join(
          ' ',
        ),
        isAdvised: !warnings.length,
      };
    });
}

/**
 * Adds the holidays, the public holidays and the bridges that the ministry publishes for an academy.
 */
@Component({
  selector: 'gadia-official-closures',
  imports: [
    AeActions,
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeInput,
    AeModal,
    AeSkeletonRows,
  ],
  template: `
    <ae-modal
      heading="Importer le calendrier officiel"
      description="Vacances scolaires et jours fériés publiés par l’État."
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <div class="flex flex-col gap-4">
        <ae-field label="Académie">
          <select #choice aeInput (change)="choose(choice.value)">
            <option value="">Choisir une académie</option>
            @for (one of academies; track one[0]) {
              <option [value]="one[0]" [selected]="one[0] === academy()">
                {{ one[1] }}
              </option>
            }
          </select>
        </ae-field>
        @if (refusal(); as text) {
          <ae-banner tone="danger">
            {{ text }}
            <button aeActions aeButton size="sm" (click)="read()">
              Réessayer
            </button>
          </ae-banner>
        }
        @if (change.problem()) {
          <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
        }
        <div role="status">
          @if (proposals(); as list) {
            <p class="ae-ui ae-muted">{{ summary() }}</p>
          }
        </div>
        @if (loading()) {
          <ae-skeleton-rows [rows]="6" />
        } @else if (proposals()?.length) {
          <ul class="flex flex-col">
            @for (one of proposals(); track one.key) {
              <li class="border-b border-border py-2 last:border-b-0">
                <ae-checkbox
                  [label]="one.label"
                  [hint]="one.hint"
                  [value]="chosen().has(one.key)"
                  (valueChange)="toggle(one.key, !!$event)"
                />
              </li>
            }
          </ul>
        }
        <div class="flex flex-wrap justify-end gap-3">
          <button aeButton (click)="closed.emit()">Annuler</button>
          <button
            aeButton
            variant="primary"
            [disabled]="!chosen().size"
            [loading]="change.sending()"
            (click)="add()"
          >
            {{
              chosen().size
                ? 'Ajouter ' + counted(chosen().size, 'fermeture')
                : 'Ajouter'
            }}
          </button>
        </div>
      </div>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OfficialClosures {
  private readonly api = inject(ApiClient);
  protected readonly change = injectChange();
  protected readonly counted = counted;
  protected readonly academies = Object.entries(ACADEMIES);

  readonly yearId = input.required<string>();
  readonly closures = input.required<Closure[]>();

  /** Gives what to tell the person */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly academy = signal<Academy | null>(null);
  protected readonly loading = signal(false);
  protected readonly refusal = signal('');
  private readonly official = signal<Official[] | null>(null);
  protected readonly proposals = computed(() => {
    const official = this.official();
    return official && propose(official, this.closures());
  });
  protected readonly chosen = signal<ReadonlySet<string>>(new Set());

  protected readonly summary = computed(() => {
    const [official, proposals] = [this.official(), this.proposals()];
    if (!official || !proposals) return '';
    if (!official.length)
      return 'Le calendrier de cette année n’est pas encore publié.';
    if (!proposals.length) return 'Tout est déjà dans votre année.';
    const known = official.length - proposals.length;
    return known
      ? `${counted(known, 'fermeture')} déjà dans votre année. Décochez ce que vous ne voulez pas ajouter.`
      : 'Décochez ce que vous ne voulez pas ajouter.';
  });

  private pending = Subscription.EMPTY;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.pending.unsubscribe());
  }

  protected choose(value: string) {
    this.academy.set(findAcademy(value));
    this.read();
  }

  protected read() {
    const academy = this.academy();
    this.pending.unsubscribe();
    this.official.set(null);
    this.chosen.set(new Set());
    this.refusal.set('');
    this.change.problem.set('');
    this.loading.set(!!academy);
    if (!academy) return;
    this.pending = this.api
      .call('closures.read_official', {
        params: { id: this.yearId() },
        query: { academy },
      })
      .subscribe({
        next: (official) => {
          this.loading.set(false);
          this.official.set(official);
          const advised = this.proposals()!.filter((one) => one.isAdvised);
          this.chosen.set(new Set(advised.map(({ key }) => key)));
        },
        error: (failure: ApiFailure) => {
          this.loading.set(false);
          this.refusal.set(describeFailure(failure));
        },
      });
  }

  protected toggle(key: string, isChosen: boolean) {
    this.chosen.update((keys) => {
      const next = new Set(keys);
      if (isChosen) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  protected add() {
    const closures = (this.proposals() ?? [])
      .filter(({ key }) => this.chosen().has(key))
      .map(({ closure: { name, kind, startsOn, endsOn } }) => ({
        name,
        kind,
        startsOn,
        endsOn,
      }));
    if (!closures.length) return;
    this.change.send(
      this.api.call('closures.create_many', {
        params: { id: this.yearId() },
        body: { closures },
      }),
      ({ added }) =>
        this.saved.emit(
          added
            ? `${counted(added, 'fermeture ajoutée', 'fermetures ajoutées')}.`
            : 'Rien à ajouter : tout est déjà dans votre année.',
        ),
    );
  }
}
