import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeButton, AeIcon, AeProgress } from '@gadia/aether-ui';

import { Abilities } from '@core/abilities';
import { counted, listed } from '@shared/texts';

import { ShownImport } from './import-texts';
import { countOf, nameSubject, splitBySubject } from './review-texts';

const WITH_ACCOUNT = ['pupil', 'guardian', 'teacher'];

/**
 * Last step: the import is being written, is written, or changed nothing.
 */
@Component({
  selector: 'gadia-import-result',
  imports: [AeButton, AeIcon, AeProgress, RouterLink],
  template: `
    <div class="ae-card gadia-result">
      @if (shown().state === 'applying') {
        <div role="status" class="flex flex-col gap-1.5">
          <h2 class="ae-title">Application en cours</h2>
          <p class="ae-body ae-muted">
            Vous pouvez quitter cette page, l’import continue. Vous en
            retrouverez la suite à cette adresse.
          </p>
        </div>
        <ae-progress label="Application en cours" indeterminate />
        <div>
          <a aeButton routerLink="/classes">Revenir aux classes</a>
        </div>
      } @else if (shown().state === 'applied') {
        <div role="status" class="flex flex-col gap-1.5">
          <ae-icon
            name="check-circle"
            weight="fill"
            size="xl"
            class="text-success"
          />
          <h2 class="ae-title">L’import est terminé</h2>
          <p class="ae-body ae-muted">{{ total() }}</p>
        </div>
        <ul class="ae-body flex list-disc flex-col gap-1 pl-5">
          @if (added()) {
            <li>Ajouté : {{ added() }}</li>
          }
          @if (changed()) {
            <li>Mis à jour : {{ changed() }}</li>
          }
          @if (errors()) {
            <li>{{ errors() }}</li>
          }
        </ul>
        <div class="flex flex-wrap gap-2">
          @if (hasNewAccounts()) {
            <a
              aeButton
              variant="primary"
              icon="printer"
              routerLink="/personnes"
              [queryParams]="{ etat: 'pending' }"
              >Imprimer les codes des nouveaux comptes</a
            >
          }
          <a aeButton routerLink="/classes">Voir les classes</a>
        </div>
      } @else {
        <div role="status" class="flex flex-col gap-1.5">
          <ae-icon
            name="warning-octagon"
            weight="fill"
            size="xl"
            class="text-danger"
          />
          <h2 class="ae-title">Rien n’a été modifié.</h2>
          <p class="ae-body ae-muted">
            L’application s’est arrêtée avant la fin, et Gadia a tout remis
            comme avant. Vos fichiers et vos décisions sont gardés.
          </p>
        </div>
        <div>
          <button aeButton variant="primary" (click)="returned.emit()">
            Revenir à la vérification
          </button>
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportResult {
  private readonly abilities = inject(Abilities);

  readonly shown = input.required<ShownImport>();
  readonly returned = output<void>();

  protected readonly total = computed(() =>
    counted(
      countOf(this.shown().counts, 'add', 'change'),
      'modification est enregistrée.',
      'modifications sont enregistrées.',
    ),
  );
  protected readonly added = computed(() => this.name('add'));
  protected readonly changed = computed(() => this.name('change'));
  protected readonly errors = computed(() => {
    const count = countOf(this.shown().counts, 'error');
    return count
      ? counted(
          count,
          'ligne en erreur laissée de côté',
          'lignes en erreur laissées de côté',
        )
      : '';
  });
  protected readonly hasNewAccounts = computed(
    () =>
      this.abilities.can('family_account.manage') &&
      this.shown().counts.some(
        ({ action, subject }) =>
          action === 'add' && WITH_ACCOUNT.includes(subject),
      ),
  );

  private name(action: 'add' | 'change') {
    return listed(
      splitBySubject(this.shown().counts, action).map(({ subject, count }) =>
        nameSubject(subject, count),
      ),
    );
  }
}
