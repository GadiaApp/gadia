import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AeBanner, AeButton, AeField, AeIcon, AeInput } from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { Proof } from '@core/proof';
import { SchoolYear } from '@core/school-years';
import { dayWithin, formatShortDay, today } from '@shared/dates';
import { nameOf } from '@shared/person-name';
import { counted, listed } from '@shared/texts';

import {
  describeMove,
  describePupils,
  describeRefusal,
  Done,
} from './enrolment-texts';
import { GroupChoice, GroupSelect } from './group-select';

type Sheet = Response<'groups.show'>;

/** From this many more pupils than the others, a class is worth a word */
const CROWDED_BY = 3;

/**
 * Moves pupils to another class from a day, and says before what it will change.
 */
@Component({
  selector: 'gadia-change-class',
  imports: [AeBanner, AeButton, AeField, AeIcon, AeInput, GroupSelect],
  template: `
    <form
      class="flex flex-col gap-4"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (problem()) {
        <ae-banner tone="danger">{{ problem() }}</ae-banner>
      }
      <div>
        <p class="ae-strong">{{ describePupils(pupils()) }}</p>
        @if (pupils().length > 1) {
          <p class="ae-small ae-muted">{{ names() }}</p>
        }
        <p class="ae-ui ae-muted">Classe actuelle : {{ from().name }}</p>
      </div>
      <div class="grid gap-3 sm:grid-cols-[3fr_2fr]">
        <gadia-group-select
          label="Nouvelle classe"
          kind="class"
          [yearId]="year().id"
          [levelId]="from().level?.id"
          [withoutId]="from().id"
          [(chosen)]="target"
        />
        <ae-field label="Date d’effet">
          <input
            #date
            aeInput
            type="date"
            [min]="year().startsOn"
            [max]="year().endsOn"
            [value]="day()"
            (input)="day.set(date.value)"
          />
        </ae-field>
      </div>
      @if (crowded(); as others) {
        <ae-banner
          tone="warning"
          [heading]="
            'La ' +
            target()!.name +
            ' compte déjà ' +
            counted(target()!.pupils, 'élève') +
            '.'
          "
        >
          Les autres classes du même niveau en ont {{ others }} au plus. Vous
          pouvez tout de même continuer.
        </ae-banner>
      }
      @if (effects(); as lines) {
        <section class="gadia-effects ae-ui" role="status">
          <p class="ae-strong">Ce qui va changer</p>
          <ul class="flex flex-col gap-2.5">
            <li><ae-icon name="sign-out" />{{ lines.leaving }}</li>
            <li><ae-icon name="eye-slash" />{{ lines.teachers }}</li>
            <li><ae-icon name="users-three" />{{ lines.groups }}</li>
          </ul>
        </section>
      }
      <div class="flex flex-wrap justify-end gap-3">
        <button aeButton type="button" (click)="closed.emit()">Annuler</button>
        <button aeButton variant="primary" type="submit" [loading]="sending()">
          Changer de classe
        </button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangeClass {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly select = viewChild.required(GroupSelect);

  readonly from = input.required<Sheet>();
  readonly year = input.required<SchoolYear>();
  readonly pupils = input.required<Sheet['pupils']>();

  /** Gives the new class and the first day in it, to undo the change */
  readonly saved = output<{ done: Done; toId: string; on: string }>();
  readonly closed = output<void>();

  protected readonly counted = counted;
  protected readonly describePupils = describePupils;
  protected readonly target = signal<GroupChoice | null>(null);
  protected readonly day = linkedSignal(() => dayWithin(this.year()));
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly names = computed(() => listed(this.pupils().map(nameOf)));

  /** The largest of the other classes of the level, when the new one is much larger */
  protected readonly crowded = computed(() => {
    const target = this.target();
    if (!target) return null;
    const others = this.select()
      .choices()
      .filter(
        ({ id, level }) => id !== target.id && level?.id === target.level?.id,
      )
      .map(({ pupils }) => pupils);
    const largest = Math.max(...others);
    return others.length && target.pupils - largest >= CROWDED_BY
      ? largest
      : null;
  });

  protected readonly effects = computed(() => {
    const [target, day, pupils] = [this.target(), this.day(), this.pupils()];
    if (!target || !day) return null;
    const isOne = pupils.length === 1;
    const [first] = pupils;
    const date = `${formatShortDay(day)}${day === today() ? ', aujourd’hui' : ''}`;
    const groups = new Set(
      pupils.flatMap(({ others }) =>
        others.filter(({ kind }) => kind === 'group').map(({ name }) => name),
      ),
    );
    const kept = `${groups.size > 1 ? 'leurs groupes' : 'le groupe'} ${listed([...groups])}`;
    return {
      leaving: `${isOne ? `${first.firstName} quitte` : `Ces ${pupils.length} élèves quittent`} la ${this.from().name} le ${date}.`,
      teachers: isOne
        ? `Ses professeurs actuels ne verront plus son dossier. Ceux de la ${target.name} le verront.`
        : `Leurs professeurs actuels ne verront plus leurs dossiers. Ceux de la ${target.name} les verront.`,
      groups: groups.size
        ? `${isOne ? `${first.firstName} garde` : 'Ils gardent'} ${isOne ? kept.replace('leurs', 'ses') : kept}.`
        : 'Aucun groupe n’est concerné.',
    };
  });

  protected submit() {
    if (this.sending()) return;
    const [target, on, pupils] = [this.target(), this.day(), this.pupils()];
    if (!target) return this.problem.set('Choisissez la nouvelle classe.');
    if (!on) return this.problem.set('Choisissez la date d’effet.');
    const pupilIds = pupils.map(({ id }) => id);
    const body = { fromId: this.from().id, toId: target.id, pupilIds, on };
    this.problem.set('');
    this.sending.set(true);
    this.proof
      .before(this.api.call('enrolments.change_class', { body }))
      .subscribe({
        next: () =>
          this.saved.emit({
            done: { text: describeMove(pupils, target.name, on) },
            toId: target.id,
            on,
          }),
        error: (failure: ApiFailure) => {
          this.sending.set(false);
          this.problem.set(describeRefusal(failure, pupils));
        },
        complete: () => this.sending.set(false),
      });
  }
}
