import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonButton, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowRedo, arrowUndo, bulb, bulbOutline, expand, refresh, removeCircleOutline } from 'ionicons/icons';
import { SaveStatus } from '../../../../core/persistence/coloring-persistence.service';

/** Barra de acciones del editor. Solo emite eventos; no conoce el motor. */
@Component({
  selector: 'app-editor-toolbar',
  imports: [IonButton, IonIcon],
  template: `
    <div class="toolbar">
      <ion-button fill="clear" aria-label="Deshacer" data-testid="undo" [disabled]="!canUndo()" (click)="undo.emit()">
        <ion-icon slot="icon-only" name="arrow-undo"></ion-icon>
      </ion-button>
      <ion-button fill="clear" aria-label="Rehacer" data-testid="redo" [disabled]="!canRedo()" (click)="redo.emit()">
        <ion-icon slot="icon-only" name="arrow-redo"></ion-icon>
      </ion-button>
      <ion-button fill="clear" aria-label="Restablecer ilustración" data-testid="reset" [disabled]="!canReset()" (click)="resetRequest.emit()">
        <ion-icon slot="icon-only" name="refresh"></ion-icon>
      </ion-button>
      <ion-button
        [fill]="erasing() ? 'solid' : 'clear'"
        aria-label="Borrar una región completada"
        data-testid="erase"
        [attr.aria-pressed]="erasing()"
        (click)="eraseToggle.emit()"
      >
        <ion-icon slot="icon-only" name="remove-circle-outline"></ion-icon>
      </ion-button>
      <ion-button
        fill="clear"
        aria-label="Resaltar regiones del número seleccionado"
        data-testid="highlight"
        [attr.aria-pressed]="highlighting()"
        (click)="highlightToggle.emit()"
      >
        <ion-icon slot="icon-only" [name]="highlighting() ? 'bulb' : 'bulb-outline'"></ion-icon>
      </ion-button>
      <span class="spacer"></span>
      <span class="save" data-testid="save-status" [attr.data-status]="saveStatus()" aria-live="polite">{{ saveLabel() }}</span>
      <ion-button fill="clear" aria-label="Ver ilustración completa" data-testid="fit" (click)="fit.emit()">
        <ion-icon slot="icon-only" name="expand"></ion-icon>
      </ion-button>
    </div>
  `,
  styles: `
    .toolbar { display: flex; align-items: center; padding: 0 4px; border-top: 1px solid rgba(0,0,0,.08); background: var(--ion-background-color, #fff); }
    .spacer { flex: 1; }
    .save { font-size: 12px; color: var(--ion-color-medium, #888); padding: 0 6px; }
    .save[data-status='error'] { color: var(--ion-color-danger, #c00); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditorToolbarComponent {
  readonly canUndo = input(false);
  readonly canRedo = input(false);
  readonly canReset = input(false);
  readonly saveStatus = input<SaveStatus>('idle');
  readonly erasing = input(false);
  readonly highlighting = input(true);

  readonly undo = output();
  readonly redo = output();
  readonly resetRequest = output();
  readonly fit = output();
  readonly eraseToggle = output();
  readonly highlightToggle = output();

  constructor() {
    addIcons({ arrowUndo, arrowRedo, refresh, expand, removeCircleOutline, bulb, bulbOutline });
  }

  saveLabel(): string {
    switch (this.saveStatus()) {
      case 'pending':
      case 'saving':
        return 'Guardando…';
      case 'saved':
        return 'Guardado';
      case 'error':
        return 'Error al guardar';
      default:
        return '';
    }
  }
}
