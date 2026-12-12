import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { grid, gridOutline, home, homeOutline, images, imagesOutline, person, personOutline } from 'ionicons/icons';
import { I18nService } from '../../core/i18n/i18n.service';

/** Navegación inferior: Inicio, Categorías, Galería y Perfil. El editor se abre fuera, a pantalla completa. */
@Component({
  selector: 'app-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  template: `
    <ion-tabs (ionTabsDidChange)="selected.set($event.tab)">
      <ion-tab-bar slot="bottom" class="app-tab-bar">
        <ion-tab-button tab="home" data-testid="tab-home">
          <ion-icon [name]="selected() === 'home' ? 'home' : 'home-outline'" aria-hidden="true"></ion-icon>
          <ion-label>{{ t().tabs.home }}</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="categories" data-testid="tab-categories">
          <ion-icon [name]="selected() === 'categories' ? 'grid' : 'grid-outline'" aria-hidden="true"></ion-icon>
          <ion-label>{{ t().tabs.categories }}</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="gallery" data-testid="tab-gallery">
          <ion-icon [name]="selected() === 'gallery' ? 'images' : 'images-outline'" aria-hidden="true"></ion-icon>
          <ion-label>{{ t().tabs.gallery }}</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="profile" data-testid="tab-profile">
          <ion-icon [name]="selected() === 'profile' ? 'person' : 'person-outline'" aria-hidden="true"></ion-icon>
          <ion-label>{{ t().tabs.profile }}</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsPage {
  protected readonly selected = signal('home');
  protected readonly t = inject(I18nService).t;

  constructor() {
    addIcons({ home, homeOutline, grid, gridOutline, images, imagesOutline, person, personOutline });
  }
}
