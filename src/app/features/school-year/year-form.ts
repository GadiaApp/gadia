import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { AeBanner, AeButton, AeField, AeInput } from '@gadia/aether-ui';

import { ApiClient } from '@core/api-client';
import { SchoolYear, yearName } from '@core/school-years';
import { injectChange } from '@shared/change';
import { Period, today } from '@shared/dates';

/** From June on, a school gets the next year ready */
const FIRST_MONTH = '06';

/** The year that a school most likely wants to create */
function proposeYear(): Period & { name: string } {
  const [year, month] = today().split('-');
  const first = Number(year) - (month < FIRST_MONTH ? 1 : 0);
  return {
    name: `${first}-${first + 1}`,
    startsOn: `${first}-09-01`,
    endsOn: `${first + 1}-08-31`,
  };
}

/**
 * Creates the first year of a school, or corrects the name and the dates of one.
 */
@Component({
  selector: 'gadia-year-form',
  imports: [AeBanner, AeButton, AeField, AeInput],
  template: `
    <form
      class="ae-card max-w-[40rem] gap-4.5"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      <div class="flex flex-col gap-1">
        <h2 class="ae-heading">
          {{ year() ? 'Modifier l’année' : 'Créez votre première année' }}
        </h2>
        <p class="ae-body ae-muted">
          @if (year()) {
            Les élèves et les professeurs présents toute l’année suivent les
            nouvelles dates.
          } @else {
            Les classes, les notes et l’emploi du temps en dépendent. Vous
            ajouterez ensuite les trimestres et les vacances.
          }
        </p>
      </div>
      @if (change.problem()) {
        <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
      }
      <ae-field label="Nom">
        <input
          #nameField
          aeInput
          maxlength="50"
          autocomplete="off"
          [value]="name()"
          (input)="name.set(nameField.value)"
        />
      </ae-field>
      <div class="grid grid-cols-2 gap-2">
        <ae-field label="Premier jour">
          <input
            #startField
            aeInput
            type="date"
            [value]="startsOn()"
            (input)="startsOn.set(startField.value)"
          />
        </ae-field>
        <ae-field label="Dernier jour">
          <input
            #endField
            aeInput
            type="date"
            [value]="endsOn()"
            (input)="endsOn.set(endField.value)"
          />
        </ae-field>
      </div>
      <div class="flex flex-wrap gap-2">
        @if (year()) {
          <button aeButton (click)="closed.emit()">Annuler</button>
        }
        <button
          aeButton
          variant="primary"
          type="submit"
          [loading]="change.sending()"
        >
          {{ year() ? 'Enregistrer' : 'Créer l’année ' + name() }}
        </button>
      </div>
    </form>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearForm {
  private readonly api = inject(ApiClient);
  protected readonly change = injectChange();

  /** Null to create one */
  readonly year = input<SchoolYear | null>(null);

  /** Gives what to tell the person */
  readonly saved = output<string>();
  readonly closed = output<void>();

  private readonly known = linkedSignal(() => this.year() ?? proposeYear());
  protected readonly name = linkedSignal(() => yearName(this.known()));
  protected readonly startsOn = linkedSignal(() => this.known().startsOn);
  protected readonly endsOn = linkedSignal(() => this.known().endsOn);

  protected submit() {
    const name = this.name().trim().replace('–', '-');
    const body = { name, startsOn: this.startsOn(), endsOn: this.endsOn() };
    const problem = this.findProblem(body);
    if (problem) return this.change.problem.set(problem);
    const year = this.year();
    if (year)
      return this.change.send(
        this.api.call('school_years.update', {
          params: { id: year.id },
          body,
        }),
        () => this.saved.emit(`Année ${yearName(body)} enregistrée.`),
      );
    this.change.send(this.api.call('school_years.create', { body }), () =>
      this.saved.emit(`Année ${yearName(body)} créée.`),
    );
  }

  private findProblem({ name, startsOn, endsOn }: Period & { name: string }) {
    if (!name) return 'Donnez un nom.';
    if (!startsOn || !endsOn) return 'Donnez les deux dates.';
    return endsOn < startsOn ? 'Le dernier jour est avant le premier.' : '';
  }
}
