import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeInput,
  AeToaster,
} from '@gadia/aether-ui';

import { ApiClient, ApiFailure, Response } from '@core/api-client';
import { describeBlock, describeFailure } from '@core/error-messages';
import { Proof } from '@core/proof';
import { UnsavedWork } from '@core/unsaved-work';
import { PageSection } from '@shared/page-section';

type Person = Response<'people.show'>;
type PersonRecord = NonNullable<Person['record']>;

const NAMES = ['firstName', 'lastName'] as const;
const NUMBERS = ['nationalNumber', 'staffNumber'];

/** Official numbers are often copied with spaces, or in small letters */
const cleanText = (key: string, value: string) =>
  NUMBERS.includes(key) ? value.replace(/\s/g, '').toUpperCase() : value.trim();

const valuesOf = (record: PersonRecord) => ({
  firstName: record.firstName,
  lastName: record.lastName,
  usageName: record.usageName ?? '',
  birthDate: record.birthDate ?? '',
  nationalNumber: record.nationalNumber ?? '',
  birthPlace: record.birthPlace ?? '',
  staffNumber: record.staffNumber ?? '',
  contactEmail: record.contactEmail ?? '',
  phone: record.phone ?? '',
  postalAddress: record.postalAddress ?? '',
  isContactConfidential: record.isContactConfidential,
});
type Values = ReturnType<typeof valuesOf>;

/**
 * Names and contact details. Only what was changed is sent, so that the work of a colleague on
 * the same person stays.
 */
@Component({
  selector: 'gadia-record-form',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeInput,
    PageSection,
    ReactiveFormsModule,
  ],
  templateUrl: './record-form.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RecordForm {
  private readonly api = inject(ApiClient);
  private readonly proof = inject(Proof);
  private readonly toaster = inject(AeToaster);
  private readonly work = inject(UnsavedWork);

  readonly person = input.required<Person>();
  readonly changed = output<void>();

  protected readonly form = inject(NonNullableFormBuilder).group<Values>({
    firstName: '',
    lastName: '',
    usageName: '',
    birthDate: '',
    nationalNumber: '',
    birthPlace: '',
    staffNumber: '',
    contactEmail: '',
    phone: '',
    postalAddress: '',
    isContactConfidential: false,
  });
  protected readonly isPupil = computed(() =>
    this.person().roles.includes('pupil'),
  );
  private readonly route = computed(() => {
    const { record, staffRecord } = this.person().blocked;
    if (record === null) return 'people.update' as const;
    return staffRecord === null ? ('people.update_staff' as const) : null;
  });
  /** The API only opens this route to administrators, who alone read the NUMEN */
  protected readonly isStaffRecord = computed(
    () => this.route() === 'people.update_staff',
  );
  protected readonly block = computed(() =>
    this.route() ? null : describeBlock(this.person().blocked.record),
  );
  protected readonly sending = signal(false);
  protected readonly problem = signal('');
  protected readonly nameError = signal('');

  /** What the form was filled with */
  private origin: Values | null = null;

  constructor() {
    effect(() => {
      const { record } = this.person();
      untracked(() => record && this.fill(valuesOf(record)));
    });
    this.form.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.follow());
    inject(DestroyRef).onDestroy(() => this.work.exists.set(false));
  }

  protected save() {
    const route = this.route();
    if (this.sending() || !route) return;
    const values = this.form.getRawValue();
    const isNameMissing = NAMES.some((name) => !values[name].trim());
    this.nameError.set(
      isNameMissing ? 'Le prénom et le nom sont nécessaires.' : '',
    );
    const body = this.listChanges();
    if (isNameMissing || !Object.keys(body).length) return;
    this.sending.set(true);
    this.problem.set('');
    const params = { id: this.person().id };
    this.proof.before(this.api.call(route, { params, body })).subscribe({
      next: () => {
        this.origin = values;
        this.follow();
        this.toaster.show('Fiche enregistrée.', { tone: 'success' });
        this.changed.emit();
      },
      error: (failure: ApiFailure) => {
        this.sending.set(false);
        this.problem.set(describeFailure(failure));
      },
      complete: () => this.sending.set(false),
    });
  }

  /** Reading the person again does not erase what is being typed */
  private fill(values: Values) {
    const typed = this.listChanges();
    this.origin = values;
    this.form.reset({
      ...values,
      ...Object.fromEntries(
        Object.entries(typed).map(([key, value]) => [key, value ?? '']),
      ),
    });
    this.follow();
  }

  private follow() {
    this.work.exists.set(Object.keys(this.listChanges()).length > 0);
  }

  /** An emptied field becomes null */
  private listChanges() {
    const { origin } = this;
    if (!origin) return {};
    const changes = Object.entries(this.form.getRawValue())
      .map(([key, value]) => [
        key,
        typeof value === 'string' ? cleanText(key, value) : value,
      ])
      .filter(([key, value]) => value !== origin[key as keyof Values])
      .map(([key, value]) => [key, value === '' ? null : value]);
    return Object.fromEntries(changes) as Partial<PersonRecord>;
  }
}
