import {
  Directive,
  ElementRef,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  SimpleChanges,
} from '@angular/core';

/**
 * Default rotating placeholder hints tailored to `ClientsSearchPipe`
 * (`src/app/pipes/client-search.pipe.ts`) capabilities.
 */
export const CLIENT_SEARCH_PLACEHOLDER_HINTS: readonly string[] = [
  'Search by name',
  'Try amount: 50K or 1.5L',
  'Filter amount: >50K or <=2L',
  'Approx. ±10%: ~50K or ~1L',
  'Search by start year: 2024',
  'Try interest rate: 1.5 or 2',
];

@Directive({
  selector: '[appSearchPlaceholderHints]',
  standalone: false,
})
export class SearchPlaceholderHintsDirective
  implements OnInit, OnChanges, OnDestroy
{
  @Input('appSearchPlaceholderHints')
  set customHints(value: readonly string[] | string | null | undefined) {
    this.hints =
      Array.isArray(value) && value.length > 0
        ? value
        : CLIENT_SEARCH_PLACEHOLDER_HINTS;
  }

  @Input() hintInterval = 3500;

  private hints: readonly string[] = CLIENT_SEARCH_PLACEHOLDER_HINTS;
  private currentIndex = 0;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private initialized = false;

  constructor(
    private el: ElementRef<HTMLIonSearchbarElement | HTMLInputElement>,
    private ngZone: NgZone,
  ) {}

  ngOnInit(): void {
    this.initialized = true;
    this.applyCurrentHint();
    this.startRotation();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (!this.initialized) {
      return;
    }

    if (changes['customHints'] || changes['hintInterval']) {
      this.currentIndex = 0;
      this.applyCurrentHint();
      this.startRotation();
    }
  }

  ngOnDestroy(): void {
    this.clearRotation();
  }

  private startRotation(): void {
    this.clearRotation();

    if (this.hints.length <= 1 || this.hintInterval <= 0) {
      return;
    }

    // Run outside Angular zone so background placeholder ticks do not trigger app-wide change detection.
    this.ngZone.runOutsideAngular(() => {
      this.intervalId = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) {
          return;
        }
        if (this.hasSearchValue()) {
          return;
        }
        this.currentIndex = (this.currentIndex + 1) % this.hints.length;
        this.applyCurrentHint();
      }, this.hintInterval);
    });
  }

  private clearRotation(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private hasSearchValue(): boolean {
    const value = this.el.nativeElement.value;
    return value !== null && value !== undefined && String(value).trim().length > 0;
  }

  private applyCurrentHint(): void {
    this.el.nativeElement.placeholder = this.hints[this.currentIndex] ?? '';
  }
}
