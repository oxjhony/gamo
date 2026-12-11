import { Injectable, inject } from '@angular/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { PreferencesService } from '../preferences/preferences.service';

/**
 * Vibración breve como retroalimentación táctil.
 * No hace nada si el usuario la desactivó o si el dispositivo no la soporta.
 */
@Injectable({ providedIn: 'root' })
export class HapticsService {
  private readonly preferences = inject(PreferencesService);

  /** Toque correcto: impacto muy suave. */
  success(): void {
    if (this.preferences.haptics()) {
      void Haptics.impact({ style: ImpactStyle.Light }).catch(() => undefined);
    }
  }

  /** Color incorrecto: aviso corto y discreto. */
  warning(): void {
    if (this.preferences.haptics()) {
      void Haptics.notification({ type: NotificationType.Warning }).catch(() => undefined);
    }
  }
}
