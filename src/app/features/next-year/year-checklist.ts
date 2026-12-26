import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { AeButton, AeIcon, AeProgress, IconName } from '@gadia/aether-ui';

import { Response } from '@core/api-client';
import { counted } from '@shared/texts';

export type Preparation = Response<'next_year.preparation'>;

/** Pupils to place who most likely stay: those of the last level leave */
const countStaying = ({ toPlace, lastLevel }: Preparation) =>
  toPlace - (lastLevel?.toPlace ?? 0);

/** Whether nothing is left to do before the first day */
export const isReady = (state: Preparation) =>
  state.classes > 0 &&
  state.placed > 0 &&
  state.courses > 0 &&
  countStaying(state) === 0 &&
  state.coursesWithTeacher === state.courses &&
  state.accountsToActivate === 0;

interface Step {
  icon: IconName;
  name: string;
  state: string;
  detail: string;
  progress: number | null;
  action: {
    label: string;
    link: string;
    query: Record<string, string>;
    isMain: boolean;
  } | null;
}

/**
 * What is ready for the year to come, and where to go for the rest.
 */
@Component({
  selector: 'gadia-year-checklist',
  imports: [AeButton, AeIcon, AeProgress, RouterLink],
  template: `
    <ul class="ae-card ae-card--flush gap-0">
      @for (step of steps(); track step.name) {
        <li class="gadia-step">
          <ae-icon [name]="step.icon" size="lg" class="ae-muted" />
          <div class="gadia-step__text">
            <h2 class="ae-ui ae-muted font-medium">{{ step.name }}</h2>
            <p class="ae-heading ae-num">{{ step.state }}</p>
            <p class="ae-ui ae-muted">{{ step.detail }}</p>
          </div>
          @if (step.progress !== null) {
            <ae-progress
              class="flex-[0_1_180px]"
              [label]="step.name"
              [value]="step.progress"
            />
          }
          <div class="gadia-step__action">
            @if (step.action; as action) {
              <a
                aeButton
                [variant]="action.isMain ? 'primary' : 'secondary'"
                [routerLink]="action.link"
                [queryParams]="action.query"
                >{{ action.label }}</a
              >
            }
          </div>
        </li>
      }
    </ul>
  `,
  host: { class: 'block' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class YearChecklist {
  readonly yearId = input.required<string>();
  readonly state = input.required<Preparation>();

  protected readonly steps = computed<Step[]>(() => {
    const state = this.state();
    return [
      this.describePlaces(state),
      this.describePupils(state),
      this.describeCourses(state),
      this.describeAccounts(state),
    ];
  });

  private describePlaces({ classes, groups }: Preparation): Step {
    return {
      icon: 'chalkboard-teacher',
      name: 'Classes et groupes',
      state: `${counted(classes, 'classe')}, ${counted(groups, 'groupe')}`,
      detail: classes
        ? 'Vous pouvez encore en créer, en renommer ou en supprimer.'
        : 'Recopiez celles de l’année en cours, ou créez-les.',
      progress: null,
      action: {
        label: 'Voir les classes',
        link: '/classes',
        query: { annee: this.yearId() },
        isMain: !classes,
      },
    };
  }

  private describePupils(state: Preparation): Step {
    const { classes, placed, toPlace, lastLevel } = state;
    const isOver = countStaying(state) === 0;
    const leaving = lastLevel?.toPlace
      ? `${lastLevel.toPlace} ${lastLevel.toPlace > 1 ? 'sont' : 'est'} en ${lastLevel.name} cette année. Gadia ne sait pas qui quitte l’établissement : les élèves qui partent restent dans ce nombre, et c’est normal.`
      : '';
    return {
      icon: 'student',
      name: 'Élèves',
      state: `${counted(placed, 'placé')}, ${toPlace ? `${toPlace} encore à placer` : 'aucun à placer'}`,
      detail:
        leaving || (toPlace ? 'Choisissez leur classe de la rentrée.' : ''),
      progress: null,
      action: classes
        ? {
            label: isOver ? 'Voir les élèves' : 'Placer des élèves',
            link: '/annee/preparer/eleves',
            query: { annee: this.yearId() },
            isMain: !isOver,
          }
        : null,
    };
  }

  private describeCourses({ courses, coursesWithTeacher }: Preparation): Step {
    const missing = courses - coursesWithTeacher;
    return {
      icon: 'book-open-text',
      name: 'Enseignements avec professeur',
      state: courses ? `${coursesWithTeacher} sur ${courses}` : 'Aucun',
      detail: !courses
        ? 'Aucun enseignement n’est encore créé.'
        : missing
          ? `${missing} ${missing > 1 ? 'n’ont' : 'n’a'} pas encore de professeur.`
          : 'Tous ont un professeur.',
      progress: courses ? (coursesWithTeacher / courses) * 100 : null,
      action: {
        label: missing ? 'Choisir les professeurs' : 'Voir les enseignements',
        link: '/enseignements',
        query: { annee: this.yearId(), ...(missing && { voir: 'sans' }) },
        isMain: false,
      },
    };
  }

  private describeAccounts({ placed, accountsToActivate }: Preparation): Step {
    const detail = placed
      ? 'Tous les comptes sont activés.'
      : 'Placez d’abord des élèves.';
    return {
      icon: 'key',
      name: 'Comptes jamais activés',
      state: accountsToActivate ? String(accountsToActivate) : 'Aucun',
      detail: accountsToActivate
        ? 'Les feuilles sortent rangées par classe de la rentrée.'
        : detail,
      progress: null,
      action: accountsToActivate
        ? {
            label: 'Imprimer les codes',
            link: '/personnes',
            query: { rentree: this.yearId() },
            isMain: false,
          }
        : null,
    };
  }
}
