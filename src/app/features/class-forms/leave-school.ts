import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeField,
  AeFooter,
  AeInput,
  AeModal,
  AeToaster,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { injectChange } from '@shared/change';
import { dayWithin, formatDay, Period, today } from '@shared/dates';

import {
  describePupils,
  describeRefusal,
  Done,
  NamedPupil,
} from './enrolment-texts';

/**
 * Returns a function that forgets the departure of pupils, then tells the page to read again.
 */
export function injectReturn() {
  const [api, proof, toaster] = [
    inject(ApiClient),
    inject(Proof),
    inject(AeToaster),
  ];
  return (pupils: NamedPupil[], finish: (done: Done) => void) => {
    const body = { pupilIds: pupils.map(({ id }) => id) };
    proof.before(api.call('enrolments.cancel_departure', { body })).subscribe({
      next: () => finish({ text: 'Le départ est annulé.' }),
      error: (failure: ApiFailure) =>
        toaster.show(describeFailure(failure), { tone: 'danger' }),
    });
  };
}

/**
 * Ends the schooling of pupils after a last day, or corrects this day.
 */
@Component({
  selector: 'gadia-leave-school',
  imports: [AeBanner, AeButton, AeField, AeFooter, AeInput, AeModal],
  template: `
    <ae-modal
      [heading]="
        pupils().length > 1
          ? 'Ces élèves quittent l’établissement'
          : 'Cet élève quitte l’établissement'
      "
      [open]="true"
      (openChange)="$event || closed.emit()"
    >
      <form
        id="departure"
        class="flex flex-col gap-4"
        novalidate
        (submit)="$event.preventDefault(); submit()"
      >
        @if (change.problem()) {
          <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
        }
        <p class="ae-ui ae-strong">{{ describePupils(pupils()) }}</p>
        <ae-field label="Dernier jour dans l’établissement">
          <input
            #date
            aeInput
            type="date"
            [min]="year().startsOn"
            [max]="year().endsOn"
            [value]="lastDay()"
            (input)="lastDay.set(date.value)"
          />
        </ae-field>
        <ae-banner tone="warning" heading="Après ce jour">
          <ul class="flex list-disc flex-col gap-1 pl-4">
            @for (line of consequences(); track line) {
              <li>{{ line }}</li>
            }
          </ul>
        </ae-banner>
        <p class="ae-small ae-muted">
          {{ pupils().length > 1 ? 'Les dossiers sont' : 'Le dossier est' }}
          gardé{{ pupils().length > 1 ? 's' : '' }}. En cas d’erreur, vous
          pouvez annuler le départ jusqu’à la fin de l’année scolaire.
        </p>
      </form>
      <ng-container aeFooter>
        <button aeButton (click)="closed.emit()">Annuler</button>
        <button
          aeButton
          variant="danger"
          type="submit"
          form="departure"
          [loading]="change.sending()"
        >
          Enregistrer le départ
        </button>
      </ng-container>
    </ae-modal>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveSchool {
  private readonly api = inject(ApiClient);
  private readonly cancel = injectReturn();
  protected readonly change = injectChange();

  readonly pupils = input.required<NamedPupil[]>();
  readonly year = input.required<Period>();

  /** The last day already known, when it is corrected */
  readonly known = input<string | null>(null);

  /** Called once it is done, and again if it is undone: the page can be left by then */
  readonly finish = input.required<(done: Done) => void>();
  readonly closed = output<void>();

  protected readonly describePupils = describePupils;
  protected readonly lastDay = linkedSignal(
    () => this.known() ?? dayWithin(this.year()),
  );
  protected readonly consequences = computed(() => {
    const isOne = this.pupils().length === 1;
    const end = formatDay(this.year().endsOn);
    return isOne
      ? [
          'L’élève n’est plus dans sa classe ni dans aucun groupe, même ceux déjà prévus pour l’année suivante.',
          'Ses professeurs ne voient plus son dossier.',
          `L’élève et ses responsables peuvent encore le lire jusqu’au ${end}, sans rien changer.`,
        ]
      : [
          'Ces élèves ne sont plus dans leur classe ni dans aucun groupe, même ceux déjà prévus pour l’année suivante.',
          'Leurs professeurs ne voient plus leurs dossiers.',
          `Ces élèves et leurs responsables peuvent encore les lire jusqu’au ${end}, sans rien changer.`,
        ];
  });

  protected submit() {
    const [pupils, lastDay] = [this.pupils(), this.lastDay()];
    if (!lastDay) return this.change.problem.set('Choisissez le dernier jour.');
    const body = { pupilIds: pupils.map(({ id }) => id), lastDay };
    const finish = this.finish();
    this.change.send(
      this.api.call('enrolments.depart', { body }),
      () =>
        finish({
          text: this.describe(pupils, lastDay),
          undo: () => this.cancel(pupils, finish),
        }),
      (failure) => describeRefusal(failure, pupils),
    );
  }

  private describe(pupils: NamedPupil[], lastDay: string) {
    const [who, isOne] = [describePupils(pupils), pupils.length === 1];
    if (lastDay < today())
      return `${who} ${isOne ? 'a' : 'ont'} quitté l’établissement`;
    return `${who} ${isOne ? 'quittera' : 'quitteront'} l’établissement après le ${formatDay(lastDay)}`;
  }
}
