import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonHeader, IonIcon, IonSpinner, IonToolbar, ViewWillEnter } from '@ionic/angular';
import { I18nService } from '../../core/i18n/i18n.service';
import { LibraryService } from '../../core/library/library.service';
import { AppLogoComponent } from '../../shared/ui/app-logo/app-logo.component';
import { ArtworkCardComponent } from '../../shared/ui/artwork-card/artwork-card.component';
import { categoryVisual, registerCategoryIcons } from '../../shared/ui/category-visuals';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ProgressRingComponent } from '../../shared/ui/progress-ring/progress-ring.component';
import { SectionHeaderComponent } from '../../shared/ui/section-header/section-header.component';

/**
 * Inicio: destacadas, accesos a categorías, dibujos recientes y recomendados.
 * Todo sale de LibraryService (catálogo + progreso guardado real).
 */
@Component({
  selector: 'app-home',
  imports: [
    RouterLink,
    IonHeader,
    IonToolbar,
    IonContent,
    IonIcon,
    IonSpinner,
    IonButton,
    AppLogoComponent,
    ArtworkCardComponent,
    EmptyStateComponent,
    ProgressRingComponent,
    SectionHeaderComponent,
  ],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements ViewWillEnter {
  protected readonly library = inject(LibraryService);
  protected readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly visual = categoryVisual;

  constructor() {
    registerCategoryIcons();
  }

  ionViewWillEnter(): void {
    void this.library.refresh();
  }

  retry(): void {
    void this.library.refresh();
  }

  categoryTitle(id: string): string | null {
    const title = this.library.category(id)?.title;
    return title ? this.i18n.content(title) : null;
  }
}
