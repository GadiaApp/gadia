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
import { RouterLink } from '@angular/router';
import {
  AeBanner,
  AeButton,
  AeCheckbox,
  AeField,
  AeIcon,
  AeInput,
} from '@gadia/aether-ui';

import { ApiClient, Response } from '@core/api-client';
import { SchoolYear, yearName } from '@core/school-years';
import { injectChange } from '@shared/change';
import { yearAfter } from '@shared/dates';
import { counted, listed } from '@shared/texts';

/** "2027–2028", from "2026-2027". Another name is left to the person. */
function nameAfter({ name }: SchoolYear) {
  const years = /^(\d{4})\D(\d{4})$/.exec(name);
  return years ? `${Number(years[1]) + 1}–${Number(years[2]) + 1}` : '';
}

/** What the page does once the year exists */
export interface NewYear {
  id: string;
  copy: { withCourses: boolean } | null;
}

/**
 * Creates the year to come, and says what to take from the one before.
 */
@Component({
  selector: 'gadia-new-year-form',
  imports: [
    AeBanner,
    AeButton,
    AeCheckbox,
    AeField,
    AeIcon,
    AeInput,
    RouterLink,
  ],
  template: `
    <form
      class="ae-card gadia-roomy-card flex-[999_1_560px]"
      novalidate
      (submit)="$event.preventDefault(); submit()"
    >
      @if (change.problem()) {
        <ae-banner tone="danger">{{ change.problem() }}</ae-banner>
      }
      <section class="flex flex-col gap-3">
        <h2 class="ae-heading">Nom et dates</h2>
        <div class="flex flex-wrap gap-3">
          <ae-field label="Nom" class="flex-[1_1_200px]">
            <input
              #nameField
              aeInput
              maxlength="50"
              autocomplete="off"
              [value]="name()"
              (input)="name.set(nameField.value)"
            />
          </ae-field>
          <ae-field label="Premier jour" class="flex-[1_1_160px]">
            <input
              #startField
              aeInput
              type="date"
              [value]="startsOn()"
              (input)="startsOn.set(startField.value)"
            />
          </ae-field>
          <ae-field label="Dernier jour" class="flex-[1_1_160px]">
            <input
              #endField
              aeInput
              type="date"
              [value]="endsOn()"
              (input)="endsOn.set(endField.value)"
            />
          </ae-field>
        </div>
      </section>
      <fieldset class="flex flex-col border-t border-border pt-5">
        <legend class="ae-heading contents">
          Recopier depuis {{ yearName(former()) }}
        </legend>
        <ae-checkbox
          class="py-2"
          label="Classes et groupes"
          [hint]="places()"
          [value]="withClasses()"
          (valueChange)="withClasses.set(!!$event)"
        />
        <div class="pl-7">
          @if (withClasses()) {
            <ae-checkbox
              class="py-2"
              label="Enseignements"
              [hint]="courses()"
              [value]="withCourses()"
              (valueChange)="withCourses.set(!!$event)"
            />
          } @else {
            <p class="ae-ui ae-muted flex min-h-[60px] items-center gap-2">
              <ae-icon name="info" />Les enseignements se recopient avec les
              classes. Cochez d’abord « Classes et groupes ».
            </p>
          }
        </div>
      </fieldset>
      <p class="gadia-note ae-ui ae-strong">
        <ae-icon name="users-three" />Les élèves et les professeurs ne sont pas
        recopiés.
      </p>
      <div class="flex flex-wrap justify-end gap-2">
        <a aeButton routerLink="/annee">Annuler</a>
        <button
          aeButton
          variant="primary"
          type="submit"
          [loading]="change.sending()"
        >
          Créer l’année {{ name() }}
        </button>
      </div>
    </form>
    <aside
      class="flex flex-[1_1_280px] flex-col gap-2"
      aria-label="Ce qui va se passer"
    >
      <h2 class="ae-subheading">Ensuite</h2>
      <ol class="ae-ui flex list-decimal flex-col gap-2.5 pl-5">
        <li>Vous placez les élèves dans leur classe de la rentrée.</li>
        <li>Vous choisissez les professeurs.</li>
        <li>Vous imprimez les codes des nouveaux comptes.</li>
      </ol>
      <p class="ae-ui ae-muted pt-1">
        Vous pourrez relancer la copie plus tard : elle ajoute seulement ce qui
        manque et ne remplace rien.
      </p>
    </aside>
  `,
  host: { class: 'flex flex-wrap items-start gap-6' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewYearForm {
  private readonly api = inject(ApiClient);
  protected readonly change = injectChange();
  protected readonly yearName = yearName;

  /** The year that is copied */
  readonly former = input.required<SchoolYear>();

  /** What it holds, once it is read */
  readonly content = input<Response<'next_year.preparation'> | null>(null);
  readonly created = output<NewYear>();

  protected readonly name = linkedSignal(() => nameAfter(this.former()));
  protected readonly startsOn = linkedSignal(() =>
    yearAfter(this.former().startsOn),
  );
  protected readonly endsOn = linkedSignal(() =>
    yearAfter(this.former().endsOn),
  );
  protected readonly withClasses = signal(true);
  protected readonly withCourses = signal(true);

  protected readonly places = computed(() => {
    const content = this.content();
    if (!content) return 'Vides';
    const parts = [
      ...(content.classes ? [counted(content.classes, 'classe')] : []),
      ...(content.groups ? [counted(content.groups, 'groupe')] : []),
    ];
    return parts.length ? `${listed(parts)}, vides` : 'Aucune classe';
  });
  protected readonly courses = computed(() => {
    const content = this.content();
    return content
      ? `${counted(content.courses, 'enseignement')}, avec leur matière et leur durée`
      : 'Avec leur matière et leur durée';
  });

  protected submit() {
    const name = this.name().trim().replace('–', '-');
    const [startsOn, endsOn] = [this.startsOn(), this.endsOn()];
    if (!name) return this.change.problem.set('Donnez un nom.');
    if (!startsOn || !endsOn)
      return this.change.problem.set('Donnez les deux dates.');
    if (endsOn < startsOn)
      return this.change.problem.set('Le dernier jour est avant le premier.');
    const copy = this.withClasses()
      ? { withCourses: this.withCourses() }
      : null;
    this.change.send(
      this.api.call('school_years.create', {
        body: { name, startsOn, endsOn },
      }),
      ({ id }) => this.created.emit({ id, copy }),
    );
  }
}
