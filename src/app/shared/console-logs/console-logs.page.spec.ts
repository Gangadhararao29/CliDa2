import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IonicModule } from '@ionic/angular';
import { CommonService } from '../../services/common.service';
import { ConsoleLogService } from '../../services/console-log.service';
import { LogEntry } from '../../models/console-log.model';
import { ConsoleLogsPage } from './console-logs.page';

describe('ConsoleLogsPage', () => {
  let component: ConsoleLogsPage;
  let fixture: ComponentFixture<ConsoleLogsPage>;
  let logsSignal: ReturnType<typeof signal<LogEntry[]>>;
  let clearSpy: jasmine.Spy;

  beforeEach(async () => {
    logsSignal = signal<LogEntry[]>([
      { timestamp: '2026-12-07T10:00:00Z', level: 'error', message: 'Error 1' },
      { timestamp: '2026-12-07T10:01:00Z', level: 'warn', message: 'Warn 1' },
      { timestamp: '2026-12-07T10:02:00Z', level: 'log', message: 'Log 1' },
    ]);
    clearSpy = jasmine.createSpy('clear').and.callFake(() => logsSignal.set([]));

    await TestBed.configureTestingModule({
      declarations: [ConsoleLogsPage],
      imports: [IonicModule.forRoot()],
      providers: [
        {
          provide: ConsoleLogService,
          useValue: {
            logs: logsSignal.asReadonly(),
            clear: clearSpy,
          },
        },
        {
          provide: CommonService,
          useValue: {
            getTheme: () => 'light',
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ConsoleLogsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show warnings by default and hide or show warnings via the toolbar button', async () => {
    const warningToggleBtn = fixture.nativeElement.querySelector(
      'ion-button[aria-label="Show or hide warnings"]',
    ) as (HTMLElement & { color?: string }) | null;
    const warningIcon = warningToggleBtn?.querySelector('ion-icon') as
      | (HTMLElement & { name?: string })
      | null;

    expect(warningToggleBtn).toBeTruthy();
    expect(warningToggleBtn?.getAttribute('title')).toBe('Hide warnings');
    expect(warningToggleBtn?.color).toBe('warning');
    expect(warningIcon?.name).toBe('warning');
    expect(component.logs.some((log) => log.level === 'warn')).toBeTrue();

    component.toggleExpand(0);
    expect(component.isExpanded(0)).toBeTrue();

    warningToggleBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.showWarnings).toBeFalse();
    expect(warningToggleBtn?.getAttribute('title')).toBe('Show warnings');
    expect(warningToggleBtn?.color).toBe('medium');
    expect(warningIcon?.name).toBe('warning-outline');
    expect(component.logs.some((log) => log.level === 'warn')).toBeFalse();
    expect(component.logs.map((log) => log.level)).toEqual(['log', 'error']);
    expect(component.isExpanded(0)).toBeFalse();

    warningToggleBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(component.showWarnings).toBeTrue();
    expect(warningToggleBtn?.getAttribute('title')).toBe('Hide warnings');
    expect(warningToggleBtn?.color).toBe('warning');
    expect(warningIcon?.name).toBe('warning');
    expect(component.logs.some((log) => log.level === 'warn')).toBeTrue();
  });

  it('should keep clear button enabled when only warnings exist and warnings are hidden', async () => {
    logsSignal.set([
      { timestamp: '2026-12-07T10:01:00Z', level: 'warn', message: 'Only warning' },
    ]);
    component.showWarnings = false;
    fixture.detectChanges();
    await fixture.whenStable();

    const clearBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      'ion-button[aria-label="Clear console logs"]',
    );

    expect(component.logs.length).toBe(0);
    expect(clearBtn?.hasAttribute('disabled')).toBeFalse();
  });
});
