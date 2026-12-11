import { DOCUMENT, Injectable, effect, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { PreferencesService } from '../preferences/preferences.service';

/** Clase de Ionic que activa la paleta oscura (css/palettes/dark.class.css). */
const DARK_CLASS = 'ion-palette-dark';

/**
 * Aplica el tema elegido (sistema, claro u oscuro) a toda la app.
 * Con "sistema" sigue en vivo la preferencia del dispositivo.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly preferences = inject(PreferencesService);
  private readonly document = inject(DOCUMENT);
  private readonly systemDark = signal(false);
  private started = false;

  /** true si el tema efectivo es oscuro. */
  readonly isDark = signal(false);

  constructor() {
    effect(() => {
      const theme = this.preferences.theme();
      const dark = theme === 'dark' || (theme === 'system' && this.systemDark());
      this.isDark.set(dark);
      this.document.documentElement.classList.toggle(DARK_CLASS, dark);
      if (Capacitor.isNativePlatform()) {
        void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => undefined);
      }
    });
  }

  start(): void {
    if (this.started) {
      return;
    }
    this.started = true;
    const media = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
    if (media) {
      this.systemDark.set(media.matches);
      media.addEventListener('change', (e) => this.systemDark.set(e.matches));
    }
  }
}
