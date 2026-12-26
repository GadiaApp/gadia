import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { AeBanner, AeButton, AeField, AeInput, AeLink } from '@gadia/aether-ui';
import { Observable } from 'rxjs';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { SchoolYear } from '@core/school-years';
import { GroupChoice, GroupSelect } from '@features/class-forms/group-select';
import { dayWithin, formatDay, today } from '@shared/dates';
import { injectFocus } from '@shared/focus';
import { nameOf } from '@shared/person-name';

type Namesake = Response<'enrolments.create'>['namesakes'][number];

const NATIONAL_NUMBER = /^[0-9A-Z]{10}[A-Z]$/;

const TEXTS: Record<string, string> = {
  E_LINK_DATES: 'Le premier jour est en dehors de l’année scolaire.',
  E_LINK_OVERLAP: 'Cet élève a déjà une classe à cette date.',
};

/**
 * Creates a pupil in a class. The pupils who look like them are shown first: joining two
 * records of the same pupil afterwards is hard.
 */
@Component({
  selector: 'gadia-new-pupil-form',
  imports: [
    AeBanner,
    AeButton,
    AeField,
    AeInput,
    AeLink,
    GroupSelect,
    ReactiveFormsModule,
  ],
  templateUrl: './new-pupil-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewPupilForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly focus = injectFocus();

  readonly year = input.required<SchoolYear>();

  /** Gives the pupil who is now in the class */
  readonly saved = output<string>();
  readonly closed = output<void>();

  protected readonly nameOf = nameOf;
  protected readonly lastBirth = today();
  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: '',
    lastName: '',
    birthDate: '',
    birthPlace: '',
    nationalNumber: '',
  });
  protected readonly chosen = signal<GroupChoice | null>(null);
  protected readonly from = linkedSignal(() => dayWithin(this.year()));
  protected readonly namesakes = signal<Namesake[]>([]);
  protected readonly isNumberKnown = computed(() =>
    this.namesakes().some(({ hasSameNumber }) => hasSameNumber),
  );
  protected readonly sending = signal(false);
  protected readonly problem = signal('');

  /** Those that were already told apart from the new pupil */
  private readonly others = signal<string[]>([]);

  protected describe({
    birthDate,
    className,
    leftOn,
    hasSameNumber,
  }: Namesake) {
    return [
      hasSameNumber && 'Même INE',
      birthDate && `Né le ${formatDay(birthDate)}`,
      className,
      leftOn && `départ le ${formatDay(leftOn)}`,
    ]
      .filter(Boolean)
      .join(', ');
  }

  protected goBack() {
    this.namesakes.set([]);
    this.others.set([]);
    this.problem.set('');
    this.focus('gadia-new-pupil-form input');
  }

  protected submit() {
    const missing = this.findMissing();
    this.problem.set(missing);
    if (missing || this.sending()) return;

    const others = [...this.others(), ...this.namesakes().map(({ id }) => id)];
    const params = { id: this.chosen()!.id };
    const { birthPlace, nationalNumber, ...names } = this.read();
    const person = {
      ...names,
      nationalNumber: nationalNumber || null,
      birthPlace: birthPlace || null,
    };
    const body = { person, from: this.from(), notThese: others };
    this.send(
      this.api.call('enrolments.create', { params, body }),
      ({ id, namesakes }) => {
        if (id) return this.saved.emit(id);
        this.others.set(others);
        this.namesakes.set(namesakes);
        this.focus('[data-namesakes]');
      },
    );
  }

  protected enrolAgain({ id }: Namesake) {
    const params = { id: this.chosen()!.id };
    const body = { pupilIds: [id], from: this.from() };
    this.send(this.api.call('enrolments.enrol', { params, body }), () =>
      this.saved.emit(id),
    );
  }

  private read() {
    const values = this.form.getRawValue();
    return {
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      birthDate: values.birthDate,
      birthPlace: values.birthPlace.trim(),
      nationalNumber: values.nationalNumber.replace(/\s/g, '').toUpperCase(),
    };
  }

  private findMissing() {
    const { firstName, lastName, birthDate, nationalNumber } = this.read();
    if (!firstName || !lastName)
      return 'Écrivez le prénom et le nom de famille.';
    if (!birthDate) return 'Indiquez la date de naissance.';
    if (nationalNumber && !NATIONAL_NUMBER.test(nationalNumber))
      return 'L’INE compte 11 caractères et finit par une lettre.';
    if (!this.chosen()) return 'Choisissez une classe.';
    return this.from() ? '' : 'Choisissez le premier jour.';
  }

  private send<Answer>(
    change: Observable<Answer>,
    done: (answer: Answer) => void,
  ) {
    if (this.sending()) return;
    this.problem.set('');
    this.sending.set(true);
    this.proof.before(change).subscribe({
      next: done,
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(TEXTS[failure.code] ?? describeFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }
}
