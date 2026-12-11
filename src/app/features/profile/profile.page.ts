import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToggle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { bulbOutline, checkmarkDoneOutline, colorFillOutline, phonePortraitOutline, brushOutline, contrastOutline } from 'ionicons/icons';
import { LibraryService } from '../../core/library/library.service';
import { PreferencesService } from '../../core/preferences/preferences.service';
import { ThemePreference } from '../../domain/preferences/preferences';
import { categoryVisual, registerCategoryIcons } from '../../shared/ui/category-visuals';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ProgressRingComponent } from '../../shared/ui/progress-ring/progress-ring.component';

/** Perfil: estadísticas reales, progreso general y por categoría, y preferencias. */
@Component({
  selector: 'app-profile',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonList,
    IonItem,
    IonLabel,
    IonToggle,
    IonIcon,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    IonButton,
    ProgressRingComponent,
    EmptyStateComponent,
  ],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage implements ViewWillEnter {
  protected readonly library = inject(LibraryService);
  protected readonly preferences = inject(PreferencesService);
  protected readonly visual = categoryVisual;

  constructor() {
    registerCategoryIcons();
    addIcons({ bulbOutline, checkmarkDoneOutline, colorFillOutline, phonePortraitOutline, brushOutline, contrastOutline });
  }

  ionViewWillEnter(): void {
    this.refresh();
  }

  refresh(): void {
    void this.library.refresh();
  }

  setHighlight(checked: boolean): void {
    void this.preferences.set('highlightPending', checked);
  }

  setHaptics(checked: boolean): void {
    void this.preferences.set('haptics', checked);
  }

  setTheme(value: unknown): void {
    if (value === 'system' || value === 'light' || value === 'dark') {
      void this.preferences.set('theme', value as ThemePreference);
    }
  }
}
