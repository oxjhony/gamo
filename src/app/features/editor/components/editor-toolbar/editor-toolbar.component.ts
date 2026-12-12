import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowRedo, arrowUndo, bulb, bulbOutline, refresh, removeCircleOutline, save, saveOutline } from 'ionicons/icons';
import { I18nService } from '../../../../core/i18n/i18n.service';
import { SaveStatus } from '../../../../core/persistence/coloring-persistence.service';

/** Barra de acciones del editor. Solo emite eventos; no conoce el motor. */
@Component({
  selector: 'app-editor-toolbar',
  imports: [IonIcon, IonRippleEffect],
  template: `
    <div class="toolbar" role="toolbar" [attr.aria-label]="t().toolbar.label">
      <button type="button" class="tool ion-activatable" [attr.aria-label]="t().toolbar.undo" data-testid="undo" [disabled]="!canUndo()" (click)="undo.emit()">
        <ion-icon name="arrow-undo" aria-hidden="true"></ion-icon>
        <span class="caption">{{ t().toolbar.undo }}</span>
        <ion-ripple-effect></ion-ripple-effect>
      </button>
      <button type="button" class="tool ion-activatable" [attr.aria-label]="t().toolbar.redo" data-testid="redo" [disabled]="!canRedo()" (click)="redo.emit()">
        <ion-icon name="arrow-redo" aria-hidden="true"></ion-icon>
        <span class="caption">{{ t().toolbar.redo }}</span>
        <ion-ripple-effect></ion-ripple-effect>
      </button>
      <button
        type="button"
        class="tool ion-activatable"
        [class.is-active]="highlighting()"
        [attr.aria-label]="t().toolbar.highlightLabel"
        data-testid="highlight"
        [attr.aria-pressed]="highlighting()"
        (click)="highlightToggle.emit()"
      >
        <ion-icon [name]="highlighting() ? 'bulb' : 'bulb-outline'" aria-hidden="true"></ion-icon>
        <span class="caption">{{ t().toolbar.highlight }}</span>
        <ion-ripple-effect></ion-ripple-effect>
      </button>
      <button
        type="button"
        class="tool ion-activatable"
        [class.is-active]="erasing()"
        [attr.aria-label]="t().toolbar.eraseLabel"
        data-testid="erase"
        [attr.aria-pressed]="erasing()"
        (click)="eraseToggle.emit()"
      >
        <ion-icon name="remove-circle-outline" aria-hidden="true"></ion-icon>
        <span class="caption">{{ t().toolbar.erase }}</span>
        <ion-ripple-effect></ion-ripple-effect>
      </button>
      <button type="button" class="tool ion-activatable" [attr.aria-label]="t().editor.resetTitle" data-testid="reset" [disabled]="!canReset()" (click)="resetRequest.emit()">
        <ion-icon name="refresh" aria-hidden="true"></ion-icon>
        <span class="caption">{{ t().toolbar.reset }}</span>
        <ion-ripple-effect></ion-ripple-effect>
      </button>
      <button
        type="button"
        class="tool ion-activatable save-button"
        [attr.aria-label]="t().toolbar.saveLabel"
        data-testid="save"
        [disabled]="saving()"
        (click)="saveRequest.emit()"
      >
        <ion-icon [name]="saveStatus() === 'saved' ? 'save' : 'save-outline'" aria-hidden="true"></ion-icon>
        <span class="caption save-status" data-testid="save-status" [attr.data-status]="saveStatus()" aria-live="polite">{{ saveLabel() }}</span>
        <ion-ripple-effect></ion-ripple-effect>
      </button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .toolbar {
      display: grid;
      grid-template-columns: repeat(6, minmax(0, 1fr));
      gap: 2px;
      padding: 4px 6px;
      max-width: 560px;
      margin: 0 auto;
    }
    .tool {
      position: relative;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-height: 48px;
      padding: 4px 2px;
      border: 0;
      border-radius: 14px;
      background: transparent;
      color: var(--app-text, #2b2540);
      font: inherit;
      cursor: pointer;
      transition: background-color 160ms ease, color 160ms ease, opacity 160ms ease;
    }
    .tool ion-icon { font-size: 22px; }
    .tool:disabled { opacity: 0.35; cursor: default; }
    .tool.is-active { background: var(--app-primary-soft, rgba(108, 92, 231, 0.14)); color: var(--ion-color-primary, #6c5ce7); }
    .tool:focus-visible { outline: 2px solid var(--ion-color-primary, #6c5ce7); outline-offset: -2px; }
    .caption {
      font-size: 10.5px;
      line-height: 1.1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 100%;
      color: var(--app-text-muted, #6b6680);
    }
    .tool.is-active .caption { color: inherit; font-weight: 600; }
    .save-status[data-status='error'] { color: var(--ion-color-danger, #c00); font-weight: 600; }
    .save-status[data-status='saved'] { color: var(--ion-color-success, #2a9d8f); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditorToolbarComponent {
  protected readonly t = inject(I18nService).t;

  readonly canUndo = input(false);
  readonly canRedo = input(false);
  readonly canReset = input(false);
  readonly saveStatus = input<SaveStatus>('idle');
  readonly saving = input(false);
  readonly erasing = input(false);
  readonly highlighting = input(true);

  readonly undo = output();
  readonly redo = output();
  readonly resetRequest = output();
  readonly saveRequest = output();
  readonly eraseToggle = output();
  readonly highlightToggle = output();

  constructor() {
    addIcons({ arrowUndo, arrowRedo, refresh, removeCircleOutline, bulb, bulbOutline, save, saveOutline });
  }

  saveLabel(): string {
    switch (this.saveStatus()) {
      case 'pending':
      case 'saving':
        return this.t().toolbar.saving;
      case 'saved':
        return this.t().toolbar.saved;
      case 'error':
        return this.t().toolbar.error;
      default:
        return this.t().toolbar.save;
    }
  }
}
