import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { AeInput } from '@gadia/aether-ui';

const KINDS = {
  /** Code of an authentication application */
  digits: { length: 6, refused: /\D/g, autocomplete: 'one-time-code' },
  /** Backup code, printed with letters and digits */
  printed: { length: 10, refused: /[^a-z0-9]/gi, autocomplete: 'off' },
} as const;

/**
 * Code typed in one box per character. The boxes are only drawn: a single transparent field
 * lies on top and receives everything. The next box comes by itself, a whole code can be
 * pasted or filled by a password manager, and a screen reader meets one field with one name.
 */
@Component({
  selector: 'gadia-code-input',
  imports: [AeInput],
  template: `
    <div class="relative">
      <div class="flex justify-center gap-1" aria-hidden="true">
        @for (box of boxes(); track box.index) {
          <span
            class="flex h-[3rem] max-w-[3rem] min-w-0 flex-1 items-center justify-center border bg-surface text-content uppercase tabular-nums"
            [class.border-border-strong]="!box.isActive"
            [class.border-accent]="box.isActive"
            [class.gadia-code-active]="box.isActive"
            [class.gadia-code-half]="box.startsHalf"
            [class.gadia-code-empty]="box.isActive && !box.character"
            data-box
            >{{ box.character }}</span
          >
        }
      </div>
      <input
        #control
        aeInput
        class="gadia-code-field"
        type="text"
        autocorrect="off"
        autocapitalize="none"
        spellcheck="false"
        [attr.inputmode]="kind() === 'digits' ? 'numeric' : 'text'"
        [attr.autocomplete]="rules().autocomplete"
        [value]="value()"
        (input)="read($event)"
        (paste)="paste($event)"
        (focus)="enter()"
        (blur)="active.set(null)"
        (click)="pick($event)"
        (keydown)="walk($event)"
        (keyup.home)="follow()"
        (keyup.end)="follow()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CodeInput {
  readonly kind = input<keyof typeof KINDS>('digits');
  readonly value = model('');

  /** The last box has just been filled */
  readonly filled = output<string>();

  protected readonly active = signal<number | null>(null);
  protected readonly rules = computed(() => KINDS[this.kind()]);
  protected readonly boxes = computed(() => {
    const { length } = this.rules();
    return Array.from({ length }, (_, index) => ({
      index,
      character: this.value()[index] ?? '',
      isActive: this.active() === index,
      startsHalf: index === length / 2,
    }));
  });

  private readonly control =
    viewChild.required<ElementRef<HTMLInputElement>>('control');

  focus() {
    this.control().nativeElement.focus();
  }

  /** Empties the boxes without waiting for the page to be drawn again */
  clear() {
    this.control().nativeElement.value = '';
    this.value.set('');
  }

  /** The next character replaces the whole code */
  selectAll() {
    this.control().nativeElement.setSelectionRange(0, this.value().length);
    this.active.set(0);
  }

  protected enter() {
    if (this.value().length === this.rules().length) this.selectAll();
    else this.moveTo(this.value().length);
  }

  /** A whole code takes the place of what was typed, wherever the cursor is */
  protected paste(event: ClipboardEvent) {
    const { length, refused } = this.rules();
    const text = event.clipboardData?.getData('text').replace(refused, '');
    if (text?.length !== length) return;
    event.preventDefault();
    this.control().nativeElement.value = text;
    this.read(event);
  }

  /**
   * Spaces and dashes are dropped. After an erased character, nothing is selected: the next
   * one takes its place.
   */
  protected read(event: Event) {
    const { nativeElement: control } = this.control();
    const { length, refused } = this.rules();
    const caret = control.selectionStart ?? control.value.length;
    const before = control.value.slice(0, caret).replace(refused, '');
    const text = control.value.replace(refused, '').slice(0, length);
    if (control.value !== text) control.value = text;
    this.value.set(text);
    const { inputType } = event as InputEvent;
    if (inputType?.startsWith('delete')) {
      control.setSelectionRange(before.length, before.length);
      this.active.set(Math.min(before.length, length - 1));
      return;
    }
    this.moveTo(before.length);
    if (text.length === length) this.filled.emit(text);
  }

  /**
   * Selects the character of a box: the next key replaces it, instead of pushing the others.
   */
  protected moveTo(position: number) {
    const { nativeElement: control } = this.control();
    const last = this.rules().length - 1;
    const start = Math.max(0, Math.min(position, control.value.length, last));
    control.setSelectionRange(start, start + 1);
    this.active.set(start);
  }

  protected pick({ clientX }: MouseEvent) {
    const boxes = [
      ...this.control().nativeElement.parentElement!.querySelectorAll(
        '[data-box]',
      ),
    ];
    const index = boxes.findIndex(
      (box) => clientX <= box.getBoundingClientRect().right,
    );
    this.moveTo(index < 0 ? boxes.length : index);
  }

  protected walk(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step || event.shiftKey || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    this.moveTo((this.active() ?? 0) + step);
  }

  /** The Home and End keys move the cursor without any other event */
  protected follow() {
    const { selectionStart, selectionEnd } = this.control().nativeElement;
    if (selectionStart === selectionEnd) this.moveTo(selectionStart ?? 0);
  }
}
