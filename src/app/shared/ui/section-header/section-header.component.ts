import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { chevronForward } from 'ionicons/icons';
import { I18nService } from '../../../core/i18n/i18n.service';

/** Título de sección con enlace opcional ("Ver todo"). */
@Component({
  selector: 'app-section-header',
  imports: [RouterLink, IonIcon],
  template: `
    <div class="header">
      <div class="titles">
        <h2>{{ heading() }}</h2>
        @if (subtitle()) {
          <p>{{ subtitle() }}</p>
        }
      </div>
      @if (link()) {
        <a class="more" [routerLink]="link()">{{ t().common.seeAll }}<ion-icon name="chevron-forward" aria-hidden="true"></ion-icon></a>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    .header { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; padding: 0 var(--app-gutter, 16px); margin: 22px 0 10px; }
    h2 { margin: 0; font-size: 18px; font-weight: 800; letter-spacing: -0.01em; color: var(--app-text, #14213d); }
    p { margin: 2px 0 0; font-size: 13px; color: var(--app-text-muted, #56627a); }
    .more {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      flex: 0 0 auto;
      font-size: 13px;
      font-weight: 700;
      color: var(--ion-color-primary, #1f4e9e);
      text-decoration: none;
      padding: 6px 0;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionHeaderComponent {
  readonly heading = input.required<string>();
  readonly subtitle = input('');
  readonly link = input<string | readonly string[] | null>(null);
  protected readonly t = inject(I18nService).t;

  constructor() {
    addIcons({ chevronForward });
  }
}
