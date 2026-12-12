import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, expand, remove } from 'ionicons/icons';
import { I18nService } from '../../../../core/i18n/i18n.service';

/**
 * Controles de zoom flotantes sobre el lienzo: acercar, alejar y ver la ilustración completa.
 * Van en una esquina: en el centro de un lateral capturaban el segundo dedo del pellizco.
 */
@Component({
  selector: 'app-zoom-controls',
  imports: [IonIcon],
  template: `
    <div class="zoom" role="group" [attr.aria-label]="t().zoom.label">
      <button type="button" [attr.aria-label]="t().zoom.in" data-testid="zoom-in" [disabled]="scale() >= max() - 0.001" (click)="zoomIn.emit()">
        <ion-icon name="add" aria-hidden="true"></ion-icon>
      </button>
      <span class="level" data-testid="zoom-level" aria-live="polite">{{ percent() }}%</span>
      <button type="button" [attr.aria-label]="t().zoom.out" data-testid="zoom-out" [disabled]="scale() <= min() + 0.001" (click)="zoomOut.emit()">
        <ion-icon name="remove" aria-hidden="true"></ion-icon>
      </button>
      <span class="divider" aria-hidden="true"></span>
      <button type="button" [attr.aria-label]="t().zoom.fit" data-testid="fit" (click)="fit.emit()">
        <ion-icon name="expand" aria-hidden="true"></ion-icon>
      </button>
    </div>
  `,
  styles: `
    :host { display: block; }
    .zoom {
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 4px;
      border-radius: 22px;
      background: var(--app-glass, rgba(255, 255, 255, 0.86));
      box-shadow: var(--app-shadow-md, 0 6px 20px rgba(30, 20, 60, 0.14));
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
    }
    button {
      display: grid;
      place-items: center;
      width: 38px;
      height: 38px;
      border: 0;
      border-radius: 50%;
      background: transparent;
      color: var(--app-text, #2b2540);
      font-size: 20px;
      cursor: pointer;
      transition: background-color 150ms ease, opacity 150ms ease;
    }
    button:active:not(:disabled) { background: var(--app-primary-soft, rgba(108, 92, 231, 0.14)); }
    button:disabled { opacity: 0.3; cursor: default; }
    button:focus-visible { outline: 2px solid var(--ion-color-primary, #6c5ce7); }
    .level {
      min-width: 34px;
      text-align: center;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: var(--app-text-muted, #6b6680);
    }
    .divider { width: 1px; height: 20px; margin: 0 2px; background: var(--app-border, rgba(0, 0, 0, 0.1)); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ZoomControlsComponent {
  protected readonly t = inject(I18nService).t;

  readonly scale = input(1);
  readonly min = input(1);
  readonly max = input(8);

  readonly zoomIn = output();
  readonly zoomOut = output();
  readonly fit = output();

  protected readonly percent = computed(() => Math.round(this.scale() * 100));

  constructor() {
    addIcons({ add, remove, expand });
  }
}
