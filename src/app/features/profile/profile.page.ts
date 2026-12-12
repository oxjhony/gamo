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
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTitle,
  IonToggle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { bulbOutline, checkmarkDoneOutline, colorFillOutline, phonePortraitOutline, brushOutline, contrastOutline, languageOutline } from 'ionicons/icons';
import { I18nService } from '../../core/i18n/i18n.service';
import { LibraryService } from '../../core/library/library.service';
import { PreferencesService } from '../../core/preferences/preferences.service';
import { Language, isLanguage } from '../../domain/i18n/language';
import { ThemePreference } from '../../domain/preferences/preferences';
import { categoryVisual, registerCategoryIcons } from '../../shared/ui/category-visuals';
import { EmptyStateComponent } from '../../shared/ui/empty-state/empty-state.component';
import { ProgressRingComponent } from '../../shared/ui/progress-ring/progress-ring.component';

/** Cada idioma con su propio nombre, para que se reconozca aunque la app esté en otro. */
const LANGUAGE_NAMES: readonly { readonly id: Language; readonly name: string }[] = [
  { id: 'es', name: 'Español' },
  { id: 'en', name: 'English' },
  { id: 'pt', name: 'Português' },
  { id: 'fr', name: 'Français' },
];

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
    IonSelect,
    IonSelectOption,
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
  protected readonly i18n = inject(I18nService);
  protected readonly t = this.i18n.t;
  protected readonly preferences = inject(PreferencesService);
  protected readonly visual = categoryVisual;
  protected readonly languages = LANGUAGE_NAMES;

  constructor() {
    registerCategoryIcons();
    addIcons({ bulbOutline, checkmarkDoneOutline, colorFillOutline, phonePortraitOutline, brushOutline, contrastOutline, languageOutline });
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

  setLanguage(value: unknown): void {
    if (value === 'system' || isLanguage(value)) {
      void this.preferences.set('language', value);
    }
  }

  setTheme(value: unknown): void {
    if (value === 'system' || value === 'light' || value === 'dark') {
      void this.preferences.set('theme', value as ThemePreference);
    }
  }
}
