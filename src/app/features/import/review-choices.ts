import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
} from '@angular/core';
import { AeBadge, AeIcon } from '@gadia/aether-ui';

import { formatDay } from '@shared/dates';

import { ImportAnswers } from './import-answers';
import { ItemPages } from './item-pages';
import { ShownImport } from './import-texts';
import { ReviewList } from './review-list';
import {
  countOf,
  DOUBTS,
  Item,
  locate,
  nameChanged,
  showValue,
} from './review-texts';

type Candidate = NonNullable<Item['values']['candidates']>[number];

const ROLE_OF_FILE: Record<string, string> = {
  guardian: 'Responsable',
  teacher: 'Professeur',
};

/**
 * What needs an answer: who a line speaks of, and which value to keep. Without an answer, a doubt
 * stops the import, and the school keeps its own values.
 */
@Component({
  selector: 'gadia-review-choices',
  imports: [AeBadge, AeIcon, ReviewList],
  templateUrl: './review-choices.html',
  host: { class: 'flex flex-col gap-2.5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReviewChoices {
  protected readonly answers = inject(ImportAnswers);

  readonly shown = input.required<ShownImport>();
  readonly doubts = input.required<ItemPages>();

  protected readonly doubtCount = computed(() =>
    countOf(this.shown().counts, 'doubt'),
  );
  protected readonly conflictCount = computed(() =>
    countOf(this.shown().counts, 'conflict'),
  );
  protected readonly conflicts = new ItemPages(() =>
    this.conflictCount()
      ? {
          importId: this.shown().id,
          version: this.shown().fingerprint,
          action: 'conflict',
        }
      : null,
  );

  protected readonly locate = locate;
  protected readonly nameChanged = nameChanged;
  protected readonly showValue = showValue;

  protected explain({ reason }: Item) {
    return DOUBTS[reason ?? ''] ?? '';
  }

  protected showBirth(birthDate: string | null | undefined) {
    return birthDate ? formatDay(birthDate) : 'Non renseigné';
  }

  /** As the line would make them */
  protected describeRole({ subject, values }: Item) {
    if (subject !== 'pupil') return ROLE_OF_FILE[subject] ?? '';
    return values.className ? `Élève de ${values.className}` : 'Élève';
  }

  protected describeCandidate(person: Candidate) {
    const roles = [
      person.isPupil ? 'Élève' : person.wasPupil ? 'Ancien élève' : '',
      person.isGuardian ? 'Responsable' : '',
      person.isTeacher ? 'Professeur' : '',
    ].filter(Boolean);
    return roles.join(', ') || 'Sans rôle actuel';
  }

  protected choicesFor({ values }: Item) {
    const candidates = values.candidates ?? [];
    const isAlone = candidates.length === 1;
    return [
      ...candidates.map(({ ref, name, birthDate }, index) => ({
        value: ref,
        label: isAlone
          ? 'Même personne'
          : `Fiche ${index + 1} : ${name}${birthDate ? `, né le ${formatDay(birthDate)}` : ''}`,
      })),
      { value: 'new', label: 'Personne différente' },
      { value: 'skip', label: 'Ignorer cette ligne' },
    ];
  }

  protected describeChoice(choice: string, { label }: Item) {
    if (choice === 'skip') return 'Cette ligne ne sera pas importée.';
    return choice === 'new'
      ? `Une nouvelle fiche sera créée pour ${label}.`
      : 'La fiche de Gadia sera complétée avec cette ligne.';
  }

  protected choiceOf(item: Item) {
    return this.answers.choiceOf(item, item.values.choice);
  }
}
