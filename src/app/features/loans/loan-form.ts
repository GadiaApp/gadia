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
  AeCheckbox,
  AeField,
  AeInput,
} from '@gadia/aether-ui';

import { Action } from '@core/abilities';
import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { Session } from '@core/session';
import { ACTION_NAMES } from '@shared/actions';
import { today, yearAfter } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { FoundName, NameSearch } from '@shared/name-search';
import { listedName } from '@shared/person-name';

/**
 * Lends some rights to a colleague between two days, for a year at most.
 */
@Component({
  selector: 'gadia-loan-form',
  imports: [AeBanner, AeButton, AeCheckbox, AeField, AeInput, NameSearch],
  template: `
    <form
      class="flex flex-col gap-5"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      @if (borrower(); as person) {
        <p data-borrower class="flex flex-wrap items-center gap-3">
          <strong>{{ listedName(person) }}</strong>
          <button aeButton type="button" size="sm" (click)="borrower.set(null)">
            Changer
          </button>
        </p>
      } @else {
        <gadia-name-search
          label="Rechercher un collègue"
          [ask]="findColleagues"
          (picked)="choosePerson($event)"
        />
      }
      <fieldset class="flex flex-col">
        <legend class="ae-label mb-2">Droits prêtés</legend>
        @for (action of lendable(); track action) {
          <ae-checkbox
            [label]="names[action]"
            [value]="chosen().has(action)"
            (valueChange)="choose(action, $event)"
          />
        }
      </fieldset>
      <div class="grid gap-5 sm:grid-cols-2">
        <ae-field label="Premier jour">
          <input
            #first
            aeInput
            type="date"
            [min]="firstDay"
            [value]="from()"
            (input)="from.set(first.value)"
          />
        </ae-field>
        <ae-field label="Dernier jour" help="Un an au plus">
          <input
            #last
            aeInput
            type="date"
            [min]="from()"
            [max]="lastDay()"
            [value]="until()"
            (input)="until.set(last.value)"
          />
        </ae-field>
      </div>
      @if (needsSecondStep()) {
        <ae-banner tone="info">
          Pendant le prêt, votre collègue doit utiliser la double
          authentification. Gadia la lui demandera à l’ouverture.
        </ae-banner>
      }
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Annuler</button>
        <button aeButton variant="primary" type="submit" [loading]="sending()">
          Prêter
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoanForm {
  private readonly api = inject(ApiClient);
  private readonly focus = injectFocus();
  private readonly proof = inject(Proof);
  private readonly session = inject(Session);

  readonly lendable = input.required<Action[]>();
  readonly saved = output<void>();
  readonly closed = output<void>();

  protected readonly names = ACTION_NAMES;
  protected readonly listedName = listedName;
  protected readonly firstDay = today();
  protected readonly borrower = signal<FoundName | null>(null);
  protected readonly chosen = signal<ReadonlySet<Action>>(new Set());
  protected readonly from = signal(this.firstDay);
  protected readonly until = signal('');
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly lastDay = computed(() =>
    this.from() ? yearAfter(this.from()) : '',
  );

  /** A lent right asks for the same protection as the role it comes from */
  protected readonly needsSecondStep = computed(() =>
    this.session
      .account()
      ?.roles.some((role) =>
        ['school_life', 'management', 'admin'].includes(role),
      ),
  );

  protected readonly findColleagues = (search: string) =>
    this.api.call('delegations.colleagues', { query: { search } });

  protected choosePerson(person: FoundName) {
    this.borrower.set(person);
    this.focus('[data-borrower] button');
  }

  protected choose(action: Action, isChosen: boolean) {
    const others = [...this.chosen()].filter((one) => one !== action);
    this.chosen.set(new Set(isChosen ? [...others, action] : others));
  }

  protected submit() {
    if (this.sending()) return;
    const [borrower, from, until] = [
      this.borrower(),
      this.from(),
      this.until(),
    ];
    if (!borrower) return this.problem.set('Choisissez un collègue.');
    if (!this.chosen().size)
      return this.problem.set('Choisissez au moins un droit.');
    if (!from || !until)
      return this.problem.set('Choisissez le premier et le dernier jour.');
    if (until < from)
      return this.problem.set('Le dernier jour est avant le premier.');
    if (until > this.lastDay())
      return this.problem.set('Un prêt dure un an au plus.');
    const actions = [...this.chosen()];
    const body = { borrowerId: borrower.id, actions, from, until };
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(this.api.call('delegations.lend', { body })).subscribe({
      next: () => this.saved.emit(),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }
}
