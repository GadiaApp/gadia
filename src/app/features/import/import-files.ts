import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AeBadge,
  AeBanner,
  AeButton,
  AeFileDrop,
  AeIcon,
} from '@gadia/aether-ui';
import { catchError, concatMap, from, map, Observable, of, tap } from 'rxjs';

import { ApiClient, ApiFailure } from '@core/api-client';
import { counted } from '@shared/texts';

import {
  CSV_KINDS,
  describeImportFailure,
  explainRefusal,
  OFFICIAL_FILES,
  OfficialKind,
  Refusal,
  ShownImport,
  WRONG_SORT,
} from './import-texts';

const ACCEPTED = { official: '.xml,.zip', csv: '.csv,.txt' };

interface Line {
  id: string | null;
  name: string;
  detail: string;
  file: string;
}

/**
 * Second step: the files, sent one by one so that each refusal can be explained.
 */
@Component({
  selector: 'gadia-import-files',
  imports: [AeBadge, AeBanner, AeButton, AeFileDrop, AeIcon],
  templateUrl: './import-files.html',
  host: { class: 'flex flex-col gap-5' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImportFiles {
  private readonly api = inject(ApiClient);
  private readonly destroyed = inject(DestroyRef);

  readonly shown = input.required<ShownImport>();
  readonly isLeaving = input(false);
  readonly changed = output<void>();
  readonly finished = output<void>();

  protected readonly counted = counted;
  protected readonly refusals = signal<Refusal[]>([]);
  protected readonly problem = signal('');
  protected readonly sending = signal<string | null>(null);

  protected readonly isCsv = computed(() => this.shown().source === 'csv');
  protected readonly accepted = computed(() => ACCEPTED[this.shown().source]);
  protected readonly lines = computed<Line[]>(() => {
    const { files, officialFiles } = this.shown();
    if (this.isCsv())
      return files.map(({ id, name, kind, rowCount }) => ({
        id,
        name,
        detail: `${CSV_KINDS[kind]}, ${counted(rowCount, 'ligne')}`,
        file: name,
      }));
    return Object.entries(OFFICIAL_FILES).map(([kind, text]) => {
      const found = officialFiles.find((one) => one.kind === kind);
      return {
        id: found?.id ?? null,
        name: text.name,
        detail: found ? `${text.detail} – ${found.name}` : text.missing,
        file: found?.name ?? '',
      };
    });
  });
  protected readonly hasFiles = computed(() =>
    this.lines().some(({ id }) => id !== null),
  );
  protected readonly obstacle = computed(() => {
    if (this.refusals().length)
      return 'Remplacez ou ignorez les fichiers refusés pour continuer.';
    return this.hasFiles() ? '' : 'Déposez un fichier au moins pour continuer.';
  });
  protected readonly nextStep = computed(() => {
    if (this.isCsv()) return 'Associer les colonnes';
    const missing: OfficialKind[] = this.shown().missing;
    return this.hasFiles() && missing.includes('siecle_guardians')
      ? 'Continuer sans les responsables'
      : 'Vérifier les données';
  });

  protected send(files: File[]) {
    if (this.sending() !== null) return;
    this.problem.set('');
    from(files)
      .pipe(
        concatMap((file) => this.upload(file)),
        takeUntilDestroyed(this.destroyed),
      )
      .subscribe({
        error: (failure: ApiFailure) => {
          this.problem.set(describeImportFailure(failure));
          this.end();
        },
        complete: () => this.end(),
      });
  }

  protected refuse(files: File[]) {
    const reason = WRONG_SORT[this.shown().source];
    for (const { name } of files) this.keep({ file: name, ...reason });
  }

  protected ignore(name: string) {
    this.refusals.update((list) => list.filter(({ file }) => file !== name));
  }

  protected remove(fileId: string) {
    if (this.sending() !== null) return;
    this.sending.set('');
    this.problem.set('');
    const params = { id: this.shown().id, fileId };
    this.api
      .call('import_files.remove', { params })
      .pipe(takeUntilDestroyed(this.destroyed))
      .subscribe({
        next: () => this.end(),
        error: (failure: ApiFailure) => {
          this.problem.set(describeImportFailure(failure));
          this.end();
        },
      });
  }

  /** The next files are still sent when the problem comes from this one */
  private upload(file: File): Observable<void> {
    this.sending.set(file.name);
    const body = new FormData();
    body.append('file', file);
    const request = { params: { id: this.shown().id }, body };
    const answer: Observable<unknown> = this.isCsv()
      ? this.api.call('import_files.add', request)
      : this.api.call('import_files.add_official', request);
    return answer.pipe(
      tap(() => this.ignore(file.name)),
      map(() => undefined),
      catchError((failure: ApiFailure) => {
        const reason = explainRefusal(failure);
        if (!reason) throw failure;
        this.keep({ file: file.name, ...reason });
        return of(undefined);
      }),
    );
  }

  private keep(refusal: Refusal) {
    this.ignore(refusal.file);
    this.refusals.update((list) => [...list, refusal]);
  }

  private end() {
    this.sending.set(null);
    this.changed.emit();
  }
}
