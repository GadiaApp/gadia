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
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AeBanner, AeButton, AeInput } from '@gadia/aether-ui';
import { catchError, concatMap, EMPTY, map, Subject } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { listed } from '@shared/texts';

import {
  CSV_KINDS,
  CsvFile,
  CsvKind,
  describeImportFailure,
  nameField,
  ShownImport,
} from './import-texts';

type Field = string | null;

interface Choice {
  file: CsvFile;
  kind: CsvKind;
  columns: Field[];
  /** What to choose again, once the fields of the new kind are known */
  former?: Field[];
}

/** "la date de naissance", inside a sentence */
const inside = (text: string) =>
  /^[A-Z]{2}/.test(text) ? text : text[0].toLowerCase() + text.slice(1);

const ARTICLES: Record<string, string> = {
  lastName: 'le ',
  firstName: 'le ',
  birthDate: 'la ',
  name: 'le ',
  groupKind: 'la colonne ',
  group: 'le ',
  subject: 'la ',
  place: 'la ',
  pupilLastName: 'le ',
  pupilFirstName: 'le ',
  pupilBirthDate: 'la ',
};

/**
 * Third step, for the CSV files: what each column holds. Each choice is saved at once, one after
 * the other, and the last one stays on the screen.
 */
@Component({
  selector: 'gadia-import-columns',
  imports: [AeBanner, AeButton, AeInput],
  templateUrl: './import-columns.html',
  host: { class: 'flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportColumns {
  private readonly api = inject(ApiClient);

  readonly shown = input.required<ShownImport>();
  readonly isLeaving = input(false);
  readonly finished = output<void>();
  readonly returned = output<void>();

  protected readonly kinds = Object.entries(CSV_KINDS);
  protected readonly nameField = nameField;
  protected readonly files = linkedSignal(() => this.shown().files);
  protected readonly problem = signal('');
  protected readonly waiting = signal(0);
  protected readonly isBlocked = computed(() =>
    this.files().some(({ mistake }) => mistake !== null),
  );

  private readonly choices = new Subject<Choice>();
  private readonly last = new Map<string, Choice>();

  constructor() {
    this.choices
      .pipe(
        concatMap((choice) => this.save(choice)),
        takeUntilDestroyed(),
      )
      .subscribe(({ choice, saved }) => this.receive(choice, saved));
  }

  protected choose(file: CsvFile, index: number, field: string) {
    const columns = file.columns.map((column, position) =>
      position === index ? field || null : column.field,
    );
    this.ask({ file, kind: file.kind, columns });
  }

  protected changeKind(file: CsvFile, kind: string) {
    this.ask({
      file,
      kind: kind as CsvKind,
      columns: file.columns.map(() => null),
      former: file.columns.map(({ field }) => field),
    });
  }

  protected isUnread({ columns }: CsvFile) {
    return columns.every(({ examples }) => examples.length === 0);
  }

  protected nameColumn(header: string, index: number) {
    return header.trim() || `Colonne ${index + 1}`;
  }

  protected showExamples = (examples: string[]) =>
    examples.map((text) => text.trim() || 'vide').join(', ');

  protected describeMistake({ kind, mistake }: CsvFile) {
    if (!mistake) return null;
    const names = mistake.fields.map((field) => ({
      article: ARTICLES[field] ?? '',
      name: inside(nameField(kind, field)),
    }));
    const text = listed(names.map(({ article, name }) => `${article}${name}`));
    if (mistake.code === 'E_COLUMN_TWICE')
      return {
        heading: 'Deux colonnes ont le même champ',
        body: `Choisissez une seule colonne pour ${text}.`,
      };
    return {
      heading: `Il manque ${text}`,
      body: mistake.fields.includes('pupilLastName')
        ? 'Gadia retrouve l’élève par son numéro, ou par son nom, son prénom et sa date de naissance.'
        : 'Gadia en a besoin pour lire chaque ligne. Associez-lui une colonne du fichier.',
    };
  }

  private ask(choice: Choice) {
    const { file, kind, columns } = choice;
    this.last.set(file.id, choice);
    this.waiting.update((count) => count + 1);
    this.problem.set('');
    this.show({
      ...file,
      kind,
      columns: file.columns.map((column, index) => ({
        ...column,
        field: columns[index],
      })),
    });
    this.choices.next(choice);
  }

  private save(choice: Choice) {
    const { file, kind, columns } = choice;
    const params = { id: this.shown().id, fileId: file.id };
    const body = { kind, columns };
    return this.api.call('import_files.choose_columns', { params, body }).pipe(
      map((saved) => ({ choice, saved })),
      catchError((failure: ApiFailure) => {
        this.waiting.update((count) => count - 1);
        this.problem.set(describeImportFailure(failure));
        return EMPTY;
      }),
    );
  }

  private receive(choice: Choice, saved: CsvFile) {
    this.waiting.update((count) => count - 1);
    if (this.last.get(saved.id) !== choice) return;
    this.show(saved);
    const known = new Set(saved.fields.map(({ field }) => field));
    const columns = choice.former?.map((field) =>
      field && known.has(field) ? field : null,
    );
    if (columns?.some(Boolean))
      this.ask({ file: saved, kind: saved.kind, columns });
  }

  private show(file: CsvFile) {
    this.files.update((files) =>
      files.map((one) => (one.id === file.id ? file : one)),
    );
  }
}
