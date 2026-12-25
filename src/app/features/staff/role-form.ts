import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeInput,
  AeRadioGroup,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { today } from '@shared/dates';
import { PersonPicker } from '@shared/person-picker';

import { Level, ROLE_OPTIONS, RoleName } from './staff-role';

/**
 * Gives a role to somebody the school knows, or to a new person.
 */
@Component({
  selector: 'gadia-role-form',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeInput,
    AeRadioGroup,
    PersonPicker,
  ],
  template: `
    <form
      class="flex flex-col gap-5"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      <gadia-person-picker />
      <ae-field label="Rôle">
        <ae-radio-group
          label="Rôle"
          [options]="options"
          [value]="role()"
          (valueChange)="role.set($event)"
        />
      </ae-field>
      @if (role() === 'school_life' && levels().length) {
        <fieldset class="flex flex-col gap-3">
          <legend class="ae-label mb-1">Niveaux suivis</legend>
          <p class="ae-small ae-muted">
            Sans aucun choix, le rôle couvre tout l’établissement.
          </p>
          <div class="flex flex-wrap gap-x-5 gap-y-3">
            @for (level of levels(); track level.id) {
              <ae-checkbox
                [label]="level.name"
                [value]="followed().has(level.id)"
                (valueChange)="follow(level.id, $event)"
              />
            }
          </div>
        </fieldset>
      }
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
        <ae-field label="Dernier jour" help="Facultatif">
          <input
            #last
            aeInput
            type="date"
            [min]="from()"
            [value]="until()"
            (input)="until.set(last.value)"
          />
        </ae-field>
      </div>
      <ae-banner tone="info">
        La personne sera déconnectée. Si elle ne travaille pas encore ici, il
        lui faudra un nouveau code, un nouveau mot de passe et la double
        authentification.
      </ae-banner>
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Annuler</button>
        <button aeButton variant="primary" type="submit" [loading]="sending()">
          Donner le rôle
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RoleForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly picker = viewChild.required(PersonPicker);

  readonly levels = input.required<Level[]>();

  /** Gives the new role */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly options = ROLE_OPTIONS;
  protected readonly firstDay = today();
  protected readonly role = signal<RoleName | null>(null);
  protected readonly followed = signal<ReadonlySet<string>>(new Set());
  protected readonly from = signal(this.firstDay);
  protected readonly until = signal('');
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  protected follow(id: string, isFollowed: boolean) {
    const others = [...this.followed()].filter((one) => one !== id);
    this.followed.set(new Set(isFollowed ? [...others, id] : others));
  }

  protected submit() {
    if (this.sending()) return;
    const [picked, role, from, until] = [
      this.picker().picked(),
      this.role(),
      this.from(),
      this.until() || null,
    ];
    if (!picked)
      return this.problem.set(
        'Choisissez une personne, ou créez-en une nouvelle.',
      );
    if (!role) return this.problem.set('Choisissez un rôle.');
    if (!from) return this.problem.set('Choisissez le premier jour.');
    if (until && until < from)
      return this.problem.set('Le dernier jour est avant le premier.');
    const levelIds = role === 'school_life' ? [...this.followed()] : [];
    const body = { ...picked.who, role, levelIds, from, until };
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(this.api.call('staff.give', { body })).subscribe({
      next: ({ id }) => this.saved.emit(id),
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(
          failure.code === 'E_LINK_OVERLAP'
            ? 'Cette personne a déjà ce rôle pendant ces dates.'
            : describeFailure(failure),
        );
      },
      complete: () => this.sending.set(false),
    });
  }
}
