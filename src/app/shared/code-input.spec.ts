import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AeField } from '@gadia/aether-ui';

import { CodeInput } from './code-input';

@Component({
  imports: [AeField, CodeInput],
  template: `<ae-field label="Code">
    <gadia-code-input
      [kind]="kind()"
      [(value)]="value"
      (filled)="filled.push($event)"
    />
  </ae-field>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Host {
  readonly kind = signal<'digits' | 'printed'>('digits');
  readonly value = signal('');
  readonly filled: string[] = [];
}

describe('CodeInput', () => {
  let fixture: ComponentFixture<Host>;
  let control: HTMLInputElement;

  const boxes = () =>
    [...fixture.nativeElement.querySelectorAll('[data-box]')].map((box) =>
      box.textContent.trim(),
    );
  const active = () =>
    [...fixture.nativeElement.querySelectorAll('[data-box]')].findIndex((box) =>
      box.classList.contains('gadia-code-active'),
    );
  /** Types like a keyboard: the selection is replaced, and the cursor moves after it */
  const type = (text: string) => {
    for (const character of text) {
      const { selectionStart, selectionEnd } = control;
      control.setRangeText(character, selectionStart!, selectionEnd!, 'end');
      control.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
  };
  const press = (key: string) => {
    control.dispatchEvent(new KeyboardEvent('keydown', { key }));
    fixture.detectChanges();
  };

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    control = fixture.nativeElement.querySelector('input');
    control.focus();
    control.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
  });

  afterEach(() => fixture.nativeElement.remove());

  it('is a single named field, that phones and password managers fill', () => {
    expect(control.labels?.[0].textContent?.trim()).toBe('Code');
    expect(control.autocomplete).toBe('one-time-code');
    expect(control.inputMode).toBe('numeric');
    expect(boxes()).toEqual(['', '', '', '', '', '']);
  });

  it('goes to the next box after each digit, and says when it is full', () => {
    expect(active()).toBe(0);
    type('12');
    expect(boxes()).toEqual(['1', '2', '', '', '', '']);
    expect(active()).toBe(2);
    type('a');
    expect(active()).toBe(2);
    expect(fixture.componentInstance.filled).toEqual([]);
    type('3456');
    expect(fixture.componentInstance.value()).toBe('123456');
    expect(fixture.componentInstance.filled).toEqual(['123456']);
  });

  it('replaces the digit of a box, without moving the others', () => {
    type('12345');
    press('ArrowLeft');
    press('ArrowLeft');
    press('ArrowLeft');
    expect(active()).toBe(2);
    type('9');
    expect(boxes()).toEqual(['1', '2', '9', '4', '5', '']);
    expect(active()).toBe(3);
    press('ArrowRight');
    press('ArrowRight');
    press('ArrowRight');
    expect(active()).toBe(5);
  });

  it('puts a digit back in the place of the one erased', () => {
    type('12945');
    for (let step = 0; step < 3; step++) press('ArrowLeft');
    control.setRangeText('', 2, 3, 'end');
    const inputType = 'deleteContentBackward';
    control.dispatchEvent(new InputEvent('input', { inputType }));
    control.dispatchEvent(new KeyboardEvent('keyup', { key: 'Backspace' }));
    type('3');
    expect(boxes().join('')).toBe('12345');
  });

  it('replaces everything when a whole code is pasted', () => {
    type('12');
    const clipboardData = new DataTransfer();
    clipboardData.setData('text', '345 678');
    control.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData, cancelable: true }),
    );
    fixture.detectChanges();
    expect(boxes().join('')).toBe('345678');
    expect(fixture.componentInstance.filled).toEqual(['345678']);
  });

  it('starts again on a full field that gets the focus', () => {
    type('123456');
    control.blur();
    control.dispatchEvent(new Event('blur'));
    control.focus();
    control.dispatchEvent(new Event('focus'));
    type('7');
    expect(boxes().join('')).toBe('7');
    expect(fixture.componentInstance.filled.length).toBe(1);
  });

  it('opens the box that is touched, or the first empty one', () => {
    type('1234');
    const touch = (index: number) => {
      const box = fixture.nativeElement.querySelectorAll('[data-box]')[index];
      const { left } = box.getBoundingClientRect();
      control.dispatchEvent(new MouseEvent('click', { clientX: left + 2 }));
      fixture.detectChanges();
    };
    touch(1);
    expect(active()).toBe(1);
    touch(5);
    expect(active()).toBe(4);
  });

  it('accepts a whole code with spaces or dashes', () => {
    control.value = '123 456';
    control.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(boxes().join('')).toBe('123456');

    fixture.componentInstance.kind.set('printed');
    fixture.componentInstance.value.set('');
    fixture.detectChanges();
    control.value = '7kqm2-xfh89';
    control.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(boxes().join('')).toBe('7kqm2xfh89');
  });
});
