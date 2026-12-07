import { Component } from '@angular/core';
import {
  ComponentFixture,
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import {
  CLIENT_SEARCH_PLACEHOLDER_HINTS,
  SearchPlaceholderHintsDirective,
} from './search-placeholder-hints.directive';

@Component({
  template: `<input
    [appSearchPlaceholderHints]="hints"
    [hintInterval]="interval"
    [value]="value"
  />`,
  standalone: false,
})
class TestHostComponent {
  hints: readonly string[] | string = '';
  interval = 3500;
  value = '';
}

describe('SearchPlaceholderHintsDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;
  let inputEl: HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [TestHostComponent, SearchPlaceholderHintsDirective],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    inputEl = fixture.nativeElement.querySelector('input');
  });

  it('sets the first default client search hint immediately', () => {
    fixture.detectChanges();
    expect(inputEl.placeholder).toBe(CLIENT_SEARCH_PLACEHOLDER_HINTS[0]);
  });

  it('rotates through hints every interval milliseconds', fakeAsync(() => {
    fixture.detectChanges();

    expect(inputEl.placeholder).toBe(CLIENT_SEARCH_PLACEHOLDER_HINTS[0]);

    tick(3500);
    expect(inputEl.placeholder).toBe(CLIENT_SEARCH_PLACEHOLDER_HINTS[1]);

    tick(3500);
    expect(inputEl.placeholder).toBe(CLIENT_SEARCH_PLACEHOLDER_HINTS[2]);

    fixture.destroy();
  }));

  it('wraps back to the first hint after the last hint', fakeAsync(() => {
    host.hints = ['Hint A', 'Hint B'];
    host.interval = 1000;
    fixture.detectChanges();

    expect(inputEl.placeholder).toBe('Hint A');

    tick(1000);
    expect(inputEl.placeholder).toBe('Hint B');

    tick(1000);
    expect(inputEl.placeholder).toBe('Hint A');

    fixture.destroy();
  }));

  it('pauses rotation while the input has text', fakeAsync(() => {
    host.hints = ['Hint A', 'Hint B'];
    host.interval = 1000;
    fixture.detectChanges();

    host.value = '50k';
    fixture.detectChanges();

    tick(1000);
    expect(inputEl.placeholder).toBe('Hint A');

    host.value = '';
    fixture.detectChanges();

    tick(1000);
    expect(inputEl.placeholder).toBe('Hint B');

    fixture.destroy();
  }));
});
