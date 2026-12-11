import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { alertCircleOutline, brushOutline, imagesOutline, sparklesOutline, timeOutline } from 'ionicons/icons';

/** Estado vacío o de error: icono, título, explicación y acciones opcionales (contenido proyectado). */
@Component({
  selector: 'app-empty-state',
  imports: [IonIcon],
  template: `
    <div class="empty" [attr.role]="alert() ? 'alert' : null">
      <span class="icon"><ion-icon [name]="icon()" aria-hidden="true"></ion-icon></span>
      <p class="title">{{ heading() }}</p>
      @if (message()) {
        <p class="message">{{ message() }}</p>
      }
      <div class="actions"><ng-content /></div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .empty {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 6px;
      padding: 28px 24px;
      animation: app-fade-up 320ms ease-out both;
    }
    .icon {
      display: grid;
      place-items: center;
      width: 64px;
      height: 64px;
      margin-bottom: 6px;
      border-radius: 22px;
      background: var(--app-primary-soft, rgba(108, 92, 231, 0.12));
      color: var(--ion-color-primary, #6c5ce7);
      font-size: 30px;
    }
    .title { margin: 0; font-size: 16px; font-weight: 700; color: var(--app-text, #2b2540); }
    .message { margin: 0; max-width: 320px; font-size: 14px; line-height: 1.45; color: var(--app-text-muted, #6b6680); white-space: pre-line; }
    .actions:not(:empty) { margin-top: 10px; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmptyStateComponent {
  readonly icon = input('sparkles-outline');
  readonly heading = input.required<string>();
  readonly message = input('');
  /** Para errores: el lector de pantalla lo anuncia (role=alert). */
  readonly alert = input(false);

  constructor() {
    addIcons({ alertCircleOutline, brushOutline, imagesOutline, sparklesOutline, timeOutline });
  }
}
